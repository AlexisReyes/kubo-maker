import { Injectable } from "@nestjs/common";
import { MOVEMENT_PURCHASE } from "@kubo-maker/shared";
import type { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { CostsService } from "../costs/costs.service";
import { apiError } from "../http/api-error";
import type { LotInput, MaterialChanges, MaterialInput } from "../http/inventory-validation";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import {
  presentLot,
  presentMaterial,
  presentMovement,
  type MaterialView,
} from "./inventory-views";
import { lockMaterialRows, runStockTransaction, stockMaterialIds, transactionOptions } from "./material-lock";

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly costs: CostsService,
  ) {}

  async list(includeInactive: boolean): Promise<{ materials: MaterialView[] }> {
    const materials = await this.prisma.client.material.findMany({
      where: includeInactive ? undefined : { isActive: true },
      include: { lots: true },
      orderBy: { name: "asc" },
    });
    return { materials: materials.map((material) => presentMaterial(material, material.lots)) };
  }

  async get(materialId: string) {
    const material = await this.prisma.client.material.findUnique({
      where: { id: materialId },
      include: {
        lots: { orderBy: [{ receivedAt: "asc" }, { createdAt: "asc" }] },
        movements: { orderBy: { createdAt: "desc" }, take: 50 },
      },
    });
    if (!material) throw apiError("not_found", "not_found", "Material does not exist.");
    return {
      ...presentMaterial(material, material.lots),
      lots: material.lots.map(presentLot),
      movements: material.movements.map(presentMovement),
    };
  }

  async create(actor: AuthenticatedUser, input: MaterialInput): Promise<MaterialView> {
    return this.prisma.client.$transaction(async (tx) => {
      const material = await tx.material.create({
        data: { ...input, brand: await resolveStoredBrand(tx, input.brand) },
      });
      const view = presentMaterial(material, []);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "material.created",
        entityType: "material",
        entityId: material.id,
        newData: view,
      });
      return view;
    });
  }

  async update(actor: AuthenticatedUser, materialId: string, changes: MaterialChanges) {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
        await lockMaterialRows(tx, await stockMaterialIds(tx, materialId));
        const existing = await tx.material.findUnique({ where: { id: materialId }, include: { lots: true } });
        if (!existing) throw apiError("not_found", "not_found", "Material does not exist.");
        const material = await tx.material.update({
          where: { id: materialId },
          data: {
            ...changes,
            ...(changes.brand !== undefined ? { brand: await resolveStoredBrand(tx, changes.brand) } : {}),
          },
          include: { lots: true },
        });
        const view = presentMaterial(material, material.lots);
        await this.audit.record(tx, {
          userId: actor.id,
          action: "material.updated",
          entityType: "material",
          entityId: material.id,
          previousData: presentMaterial(existing, existing.lots),
          newData: view,
        });
        const prices = changes.wastePercentage !== undefined ? await this.costs.recalculate(tx, { materialId }) : { suggestedPrices: [], skippedPrices: [] };
        return { ...view, ...prices };
      }, transactionOptions),
    );
  }

  async setActive(actor: AuthenticatedUser, materialId: string, isActive: boolean): Promise<MaterialView> {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
        await lockMaterialRows(tx, [materialId]);
        const existing = await tx.material.findUnique({ where: { id: materialId }, include: { lots: true } });
        if (!existing) throw apiError("not_found", "not_found", "Material does not exist.");
        const material = await tx.material.update({
          where: { id: materialId },
          data: { isActive },
          include: { lots: true },
        });
        const view = presentMaterial(material, material.lots);
        await this.audit.record(tx, {
          userId: actor.id,
          action: isActive ? "material.activated" : "material.deactivated",
          entityType: "material",
          entityId: material.id,
          previousData: presentMaterial(existing, existing.lots),
          newData: view,
        });
        return view;
      }, transactionOptions),
    );
  }

  async receive(actor: AuthenticatedUser, materialId: string, input: LotInput) {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
        await lockMaterialRows(tx, await stockMaterialIds(tx, materialId));
        const material = await tx.material.findUnique({ where: { id: materialId } });
        if (!material) throw apiError("not_found", "not_found", "Material does not exist.");
        if (!material.isActive) throw apiError("conflict", "material_inactive", "Material is inactive.");
        const lot = await tx.materialLot.create({
          data: {
            materialId,
            lotCode: input.lotCode,
            initialWeightG: input.initialWeightG,
            remainingWeightG: input.initialWeightG,
            purchaseCost: input.purchaseCost,
            receivedAt: input.receivedAt ? new Date(input.receivedAt) : new Date(),
          },
        });
        const movement = await tx.inventoryMovement.create({
          data: {
            materialId,
            materialLotId: lot.id,
            movementType: MOVEMENT_PURCHASE,
            quantityG: input.initialWeightG,
            referenceType: "material_lot",
            referenceId: lot.id,
            userId: actor.id,
          },
        });
        await this.audit.record(tx, {
          userId: actor.id,
          action: "material_lot.received",
          entityType: "material_lot",
          entityId: lot.id,
          newData: { lot: presentLot(lot), movement: presentMovement(movement) },
        });
        const prices = await this.costs.recalculate(tx, { materialId });
        return { lot: presentLot(lot), movement: presentMovement(movement), ...prices };
      }, transactionOptions),
    );
  }
}

async function resolveStoredBrand(tx: Prisma.TransactionClient, brand: string | null): Promise<string | null> {
  if (brand === null) return null;
  const existing = await tx.material.findFirst({
    where: { brand: { equals: brand, mode: "insensitive" } },
    orderBy: { createdAt: "asc" },
    select: { brand: true },
  });
  return existing?.brand ?? brand;
}
