import type { InventoryMovement, Material, MaterialLot } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { inventoryValuation, type FifoLot } from "@kubo-maker/shared";

export type StockView = {
  remainingGrams: string;
  inventoryValue: string;
  costPerGram: string | null;
  nextFifoCostPerGram: string | null;
};

export type MaterialView = {
  id: string;
  name: string;
  materialType: string;
  brand: string | null;
  color: string | null;
  wastePercentage: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  stock: StockView;
};

export type LotView = {
  id: string;
  materialId: string;
  lotCode: string | null;
  initialWeightG: string;
  remainingWeightG: string;
  purchaseCost: string;
  unitCostPerGram: string;
  receivedAt: string;
  createdAt: string;
};

export type MovementView = {
  id: string;
  materialId: string;
  materialLotId: string;
  movementType: string;
  quantityG: string;
  referenceType: string | null;
  referenceId: string | null;
  userId: string | null;
  notes: string | null;
  createdAt: string;
};

export function fixed(value: Prisma.Decimal | string | number, places: number): string {
  return new Prisma.Decimal(value).toFixed(places);
}

export function toFifoLot(lot: MaterialLot): FifoLot {
  return {
    id: lot.id,
    receivedAt: lot.receivedAt.toISOString(),
    createdAt: lot.createdAt.toISOString(),
    initialGrams: fixed(lot.initialWeightG, 4),
    remainingGrams: fixed(lot.remainingWeightG, 4),
    purchaseCost: fixed(lot.purchaseCost, 2),
  };
}

export function presentStock(lots: MaterialLot[]): StockView {
  const valuation = inventoryValuation(lots.map(toFifoLot));
  return {
    remainingGrams: valuation.remainingGrams,
    inventoryValue: valuation.inventoryValue,
    costPerGram: valuation.costPerGram,
    nextFifoCostPerGram: valuation.nextFifoCostPerGram,
  };
}

export function presentMaterial(material: Material, lots: MaterialLot[]): MaterialView {
  return {
    id: material.id,
    name: material.name,
    materialType: material.materialType,
    brand: material.brand,
    color: material.color,
    wastePercentage: material.wastePercentage === null ? null : fixed(material.wastePercentage, 4),
    isActive: material.isActive,
    createdAt: material.createdAt.toISOString(),
    updatedAt: material.updatedAt.toISOString(),
    stock: presentStock(lots),
  };
}

export function presentLot(lot: MaterialLot): LotView {
  const fifo = toFifoLot(lot);
  const valuation = inventoryValuation([{ ...fifo, remainingGrams: fifo.initialGrams }]);
  return {
    id: lot.id,
    materialId: lot.materialId,
    lotCode: lot.lotCode,
    initialWeightG: fifo.initialGrams,
    remainingWeightG: fifo.remainingGrams,
    purchaseCost: fifo.purchaseCost,
    unitCostPerGram: valuation.nextFifoCostPerGram ?? "0.000000",
    receivedAt: fifo.receivedAt,
    createdAt: fifo.createdAt,
  };
}

export function presentMovement(movement: InventoryMovement): MovementView {
  return {
    id: movement.id,
    materialId: movement.materialId,
    materialLotId: movement.materialLotId,
    movementType: movement.movementType,
    quantityG: fixed(movement.quantityG, 4),
    referenceType: movement.referenceType,
    referenceId: movement.referenceId,
    userId: movement.userId,
    notes: movement.notes,
    createdAt: movement.createdAt.toISOString(),
  };
}
