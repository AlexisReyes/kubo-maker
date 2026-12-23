import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  CostingError,
  DASHBOARD_LIST_LIMIT,
  type DashboardRangeDays,
  MAINTENANCE_STATUS_OVERDUE,
  MAINTENANCE_STATUS_SOON,
  MOVEMENT_PURCHASE,
  ORDER_STATUS_COMPLETED,
  ORDER_STATUS_OPEN,
  buildDashboardSeries,
  calculateOrderBalance,
  hasPermission,
  isBelowFinishedThreshold,
  isBelowMaterialThreshold,
  LOW_FINISHED_FREE_QUANTITY,
  LOW_MATERIAL_REMAINING_GRAMS,
  PERMISSION_FINISHED_INVENTORY_READ,
  PERMISSION_INVENTORY_READ,
  PERMISSION_ORDERS_READ,
  PERMISSION_PAYMENTS_READ,
  PERMISSION_PRODUCTION_READ,
} from "@kubo-maker/shared";
import { businessCalendarDate, businessDayBounds, businessTimeZone, recentBusinessDates } from "../commerce/business-time";
import { FinishedInventoryService } from "../fulfillment/finished-inventory.service";
import { apiError } from "../http/api-error";
import { fixed, presentStock } from "../inventory/inventory-views";
import { MaintenanceService } from "../maintenance/maintenance.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";

const MAINTENANCE_SCAN_LIMIT = 5000;

