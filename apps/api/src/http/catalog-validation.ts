import {
  PRODUCT_TYPES,
  PROSPECTING_SOURCES,
  type ProductType,
  type ProspectingSource,
} from "@kubo-maker/shared";
import { apiError } from "./api-error";
import { isRecord, parseEmail, parseUuid } from "./validation";

const SKU_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export function parseOptionalString(
  value: unknown,
  label: string,
  maxLength: number,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > maxLength) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  return trimmed;
}

export function parseRequiredString(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string") {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > maxLength) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  return trimmed;
}

export function parseSku(value: unknown): string {
  if (typeof value !== "string") {
    throw apiError("bad_request", "validation", "SKU is invalid.");
  }
  const sku = value.trim().toUpperCase();
  if (!SKU_PATTERN.test(sku)) {
    throw apiError("bad_request", "validation", "SKU is invalid.");
  }
  return sku;
}

export function parseMoney(value: unknown, label: string): string {
  if (typeof value !== "number" && typeof value !== "string") {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  const amount = typeof value === "number" ? value : Number(value.trim());
  if (!Number.isFinite(amount) || amount < 0) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  return amount.toFixed(2);
}

export function parseOptionalMoney(value: unknown, label: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  return parseMoney(value, label);
}

export function parseProductType(value: unknown): ProductType {
  if (typeof value !== "string" || !(PRODUCT_TYPES as readonly string[]).includes(value)) {
    throw apiError("bad_request", "validation", "Product type is invalid.");
  }
  return value as ProductType;
}

export function parseBooleanQuery(value: string | undefined, fallback = false): boolean {
  if (value === undefined) return fallback;
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  throw apiError("bad_request", "validation", "Boolean query is invalid.");
}

export function parseLimit(value: string | undefined, fallback = 50): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
    throw apiError("bad_request", "validation", "Limit must be between 1 and 100.");
  }
  return parsed;
}

export function parseOffset(value: string | undefined): number {
  if (value === undefined) return 0;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw apiError("bad_request", "validation", "Offset is invalid.");
  }
  return parsed;
}

export function parseCreateCategory(body: unknown): { name: string; description: string | null } {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "Category data is invalid.");
  }
  return {
    name: parseRequiredString(body.name, "Category name", 100),
    description: parseOptionalString(body.description, "Description", 5000) ?? null,
  };
}

export function parseUpdateCategory(body: unknown): {
  name?: string;
  description?: string | null;
} {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "Category data is invalid.");
  }
  const changes: { name?: string; description?: string | null } = {};
  if ("name" in body) changes.name = parseRequiredString(body.name, "Category name", 100);
  if ("description" in body) {
    changes.description = parseOptionalString(body.description, "Description", 5000) ?? null;
  }
  if (Object.keys(changes).length === 0) {
    throw apiError("bad_request", "validation", "No changes were provided.");
  }
  return changes;
}

export function parseCreateProduct(body: unknown): {
  categoryId: string;
  name: string;
  description: string | null;
  characteristics: string | null;
  sku: string;
  salePrice: string;
  unitCost: string | null;
  distributorPrice: string | null;
  productType: ProductType;
} {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "Product data is invalid.");
  }
  return {
    categoryId: parseUuid(body.categoryId, "Category"),
    name: parseRequiredString(body.name, "Product name", 200),
    description: parseOptionalString(body.description, "Description", 5000) ?? null,
    characteristics: parseOptionalString(body.characteristics, "Characteristics", 5000) ?? null,
    sku: parseSku(body.sku),
    salePrice: parseMoney(body.salePrice, "Sale price"),
    unitCost: parseOptionalMoney(body.unitCost, "Unit cost") ?? null,
    distributorPrice: parseOptionalMoney(body.distributorPrice, "Distributor price") ?? null,
    productType: parseProductType(body.productType),
  };
}

