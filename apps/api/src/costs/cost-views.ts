import type {
  CostAdditionalItem,
  CostCalculation,
  CostSettings,
  MarginOverride,
  Printer,
  Category,
  Product,
  ProductVariant,
} from "@prisma/client";
import { depreciationPerHour, type RoundingMode } from "@kubo-maker/shared";
import { businessCalendarDate } from "../commerce/business-time";
import { fixed } from "../inventory/inventory-views";

export type PrinterView = {
  id: string;
  name: string;
  model: string | null;
  powerKw: string;
  acquisitionCost: string | null;
  residualValue: string | null;
  usefulLifeHours: string | null;
  maintenanceCostPerHour: string | null;
  depreciationPerHour: string | null;
  countAcquisitionAsExpense: boolean;
  purchasedAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CostSettingsView = {
  id: string;
  electricityPriceKwh: string;
  laborRateHour: string;
  globalWastePercentage: string;
  defaultMargin: string;
  roundingMode: RoundingMode;
  effectiveFrom: string;
  createdAt: string;
};

export type MarginView = {
  id: string;
  scopeType: string;
  categoryId: string | null;
  productId: string | null;
  variantId: string | null;
  label: string;
  marginPercentage: string;
  effectiveFrom: string;
  createdAt: string;
};

export type CalculationView = {
  id: string;
  productId: string | null;
  variantId: string | null;
  printerId: string | null;
  materialCost: string;
  electricityCost: string;
  maintenanceCost: string;
  depreciationCost: string;
  laborCost: string;
  additionalCost: string;
  totalCost: string;
  marginPercentage: string;
  suggestedPrice: string;
  settingsSnapshot: unknown;
  additionalItems: Array<{ id: string; description: string; amount: string }>;
  createdAt: string;
};

export type PriceUpdate = {
  targetType: "product" | "variant";
  targetId: string;
  suggestedPrice: string;
};

export type PriceSkip = PriceUpdate & { reason: string };

export function presentPrinter(printer: Printer): PrinterView {
  const acquisitionCost = printer.acquisitionCost === null ? null : fixed(printer.acquisitionCost, 2);
  const residualValue = printer.residualValue === null ? null : fixed(printer.residualValue, 2);
  const usefulLifeHours = printer.usefulLifeHours === null ? null : fixed(printer.usefulLifeHours, 2);
  let depreciation: string | null = null;
  try {
    depreciation = depreciationPerHour({ acquisitionCost, residualValue, usefulLifeHours });
    if (acquisitionCost === null || residualValue === null || usefulLifeHours === null) depreciation = null;
  } catch {
    depreciation = null;
  }
  return {
    id: printer.id,
    name: printer.name,
    model: printer.model,
    powerKw: fixed(printer.powerKw, 4),
    acquisitionCost,
    residualValue,
    usefulLifeHours,
    maintenanceCostPerHour:
      printer.maintenanceCostPerHour === null ? null : fixed(printer.maintenanceCostPerHour, 4),
    depreciationPerHour: depreciation,
    countAcquisitionAsExpense: printer.countAcquisitionAsExpense,
    purchasedAt: printer.purchasedAt === null ? null : businessCalendarDate(printer.purchasedAt),
    isActive: printer.isActive,
    createdAt: printer.createdAt.toISOString(),
    updatedAt: printer.updatedAt.toISOString(),
  };
}

export function presentSettings(settings: CostSettings): CostSettingsView {
  return {
    id: settings.id,
    electricityPriceKwh: fixed(settings.electricityPriceKwh, 4),
    laborRateHour: fixed(settings.laborRateHour, 4),
    globalWastePercentage: fixed(settings.globalWastePercentage, 4),
    defaultMargin: fixed(settings.defaultMargin, 4),
    roundingMode: settings.roundingMode as RoundingMode,
    effectiveFrom: settings.effectiveFrom.toISOString(),
    createdAt: settings.createdAt.toISOString(),
  };
}

export function presentMargin(
  margin: MarginOverride & {
    category?: Pick<Category, "name"> | null;
    product?: Pick<Product, "name"> | null;
    variant?: Pick<ProductVariant, "name"> | null;
  },
): MarginView {
  return {
    id: margin.id,
    scopeType: margin.scopeType,
    categoryId: margin.categoryId,
    productId: margin.productId,
    variantId: margin.variantId,
    label: margin.variant?.name ?? margin.product?.name ?? margin.category?.name ?? margin.scopeType,
    marginPercentage: fixed(margin.marginPercentage, 4),
    effectiveFrom: margin.effectiveFrom.toISOString(),
    createdAt: margin.createdAt.toISOString(),
  };
}

export function presentCalculation(
  calculation: CostCalculation & { additionalItems?: CostAdditionalItem[] },
): CalculationView {
  return {
    id: calculation.id,
    productId: calculation.productId,
    variantId: calculation.variantId,
    printerId: calculation.printerId,
    materialCost: fixed(calculation.materialCost, 2),
    electricityCost: fixed(calculation.electricityCost, 2),
    maintenanceCost: fixed(calculation.maintenanceCost, 2),
    depreciationCost: fixed(calculation.depreciationCost, 2),
    laborCost: fixed(calculation.laborCost, 2),
    additionalCost: fixed(calculation.additionalCost, 2),
    totalCost: fixed(calculation.totalCost, 2),
    marginPercentage: fixed(calculation.marginPercentage, 4),
    suggestedPrice: fixed(calculation.suggestedPrice, 2),
    settingsSnapshot: calculation.settingsSnapshot,
    additionalItems: (calculation.additionalItems ?? []).map((item) => ({
      id: item.id,
      description: item.description,
      amount: fixed(item.amount, 2),
    })),
    createdAt: calculation.createdAt.toISOString(),
  };
}