type MoneyBlock = {
  metrics: { sales: string; expenses: string; profit: string };
  series: Array<{ date: string; sales: string; expenses: string; profit: string }>;
};

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly maintenance: MaintenanceService,
    private readonly finished: FinishedInventoryService,
  ) {}

  async get(actor: AuthenticatedUser, days: DashboardRangeDays) {
    const permissions = actor.permissions;
    const [money, pendingOrders, maintenance, lowMaterials, lowFinished] = await Promise.all([
      hasPermission(permissions, PERMISSION_PAYMENTS_READ) ? this.money(days) : Promise.resolve(null),
      hasPermission(permissions, PERMISSION_ORDERS_READ) ? this.pendingOrders() : Promise.resolve(null),
      hasPermission(permissions, PERMISSION_PRODUCTION_READ) ? this.upcomingMaintenance() : Promise.resolve(null),
      hasPermission(permissions, PERMISSION_INVENTORY_READ) ? this.lowMaterials() : Promise.resolve(null),
      hasPermission(permissions, PERMISSION_FINISHED_INVENTORY_READ) ? this.lowFinished() : Promise.resolve(null),
    ]);
    return {
      metrics: money?.metrics ?? null,
      series: money?.series ?? null,
      pendingOrders,
      maintenance,
      lowMaterials,
      lowFinished,
    };
  }

  private async money(days: DashboardRangeDays): Promise<MoneyBlock> {
    const dates = recentBusinessDates(days);
    const zone = businessTimeZone();
    const gte = businessDayBounds(dates[0], zone).gte;
    const lt = businessDayBounds(dates[dates.length - 1], zone).lt;
    const [payments, lots, operating, printers] = await Promise.all([
      this.prisma.client.payment.findMany({
        where: { paidAt: { gte, lt } },
        select: { amount: true, paidAt: true },
      }),
      this.prisma.client.materialLot.findMany({
        where: {
          receivedAt: { gte, lt },
          movements: { some: { movementType: MOVEMENT_PURCHASE } },
        },
        select: { purchaseCost: true, receivedAt: true },
      }),
      this.prisma.client.operatingExpense.findMany({
        where: { spentAt: { gte, lt } },
        select: { amount: true, spentAt: true },
      }),
      this.prisma.client.printer.findMany({
        where: {
          countAcquisitionAsExpense: true,
          purchasedAt: { gte, lt },
          acquisitionCost: { not: null },
        },
        select: { acquisitionCost: true, purchasedAt: true },
      }),
    ]);
    return buildDashboardSeries(dates, {
      sales: payments.map((payment) => ({
        date: businessCalendarDate(payment.paidAt, zone),
        amount: fixed(payment.amount, 2),
      })),
      expenses: [
        ...lots.map((lot) => ({
          date: businessCalendarDate(lot.receivedAt, zone),
          amount: fixed(lot.purchaseCost, 2),
        })),
        ...operating.map((expense) => ({
          date: businessCalendarDate(expense.spentAt, zone),
          amount: fixed(expense.amount, 2),
        })),
        ...printers.flatMap((printer) => {
          if (printer.acquisitionCost === null || printer.purchasedAt === null) return [];
          return [
            {
              date: businessCalendarDate(printer.purchasedAt, zone),
              amount: fixed(printer.acquisitionCost, 2),
            },
          ];
        }),
      ],
    });
  }

  private async pendingOrders() {
    const orders = await this.prisma.client.order.findMany({
      where: { status: { in: [ORDER_STATUS_OPEN, ORDER_STATUS_COMPLETED] } },
      include: { payments: { select: { amount: true } }, customer: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    });
    const pending = orders.flatMap((order) => {
      let balance: string;
      try {
        balance = calculateOrderBalance(
          fixed(order.total, 2),
          order.payments.map((payment) => fixed(payment.amount, 2)),
        ).balance;
      } catch (error) {
        if (error instanceof CostingError) throw apiError("conflict", error.code, error.message);
        throw error;
      }
      if (!new Prisma.Decimal(balance).greaterThan(0)) return [];
      return [{ id: order.id, folio: order.folio, customerName: order.customer.name, balance }];
    });
    return page(pending);
  }

  private async upcomingMaintenance() {
    const listed = await this.maintenance.list({ status: "ALL", limit: MAINTENANCE_SCAN_LIMIT, offset: 0 });
    const upcoming = listed.schedules.filter(
      (schedule) => schedule.status === MAINTENANCE_STATUS_SOON || schedule.status === MAINTENANCE_STATUS_OVERDUE,
    );
    return page(
      upcoming.map((schedule) => ({
        id: schedule.id,
        printerName: schedule.printerName,
        title: schedule.title,
        status: schedule.status,
      })),
    );
  }

  private async lowMaterials() {
    const [materials, settings] = await Promise.all([
      this.prisma.client.material.findMany({
        where: { lots: { some: {} } },
        include: { lots: true },
      }),
      this.prisma.client.alertSettings.findUnique({ where: { id: 1 } }),
    ]);
    const minimumGrams = settings?.materialMinimumGrams ?? Number(LOW_MATERIAL_REMAINING_GRAMS);
    const low = materials.flatMap((material) => {
      const remainingGrams = presentStock(material.lots).remainingGrams;
      if (!isBelowMaterialThreshold(remainingGrams, minimumGrams)) return [];
      return [{ id: material.id, name: material.name, remainingGrams }];
    });
    low.sort((left, right) => {
      const grams = new Prisma.Decimal(left.remainingGrams).comparedTo(right.remainingGrams);
      if (grams !== 0) return grams;
      return left.name.localeCompare(right.name, "es");
    });
    return { ...page(low), minimumGrams };
  }

  private async lowFinished() {
    const [{ positions }, settings, overrides] = await Promise.all([
      this.finished.list(),
      this.prisma.client.alertSettings.findUnique({ where: { id: 1 } }),
      this.prisma.client.product.findMany({
        where: { category: { lowStockMinimum: { not: null } } },
        select: { id: true, category: { select: { lowStockMinimum: true } } },
      }),
    ]);
    const generalMinimum = settings?.finishedMinimum ?? Number(LOW_FINISHED_FREE_QUANTITY);
    const minimumByProduct = new Map(overrides.map((product) => [product.id, product.category.lowStockMinimum]));
    const low = positions.flatMap((position) => {
      const minimum = minimumByProduct.get(position.productId ?? "") ?? generalMinimum;
      if (position.scope !== "free" || !isBelowFinishedThreshold(position.onHand, minimum)) return [];
      return [
        {
          productId: position.productId,
          variantId: position.variantId,
          name: position.name,
          quantity: position.onHand,
        },
      ];
    });
    low.sort((left, right) => {
      const quantity = new Prisma.Decimal(left.quantity).comparedTo(right.quantity);
      if (quantity !== 0) return quantity;
      return left.name.localeCompare(right.name, "es");
    });
    return page(low);
  }
}

function page<T>(items: T[]): { total: number; items: T[] } {
  return { total: items.length, items: items.slice(0, DASHBOARD_LIST_LIMIT) };
}
