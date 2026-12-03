import { Injectable } from "@nestjs/common";
import {
  MOVEMENT_ADJUSTMENT_IN,
  MOVEMENT_ADJUSTMENT_OUT,
  MOVEMENT_CONSUMPTION,
  allocateFifo,
  applyLotAdjustment,
  type FifoResult,
} from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { rethrowCosting } from "../costs/costing-error";
import { CostsService } from "../costs/costs.service";
import { apiError } from "../http/api-error";
import type { AdjustmentInput, ConsumptionInput } from "../http/inventory-validation";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import { presentLot, presentMovement, presentStock, toFifoLot } from "./inventory-views";
import { lockMaterialRows, runStockTransaction, stockMaterialIds, transactionOptions } from "./material-lock";

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly costs: CostsService,
  ) {}

  async stock() {
    const materials = await this.prisma.client.material.findMany({
      where: { isActive: true },
      include: { lots: true },
      orderBy: { name: "asc" },
    });
    return {
      stocks: materials.map((material) => ({
        materialId: material.id,
        name: material.name,
        ...presentStock(material.lots),
      })),
    };
  }

  async movements(materialId: string | undefined, limit: number, offset: number) {
    if (materialId) {
      const material = await this.prisma.client.material.findUnique({ where: { id: materialId } });
      if (!material) throw apiError("not_found", "not_found", "Material does not exist.");
    }
    const movements = await this.prisma.client.inventoryMovement.findMany({
      where: materialId ? { materialId } : undefined,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    });
    return { movements: movements.map(presentMovement) };
  }

  async consume(actor: AuthenticatedUser, input: ConsumptionInput) {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
        await lockMaterialRows(tx, await stockMaterialIds(tx, input.materialId));
        const material = await tx.material.findUnique({ where: { id: input.materialId } });
        if (!material) throw apiError("not_found", "not_found", "Material does not exist.");
        if (!material.isActive) throw apiError("conflict", "material_inactive", "Material is inactive.");
        const lots = await tx.materialLot.findMany({ where: { materialId: input.materialId } });
        let allocation: FifoResult;
        try {
          allocation = allocateFifo(lots.map(toFifoLot), input.quantityG);
        } catch (error) {
          rethrowCosting(error);
        }
        for (const update of allocation.updates) {
          await tx.materialLot.update({ where: { id: update.id }, data: { remainingWeightG: update.remainingGrams } });
        }
        const movements = [];
        for (const portion of allocation.allocations) {
          movements.push(
            presentMovement(
              await tx.inventoryMovement.create({
                data: {
                  materialId: input.materialId,
                  materialLotId: portion.lotId,
                  movementType: MOVEMENT_CONSUMPTION,
                  quantityG: portion.grams,
                  referenceType: input.referenceType ?? "manual",
                  referenceId: input.referenceId,
                  userId: actor.id,
                  notes: input.notes,
                },
              }),
            ),
          );
        }
        await this.audit.record(tx, {
          userId: actor.id,
          action: "inventory.consumed",
          entityType: "material",
          entityId: input.materialId,
          newData: { quantityG: input.quantityG, totalCost: allocation.totalCost, movementIds: movements.map((item) => item.id) },
        });
        const prices = await this.costs.recalculate(tx, { materialId: input.materialId });
        return { totalCost: allocation.totalCost, allocations: allocation.allocations, movements, ...prices };
      }, transactionOptions),
    );
  }

  async adjust(actor: AuthenticatedUser, input: AdjustmentInput) {
    const current = await this.prisma.client.materialLot.findUnique({ where: { id: input.lotId } });
    if (!current) throw apiError("not_found", "not_found", "Lot does not exist.");
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
        await lockMaterialRows(tx, await stockMaterialIds(tx, current.materialId));
        const lot = await tx.materialLot.findUnique({ where: { id: input.lotId }, include: { material: true } });
        if (!lot) throw apiError("not_found", "not_found", "Lot does not exist.");
        if (!lot.material.isActive) throw apiError("conflict", "material_inactive", "Material is inactive.");
        let next: { remainingGrams: string };
        try {
          next = applyLotAdjustment(
            { initialGrams: lot.initialWeightG.toFixed(4), remainingGrams: lot.remainingWeightG.toFixed(4) },
            input.direction,
            input.quantityG,
          );
        } catch (error) {
          rethrowCosting(error);
        }
        const updated = await tx.materialLot.update({
          where: { id: lot.id },
          data: { remainingWeightG: next.remainingGrams },
        });
        const movement = await tx.inventoryMovement.create({
          data: {
            materialId: lot.materialId,
            materialLotId: lot.id,
            movementType: input.direction === "in" ? MOVEMENT_ADJUSTMENT_IN : MOVEMENT_ADJUSTMENT_OUT,
            quantityG: input.quantityG,
            referenceType: "adjustment",
            userId: actor.id,
            notes: input.notes,
          },
        });
        await this.audit.record(tx, {
          userId: actor.id,
          action: "inventory.adjusted",
          entityType: "material_lot",
          entityId: lot.id,
          newData: { direction: input.direction, quantityG: input.quantityG, remainingWeightG: next.remainingGrams },
        });
        const prices = await this.costs.recalculate(tx, { materialId: lot.materialId });
        return { lot: presentLot(updated), movement: presentMovement(movement), ...prices };
      }, transactionOptions),
    );
  }
}
