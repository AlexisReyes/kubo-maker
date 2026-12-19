import {
  MATERIAL_TYPES,
  MARGIN_SCOPES,
  ROUNDING_MODES,
  type MarginScope,
  type RoundingMode,
} from "@kubo-maker/shared";
import { businessDayBounds } from "../commerce/business-time";
import { apiError } from "./api-error";
import { parseOptionalString, parseRequiredString } from "./catalog-validation";
import { parsePercentage, parseScaledDecimal } from "./quantity";
import { isRecord, parseUuid } from "./validation";

export type MaterialInput = {
  name: string;
  materialType: string;
  brand: string | null;
  color: string | null;
  wastePercentage: string | null;
};

export type MaterialChanges = {
  name?: string;
  materialType?: string;
  brand?: string | null;
  color?: string | null;
  wastePercentage?: string | null;
};

export type LotInput = {
  lotCode: string | null;
  initialWeightG: string;
  purchaseCost: string;
  receivedAt: string | null;
};

export type AdjustmentInput = {
  lotId: string;
  direction: "in" | "out";
  quantityG: string;
  notes: string | null;
};

export type ConsumptionInput = {
  materialId: string;
  quantityG: string;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
};

export function parseCreateMaterial(body: unknown): MaterialInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Material data is invalid.");
  return {
    name: parseRequiredString(body.name, "Material name", 150),
    materialType: parseMaterialType(body.materialType),
    brand: parseOptionalString(body.brand, "Brand", 100) ?? null,
    color: parseOptionalString(body.color, "Color", 100) ?? null,
    wastePercentage: parseOptionalPercentage(body.wastePercentage, "Waste percentage"),
  };
}

export function parseUpdateMaterial(body: unknown): MaterialChanges {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Material data is invalid.");
  const changes: MaterialChanges = {};
  if ("name" in body) changes.name = parseRequiredString(body.name, "Material name", 150);
  if ("materialType" in body) changes.materialType = parseMaterialType(body.materialType);
  if ("brand" in body) changes.brand = parseOptionalString(body.brand, "Brand", 100) ?? null;
  if ("color" in body) changes.color = parseOptionalString(body.color, "Color", 100) ?? null;
  if ("wastePercentage" in body) {
    changes.wastePercentage = parseOptionalPercentage(body.wastePercentage, "Waste percentage");
  }
  if (Object.keys(changes).length === 0) {
    throw apiError("bad_request", "validation", "No changes were provided.");
  }
  return changes;
}

export function parseCreateLot(body: unknown): LotInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Lot data is invalid.");
  return {
    lotCode: parseOptionalString(body.lotCode, "Lot code", 100) ?? null,
    initialWeightG: parseScaledDecimal(body.initialWeightG, "Initial weight", 4, { integerDigits: 10 }),
    purchaseCost: parseScaledDecimal(body.purchaseCost, "Purchase cost", 2, { allowZero: true, integerDigits: 12 }),
    receivedAt: parseOptionalTimestamp(body.receivedAt),
  };
}

export function parseAdjustment(body: unknown): AdjustmentInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Adjustment data is invalid.");
  if (body.direction !== "in" && body.direction !== "out") {
    throw apiError("bad_request", "validation", "Adjustment direction is invalid.");
  }
  return {
    lotId: parseUuid(body.lotId, "Lot"),
    direction: body.direction,
    quantityG: parseScaledDecimal(body.quantityG, "Quantity", 4, { integerDigits: 10 }),
    notes: parseOptionalString(body.notes, "Notes", 2000) ?? null,
  };
}

export function parseConsumption(body: unknown): ConsumptionInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Consumption data is invalid.");
  const referenceType = parseReferenceType(body.referenceType);
  const referenceId = body.referenceId === undefined || body.referenceId === null ? null : parseUuid(body.referenceId, "Reference");
  if (referenceId && !referenceType) {
    throw apiError("bad_request", "validation", "Reference type is invalid.");
  }
  return {
    materialId: parseUuid(body.materialId, "Material"),
    quantityG: parseScaledDecimal(body.quantityG, "Quantity", 4, { integerDigits: 10 }),
    referenceType,
    referenceId,
    notes: parseOptionalString(body.notes, "Notes", 2000) ?? null,
  };
}

export type PrinterInput = {
  name: string;
  model: string | null;
  powerKw: string;
  acquisitionCost: string | null;
  residualValue: string | null;
  usefulLifeHours: string | null;
  maintenanceCostPerHour: string | null;
  countAcquisitionAsExpense: boolean;
  purchasedAt: string | null;
};

