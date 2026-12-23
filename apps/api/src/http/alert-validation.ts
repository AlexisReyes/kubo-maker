import { ALERT_MINIMUM_MAX, MAINTENANCE_SOON_DAYS_MAX } from "@kubo-maker/shared";
import { apiError } from "./api-error";
import { isRecord, parseUuid } from "./validation";

export type CategoryMinimumInput = { categoryId: string; minimum: number | null };
export type FinishedStockAlertInput = { minimum: number | null; categories: CategoryMinimumInput[] };

export function parseFinishedStockAlert(body: unknown): FinishedStockAlertInput {
  const data = parseBody(body);
  if (!Array.isArray(data.categories)) throw invalid("Categories are invalid.");
  return {
    minimum: parseOptionalInteger(data.minimum, "Minimum", ALERT_MINIMUM_MAX),
    categories: data.categories.map((item) => {
      const category = parseBody(item);
      return {
        categoryId: parseUuid(category.categoryId, "Category"),
        minimum: parseOptionalInteger(category.minimum, "Category minimum", ALERT_MINIMUM_MAX),
      };
    }),
  };
}

export function parseMaterialAlert(body: unknown): { minimumGrams: number | null } {
  return { minimumGrams: parseOptionalInteger(parseBody(body).minimumGrams, "Minimum grams", ALERT_MINIMUM_MAX) };
}

export function parseMaintenanceAlert(body: unknown): { soonDays: number | null } {
  return { soonDays: parseOptionalInteger(parseBody(body).soonDays, "Warning days", MAINTENANCE_SOON_DAYS_MAX) };
}

function parseBody(body: unknown): Record<string, unknown> {
  if (!isRecord(body)) throw invalid("Alert settings are invalid.");
  return body;
}

/** `null` restores the built-in default; the field itself is required. */
function parseOptionalInteger(value: unknown, label: string, max: number): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > max) {
    throw invalid(`${label} is invalid.`);
  }
  return value;
}

function invalid(message: string) {
  return apiError("bad_request", "validation", message);
}
