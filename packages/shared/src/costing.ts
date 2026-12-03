import {
  CostingError,
  addDecimal,
  applyRatio,
  compareDecimal,
  divideDecimal,
  formatDecimal,
  multiplyAll,
  parseDecimal,
  roundMoney,
  roundQuantity,
  roundToStep,
} from "./decimal";

export { CostingError };
export type { CostingCode } from "./decimal";

export const ROUNDING_INTEGER = "INTEGER";
export const ROUNDING_MULTIPLE_OF_5 = "MULTIPLE_OF_5";
export const ROUNDING_MULTIPLE_OF_10 = "MULTIPLE_OF_10";
export const ROUNDING_MODES = [ROUNDING_INTEGER, ROUNDING_MULTIPLE_OF_5, ROUNDING_MULTIPLE_OF_10] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

export const MOVEMENT_PURCHASE = "PURCHASE";
export const MOVEMENT_CONSUMPTION = "CONSUMPTION";
export const MOVEMENT_ADJUSTMENT_IN = "ADJUSTMENT_IN";
export const MOVEMENT_ADJUSTMENT_OUT = "ADJUSTMENT_OUT";
export const MOVEMENT_TYPES = [
  MOVEMENT_PURCHASE,
  MOVEMENT_CONSUMPTION,
  MOVEMENT_ADJUSTMENT_IN,
  MOVEMENT_ADJUSTMENT_OUT,
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const MARGIN_SCOPE_CATEGORY = "CATEGORY";
export const MARGIN_SCOPE_PRODUCT = "PRODUCT";
export const MARGIN_SCOPE_VARIANT = "VARIANT";
export const MARGIN_SCOPES = [MARGIN_SCOPE_CATEGORY, MARGIN_SCOPE_PRODUCT, MARGIN_SCOPE_VARIANT] as const;
export type MarginScope = (typeof MARGIN_SCOPES)[number];
export type MarginSource = MarginScope | "DEFAULT";

const PERCENTAGE_MAX = parseDecimal("999.9999");
const ONE_HUNDRED = parseDecimal("100");

export type FifoLot = {
  id: string;
  receivedAt: string;
  createdAt: string;
  initialGrams: string;
  remainingGrams: string;
  purchaseCost: string;
};

export type FifoAllocation = {
  lotId: string;
  grams: string;
  unitCostPerGram: string;
  cost: string;
};

export type FifoLotUpdate = {
  id: string;
  remainingGrams: string;
};

export type FifoResult = {
  allocations: FifoAllocation[];
  totalCost: string;
  updates: FifoLotUpdate[];
};

export type InventoryValuation = {
  remainingGrams: string;
  inventoryValue: string;
  costPerGram: string | null;
  nextFifoCostPerGram: string | null;
};

export type MarginResolution = {
  marginPercentage: string;
  source: MarginSource;
};

export type ManufacturingCostInput = {
  materialCost: string;
  powerKw: string;
  printHours: string;
  electricityPriceKwh: string;
  maintenanceCostPerHour: string;
  depreciationPerHour: string;
  laborRateHour: string;
  laborHours: string;
  additionalCost: string;
  marginPercentage: string;
  roundingMode: RoundingMode;
};

export type ManufacturingCost = {
  materialCost: string;
  electricityCost: string;
  maintenanceCost: string;
  depreciationCost: string;
  laborCost: string;
  additionalCost: string;
  totalCost: string;
  marginPercentage: string;
  unroundedSuggestedPrice: string;
  suggestedPrice: string;
};

export function allocateFifo(lots: readonly FifoLot[], grams: string): FifoResult {
  const needed = parseQuantity(grams, "Quantity");
  if (compareDecimal(needed, 0n) <= 0) {
    throw new CostingError("invalid_quantity", "Quantity must be greater than zero.");
  }

  const ordered = [...lots].sort(compareLots);
  let available = 0n;
  for (const lot of ordered) {
    available = addDecimal(available, parseDecimal(lot.remainingGrams));
  }
  if (compareDecimal(available, needed) < 0) {
    const availableGrams = formatDecimal(available, 4);
    throw new CostingError("insufficient_stock", `Available stock is ${availableGrams} g.`, availableGrams);
  }

  const allocations: FifoAllocation[] = [];
  const updates: FifoLotUpdate[] = [];
  let remainingNeed = needed;
  let total = 0n;

  for (const lot of ordered) {
    if (compareDecimal(remainingNeed, 0n) === 0) break;
    const initial = parseDecimal(lot.initialGrams);
    const remaining = parseDecimal(lot.remainingGrams);
    if (compareDecimal(initial, 0n) <= 0) {
      throw new CostingError("invalid_quantity", "Lot weight must be greater than zero.");
    }
    if (compareDecimal(remaining, 0n) <= 0) continue;

    const take = compareDecimal(remaining, remainingNeed) <= 0 ? remaining : remainingNeed;
    const purchase = parseDecimal(lot.purchaseCost);
    const line = applyRatio(take, purchase, initial);
    const unit = divideDecimal(purchase, initial);
    allocations.push({
      lotId: lot.id,
      grams: formatDecimal(take, 4),
      unitCostPerGram: formatDecimal(unit, 6),
      cost: formatDecimal(line, 6),
    });
    updates.push({ id: lot.id, remainingGrams: formatDecimal(addDecimal(remaining, -take), 4) });
    total = addDecimal(total, line);
    remainingNeed = addDecimal(remainingNeed, -take);
  }

  return { allocations, totalCost: formatDecimal(roundMoney(total), 2), updates };
}

export function inventoryValuation(lots: readonly FifoLot[]): InventoryValuation {
  const ordered = [...lots].sort(compareLots);
  let remaining = 0n;
  let value = 0n;
  let next: bigint | null = null;

  for (const lot of ordered) {
    const initial = parseDecimal(lot.initialGrams);
    const left = parseDecimal(lot.remainingGrams);
    if (compareDecimal(initial, 0n) <= 0 || compareDecimal(left, 0n) <= 0) continue;
    const purchase = parseDecimal(lot.purchaseCost);
    remaining = addDecimal(remaining, left);
    value = addDecimal(value, applyRatio(left, purchase, initial));
    if (next === null) next = divideDecimal(purchase, initial);
  }

  return {
    remainingGrams: formatDecimal(remaining, 4),
    inventoryValue: formatDecimal(roundMoney(value), 2),
    costPerGram: compareDecimal(remaining, 0n) === 0 ? null : formatDecimal(divideDecimal(value, remaining), 6),
    nextFifoCostPerGram: next === null ? null : formatDecimal(next, 6),
  };
}

export function resolveWaste(materialWaste: string | null, globalWaste: string): string {
  const selected = materialWaste ?? globalWaste;
  const parsed = parsePercentage(selected, "Waste percentage");
  return formatDecimal(parsed, 4);
}

export function gramsWithWaste(grams: string, wastePercentage: string): string {
  const quantity = parseQuantity(grams, "Quantity");
  if (compareDecimal(quantity, 0n) <= 0) {
    throw new CostingError("invalid_quantity", "Quantity must be greater than zero.");
  }
  const waste = parsePercentage(wastePercentage, "Waste percentage");
  const withWaste = applyRatio(quantity, addDecimal(ONE_HUNDRED, waste), ONE_HUNDRED);
  return formatDecimal(roundQuantity(withWaste), 4);
}

export function resolveMargin(input: {
  variantMargin: string | null;
  productMargin: string | null;
  categoryMargin: string | null;
  defaultMargin: string;
}): MarginResolution {
  if (input.variantMargin !== null) {
    return { marginPercentage: formatDecimal(parsePercentage(input.variantMargin, "Margin"), 4), source: "VARIANT" };
  }
  if (input.productMargin !== null) {
    return { marginPercentage: formatDecimal(parsePercentage(input.productMargin, "Margin"), 4), source: "PRODUCT" };
  }
  if (input.categoryMargin !== null) {
    return { marginPercentage: formatDecimal(parsePercentage(input.categoryMargin, "Margin"), 4), source: "CATEGORY" };
  }
  return { marginPercentage: formatDecimal(parsePercentage(input.defaultMargin, "Margin"), 4), source: "DEFAULT" };
}

export function depreciationPerHour(input: {
  acquisitionCost: string | null;
  residualValue: string | null;
  usefulLifeHours: string | null;
}): string {
  if (input.acquisitionCost === null || input.residualValue === null || input.usefulLifeHours === null) {
    return "0.0000";
  }
  const acquisition = parseMoney(input.acquisitionCost, "Acquisition cost");
  const residual = parseMoney(input.residualValue, "Residual value");
  const life = parseDecimal(input.usefulLifeHours);
  if (compareDecimal(life, 0n) <= 0 || compareDecimal(residual, acquisition) > 0) {
    throw new CostingError("invalid_depreciation", "Depreciation inputs are invalid.");
  }
  return formatDecimal(divideDecimal(addDecimal(acquisition, -residual), life), 4);
}

export function calculateManufacturingCost(input: ManufacturingCostInput): ManufacturingCost {
  if (!(ROUNDING_MODES as readonly string[]).includes(input.roundingMode)) {
    throw new CostingError("invalid_rounding", "Rounding mode is invalid.");
  }

  const material = roundMoney(parseMoney(input.materialCost, "Material cost"));
  const printHours = parseNonNegative(input.printHours, "Print hours");
  const electricity = roundMoney(
    multiplyAll([
      parseNonNegative(input.powerKw, "Power"),
      printHours,
      parseNonNegative(input.electricityPriceKwh, "Electricity price"),
    ]),
  );
  const maintenance = roundMoney(
    multiplyAll([parseNonNegative(input.maintenanceCostPerHour, "Maintenance cost"), printHours]),
  );
  const depreciation = roundMoney(
    multiplyAll([parseNonNegative(input.depreciationPerHour, "Depreciation"), printHours]),
  );
  const labor = roundMoney(
    multiplyAll([parseNonNegative(input.laborRateHour, "Labor rate"), parseNonNegative(input.laborHours, "Labor hours")]),
  );
  const additional = roundMoney(parseMoney(input.additionalCost, "Additional cost"));
  const total = material + electricity + maintenance + depreciation + labor + additional;
  const margin = parsePercentage(input.marginPercentage, "Margin");
  if (compareDecimal(margin, 0n) < 0 || compareDecimal(margin, ONE_HUNDRED) >= 0) {
    throw new CostingError("invalid_margin", "Margin must be lower than 100%.");
  }

  const unrounded = applyRatio(total, ONE_HUNDRED, addDecimal(ONE_HUNDRED, -margin));
  const step = input.roundingMode === ROUNDING_MULTIPLE_OF_10 ? 10n : input.roundingMode === ROUNDING_MULTIPLE_OF_5 ? 5n : 1n;

  return {
    materialCost: formatDecimal(material, 2),
    electricityCost: formatDecimal(electricity, 2),
    maintenanceCost: formatDecimal(maintenance, 2),
    depreciationCost: formatDecimal(depreciation, 2),
    laborCost: formatDecimal(labor, 2),
    additionalCost: formatDecimal(additional, 2),
    totalCost: formatDecimal(total, 2),
    marginPercentage: formatDecimal(margin, 4),
    unroundedSuggestedPrice: formatDecimal(unrounded, 4),
    suggestedPrice: formatDecimal(roundToStep(unrounded, step), 2),
  };
}

export function sumMoney(values: readonly string[]): string {
  let total = 0n;
  for (const value of values) {
    total += roundMoney(parseMoney(value, "Money"));
  }
  return formatDecimal(total, 2);
}

export function applyLotAdjustment(
  lot: { initialGrams: string; remainingGrams: string },
  direction: "in" | "out",
  grams: string,
): { remainingGrams: string } {
  const delta = parseQuantity(grams, "Quantity");
  if (compareDecimal(delta, 0n) <= 0) {
    throw new CostingError("invalid_quantity", "Quantity must be greater than zero.");
  }
  const initial = parseQuantity(lot.initialGrams, "Initial weight");
  const remaining = parseQuantity(lot.remainingGrams, "Remaining weight");
  if (direction === "out") {
    if (compareDecimal(remaining, delta) < 0) {
      const availableGrams = formatDecimal(remaining, 4);
      throw new CostingError("insufficient_stock", `Available stock is ${availableGrams} g.`, availableGrams);
    }
    return { remainingGrams: formatDecimal(addDecimal(remaining, -delta), 4) };
  }
  const next = addDecimal(remaining, delta);
  if (compareDecimal(next, initial) > 0) {
    throw new CostingError("lot_capacity", "Remaining weight cannot exceed the initial weight.");
  }
  return { remainingGrams: formatDecimal(next, 4) };
}

function compareLots(left: FifoLot, right: FifoLot): number {
  if (left.receivedAt !== right.receivedAt) return left.receivedAt < right.receivedAt ? -1 : 1;
  if (left.createdAt !== right.createdAt) return left.createdAt < right.createdAt ? -1 : 1;
  if (left.id === right.id) return 0;
  return left.id < right.id ? -1 : 1;
}

function parseQuantity(value: string, label: string): bigint {
  return parseNonNegative(value, label);
}

function parseMoney(value: string, label: string): bigint {
  return parseNonNegative(value, label);
}

function parseNonNegative(value: string, label: string): bigint {
  let parsed: bigint;
  try {
    parsed = parseDecimal(value);
  } catch (error) {
    if (error instanceof CostingError) {
      throw new CostingError("invalid_decimal", `${label} is invalid.`);
    }
    throw error;
  }
  if (compareDecimal(parsed, 0n) < 0) {
    throw new CostingError("invalid_decimal", `${label} is invalid.`);
  }
  return parsed;
}

function parsePercentage(value: string, label: string): bigint {
  const parsed = parseNonNegative(value, label);
  if (compareDecimal(parsed, PERCENTAGE_MAX) > 0) {
    throw new CostingError("invalid_decimal", `${label} is invalid.`);
  }
  return parsed;
}