export function parseCreatePrinter(body: unknown): PrinterInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Printer data is invalid.");
  const countAcquisitionAsExpense = parseBooleanFlag(body.countAcquisitionAsExpense, false);
  const acquisitionCost = parseOptionalMoney(body.acquisitionCost, "Acquisition cost");
  const purchasedAt = countAcquisitionAsExpense ? parseRequiredPurchaseDate(body.purchasedAt) : null;
  assertAcquisitionExpense({ countAcquisitionAsExpense, acquisitionCost, purchasedAt });
  return {
    name: parseRequiredString(body.name, "Printer name", 100),
    model: parseOptionalString(body.model, "Model", 100) ?? null,
    powerKw: parseScaledDecimal(body.powerKw, "Power", 4, { integerDigits: 6 }),
    acquisitionCost,
    residualValue: parseOptionalMoney(body.residualValue, "Residual value"),
    usefulLifeHours: parseOptionalLife(body.usefulLifeHours),
    maintenanceCostPerHour: parseOptionalRate(body.maintenanceCostPerHour, "Maintenance cost"),
    countAcquisitionAsExpense,
    purchasedAt,
  };
}

export function parseUpdatePrinter(body: unknown): Partial<PrinterInput> {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Printer data is invalid.");
  const changes: Partial<PrinterInput> = {};
  if ("name" in body) changes.name = parseRequiredString(body.name, "Printer name", 100);
  if ("model" in body) changes.model = parseOptionalString(body.model, "Model", 100) ?? null;
  if ("powerKw" in body) changes.powerKw = parseScaledDecimal(body.powerKw, "Power", 4, { integerDigits: 6 });
  if ("acquisitionCost" in body) changes.acquisitionCost = parseOptionalMoney(body.acquisitionCost, "Acquisition cost");
  if ("residualValue" in body) changes.residualValue = parseOptionalMoney(body.residualValue, "Residual value");
  if ("usefulLifeHours" in body) changes.usefulLifeHours = parseOptionalLife(body.usefulLifeHours);
  if ("maintenanceCostPerHour" in body) {
    changes.maintenanceCostPerHour = parseOptionalRate(body.maintenanceCostPerHour, "Maintenance cost");
  }
  if ("countAcquisitionAsExpense" in body) {
    changes.countAcquisitionAsExpense = parseBooleanFlag(body.countAcquisitionAsExpense);
    if (!changes.countAcquisitionAsExpense) {
      changes.purchasedAt = null;
    }
  }
  if ("purchasedAt" in body && changes.countAcquisitionAsExpense !== false) {
    changes.purchasedAt =
      body.purchasedAt === undefined || body.purchasedAt === null || body.purchasedAt === ""
        ? null
        : parseRequiredPurchaseDate(body.purchasedAt);
  }
  if (Object.keys(changes).length === 0) {
    throw apiError("bad_request", "validation", "No changes were provided.");
  }
  return changes;
}

export function assertAcquisitionExpense(input: {
  countAcquisitionAsExpense: boolean;
  acquisitionCost: string | null;
  purchasedAt: string | null;
}): void {
  if (!input.countAcquisitionAsExpense) {
    if (input.purchasedAt !== null) {
      throw apiError("bad_request", "validation", "Purchase date is only valid when counting acquisition as an expense.");
    }
    return;
  }
  if (input.acquisitionCost === null) {
    throw apiError("bad_request", "validation", "Acquisition cost is required when counting it as an expense.");
  }
  if (input.purchasedAt === null) {
    throw apiError("bad_request", "validation", "Purchase date is required when counting acquisition as an expense.");
  }
}

export function parseCostSettings(body: unknown): {
  electricityPriceKwh: string;
  laborRateHour: string;
  globalWastePercentage: string;
  defaultMargin: string;
  roundingMode: RoundingMode;
} {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Cost settings are invalid.");
  if (typeof body.roundingMode !== "string" || !(ROUNDING_MODES as readonly string[]).includes(body.roundingMode)) {
    throw apiError("bad_request", "validation", "Rounding mode is invalid.");
  }
  return {
    electricityPriceKwh: parseScaledDecimal(body.electricityPriceKwh, "Electricity price", 4, {
      allowZero: true,
      integerDigits: 10,
    }),
    laborRateHour: parseScaledDecimal(body.laborRateHour, "Labor rate", 4, { allowZero: true, integerDigits: 10 }),
    globalWastePercentage: parsePercentage(body.globalWastePercentage, "Waste percentage"),
    defaultMargin: parsePercentage(body.defaultMargin, "Margin", 100),
    roundingMode: body.roundingMode as RoundingMode,
  };
}

export function parseMarginOverride(body: unknown): {
  scopeType: MarginScope;
  categoryId: string | null;
  productId: string | null;
  variantId: string | null;
  marginPercentage: string;
} {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Margin data is invalid.");
  if (typeof body.scopeType !== "string" || !(MARGIN_SCOPES as readonly string[]).includes(body.scopeType)) {
    throw apiError("bad_request", "validation", "Margin scope is invalid.");
  }
  const scopeType = body.scopeType as MarginScope;
  const categoryId = scopeType === "CATEGORY" ? parseUuid(body.categoryId, "Category") : null;
  const productId = scopeType === "PRODUCT" ? parseUuid(body.productId, "Product") : null;
  const variantId = scopeType === "VARIANT" ? parseUuid(body.variantId, "Variant") : null;
  return {
    scopeType,
    categoryId,
    productId,
    variantId,
    marginPercentage: parsePercentage(body.marginPercentage, "Margin", 100),
  };
}