export function parseUpdateProduct(body: unknown): {
  categoryId?: string;
  name?: string;
  description?: string | null;
  characteristics?: string | null;
  sku?: string;
  salePrice?: string;
  unitCost?: string | null;
  distributorPrice?: string | null;
  productType?: ProductType;
} {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "Product data is invalid.");
  }
  const changes: {
    categoryId?: string;
    name?: string;
    description?: string | null;
    characteristics?: string | null;
    sku?: string;
    salePrice?: string;
    unitCost?: string | null;
    distributorPrice?: string | null;
    productType?: ProductType;
  } = {};
  if ("categoryId" in body) changes.categoryId = parseUuid(body.categoryId, "Category");
  if ("name" in body) changes.name = parseRequiredString(body.name, "Product name", 200);
  if ("description" in body) {
    changes.description = parseOptionalString(body.description, "Description", 5000) ?? null;
  }
  if ("characteristics" in body) {
    changes.characteristics =
      parseOptionalString(body.characteristics, "Characteristics", 5000) ?? null;
  }
  if ("sku" in body) changes.sku = parseSku(body.sku);
  if ("salePrice" in body) changes.salePrice = parseMoney(body.salePrice, "Sale price");
  if ("unitCost" in body) changes.unitCost = parseOptionalMoney(body.unitCost, "Unit cost") ?? null;
  if ("distributorPrice" in body) {
    changes.distributorPrice = parseOptionalMoney(body.distributorPrice, "Distributor price") ?? null;
  }
  if ("productType" in body) changes.productType = parseProductType(body.productType);
  if (Object.keys(changes).length === 0) {
    throw apiError("bad_request", "validation", "No changes were provided.");
  }
  return changes;
}

export function parseCreateVariant(body: unknown): {
  name: string;
  sku: string;
  salePrice: string | null;
  distributorPrice: string | null;
} {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "Variant data is invalid.");
  }
  return {
    name: parseRequiredString(body.name, "Variant name", 150),
    sku: parseSku(body.sku),
    salePrice: parseOptionalMoney(body.salePrice, "Sale price") ?? null,
    distributorPrice: parseOptionalMoney(body.distributorPrice, "Distributor price") ?? null,
  };
}

export function parseUpdateVariant(body: unknown): {
  name?: string;
  sku?: string;
  salePrice?: string | null;
  distributorPrice?: string | null;
} {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "Variant data is invalid.");
  }
  const changes: {
    name?: string;
    sku?: string;
    salePrice?: string | null;
    distributorPrice?: string | null;
  } = {};
  if ("name" in body) changes.name = parseRequiredString(body.name, "Variant name", 150);
  if ("sku" in body) changes.sku = parseSku(body.sku);
  if ("salePrice" in body) changes.salePrice = parseOptionalMoney(body.salePrice, "Sale price") ?? null;
  if ("distributorPrice" in body) {
    changes.distributorPrice = parseOptionalMoney(body.distributorPrice, "Distributor price") ?? null;
  }
  if (Object.keys(changes).length === 0) {
    throw apiError("bad_request", "validation", "No changes were provided.");
  }
  return changes;
}

function parseProspectingSource(value: unknown): ProspectingSource | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !(PROSPECTING_SOURCES as readonly string[]).includes(value)) {
    throw apiError("bad_request", "validation", "Prospecting source is invalid.");
  }
  return value as ProspectingSource;
}

export function parseCreateCustomer(body: unknown): {
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  prospectingSource: ProspectingSource | null;
} {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "Customer data is invalid.");
  }
  const emailRaw = parseOptionalString(body.email, "Email", 255);
  return {
    name: parseRequiredString(body.name, "Customer name", 200),
    phone: parseOptionalString(body.phone, "Phone", 30) ?? null,
    email: emailRaw === undefined || emailRaw === null ? null : parseEmail(emailRaw),
    notes: parseOptionalString(body.notes, "Notes", 5000) ?? null,
    prospectingSource: parseProspectingSource(body.prospectingSource),
  };
}

export function parseUpdateCustomer(body: unknown): {
  name?: string;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
  prospectingSource?: ProspectingSource | null;
} {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "Customer data is invalid.");
  }
  const changes: {
    name?: string;
    phone?: string | null;
    email?: string | null;
    notes?: string | null;
    prospectingSource?: ProspectingSource | null;
  } = {};
  if ("name" in body) changes.name = parseRequiredString(body.name, "Customer name", 200);
  if ("phone" in body) changes.phone = parseOptionalString(body.phone, "Phone", 30) ?? null;
  if ("email" in body) {
    const emailRaw = parseOptionalString(body.email, "Email", 255);
    changes.email = emailRaw === null ? null : parseEmail(emailRaw);
  }
  if ("notes" in body) changes.notes = parseOptionalString(body.notes, "Notes", 5000) ?? null;
  if ("prospectingSource" in body) changes.prospectingSource = parseProspectingSource(body.prospectingSource);
  if (Object.keys(changes).length === 0) {
    throw apiError("bad_request", "validation", "No changes were provided.");
  }
  return changes;
}

export function parseIsActiveBody(body: unknown): { isActive: boolean } {
  if (!isRecord(body) || typeof body.isActive !== "boolean") {
    throw apiError("bad_request", "validation", "Active state is invalid.");
  }
  return { isActive: body.isActive };
}