export type CalculationMaterial = { materialId: string; weightG: string };
export type CalculationAddition = { description: string; amount: string };

export function parseCalculation(body: unknown): {
  productId: string | null;
  variantId: string | null;
  printerId: string | null;
  printHours: string;
  laborHours: string;
  materials: CalculationMaterial[];
  additionalItems: CalculationAddition[];
  saveProfile: boolean;
} {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Calculation data is invalid.");
  const materials = parseMaterials(body.materials);
  const additionalItems = parseAdditions(body.additionalItems);
  const productId = body.productId === undefined || body.productId === null ? null : parseUuid(body.productId, "Product");
  const variantId = body.variantId === undefined || body.variantId === null ? null : parseUuid(body.variantId, "Variant");
  const printerId = body.printerId === undefined || body.printerId === null ? null : parseUuid(body.printerId, "Printer");
  let saveProfile = productId !== null || variantId !== null;
  if ("saveProfile" in body) {
    if (typeof body.saveProfile !== "boolean") {
      throw apiError("bad_request", "validation", "Profile flag is invalid.");
    }
    saveProfile = body.saveProfile;
  }
  if (saveProfile && !productId && !variantId) {
    throw apiError("bad_request", "validation", "A profile needs a product or a variant.");
  }
  return {
    productId,
    variantId,
    printerId,
    printHours: parseScaledDecimal(body.printHours, "Print hours", 4, { allowZero: true, integerDigits: 10 }),
    laborHours: parseScaledDecimal(body.laborHours, "Labor hours", 4, { allowZero: true, integerDigits: 10 }),
    materials,
    additionalItems,
    saveProfile,
  };
}

function parseMaterials(value: unknown): CalculationMaterial[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) {
    throw apiError("bad_request", "validation", "Materials are invalid.");
  }
  const seen = new Set<string>();
  return value.map((item) => {
    if (!isRecord(item)) throw apiError("bad_request", "validation", "Materials are invalid.");
    const materialId = parseUuid(item.materialId, "Material");
    if (seen.has(materialId)) throw apiError("bad_request", "validation", "Materials are invalid.");
    seen.add(materialId);
    return {
      materialId,
      weightG: parseScaledDecimal(item.weightG, "Weight", 4, { integerDigits: 10 }),
    };
  });
}

function parseAdditions(value: unknown): CalculationAddition[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) {
    throw apiError("bad_request", "validation", "Additional costs are invalid.");
  }
  return value.map((item) => {
    if (!isRecord(item)) throw apiError("bad_request", "validation", "Additional costs are invalid.");
    return {
      description: parseRequiredString(item.description, "Description", 200),
      amount: parseScaledDecimal(item.amount, "Amount", 2, { allowZero: true, integerDigits: 12 }),
    };
  });
}

function parseMaterialType(value: unknown): string {
  const materialType = parseRequiredString(value, "Material type", 50);
  if (!(MATERIAL_TYPES as readonly string[]).includes(materialType)) {
    throw apiError("bad_request", "validation", "Material type is invalid.");
  }
  return materialType;
}

function parseOptionalPercentage(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  return parsePercentage(value, label);
}

function parseOptionalMoney(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  return parseScaledDecimal(value, label, 2, { allowZero: true, integerDigits: 12 });
}

function parseBooleanFlag(value: unknown, fallback?: boolean): boolean {
  if (value === undefined || value === null || value === "") {
    if (fallback !== undefined) return fallback;
    throw apiError("bad_request", "validation", "Count acquisition as expense is invalid.");
  }
  if (typeof value === "boolean") return value;
  throw apiError("bad_request", "validation", "Count acquisition as expense is invalid.");
}

function parseRequiredPurchaseDate(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw apiError("bad_request", "validation", "Purchase date is invalid.");
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return businessDayBounds(assertCalendarDate(value)).gte.toISOString();
  }
  if (Number.isNaN(Date.parse(value))) {
    throw apiError("bad_request", "validation", "Purchase date is invalid.");
  }
  return new Date(value).toISOString();
}

function assertCalendarDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw apiError("bad_request", "validation", "Date is invalid.");
  }
  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    throw apiError("bad_request", "validation", "Date is invalid.");
  }
  return value;
}

function parseOptionalRate(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  return parseScaledDecimal(value, label, 4, { allowZero: true, integerDigits: 10 });
}

function parseOptionalLife(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  return parseScaledDecimal(value, labelHours(), 2, { integerDigits: 12 });
}

function labelHours(): string {
  return "Useful life";
}

function parseOptionalTimestamp(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    throw apiError("bad_request", "validation", "Received date is invalid.");
  }
  return new Date(value).toISOString();
}

function parseReferenceType(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,50}$/.test(value)) {
    throw apiError("bad_request", "validation", "Reference type is invalid.");
  }
  return value;
}
