import { ExpenseCategoryError, parseOperatingExpenseCategory, type OperatingExpenseCategory } from "@kubo-maker/shared";
import { businessDayBounds } from "../commerce/business-time";
import { parseLimit, parseRequiredString } from "./catalog-validation";
import { apiError } from "./api-error";
import { parseScaledDecimal } from "./quantity";
import { isRecord } from "./validation";

export type CreateExpenseInput = {
  category: OperatingExpenseCategory;
  description: string;
  amount: string;
  spentAt: string;
};

export type ExpenseListQuery = {
  from: string | null;
  to: string | null;
  limit: number;
};

export function parseCreateExpense(body: unknown): CreateExpenseInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Expense data is invalid.");
  return {
    category: parseCategory(body.category),
    description: parseRequiredString(body.description, "Description", 200),
    amount: parseScaledDecimal(body.amount, "Amount", 2, { integerDigits: 12 }),
    spentAt: parseSpentAt(body.spentAt),
  };
}

export function parseExpenseListQuery(query: { from?: string; to?: string; limit?: string }): ExpenseListQuery {
  const from = blank(query.from) ? null : assertCalendarDate(query.from ?? "");
  const to = blank(query.to) ? null : assertCalendarDate(query.to ?? "");
  if ((from === null) !== (to === null) || (from !== null && to !== null && from > to)) {
    throw apiError("bad_request", "validation", "Date range is invalid.");
  }
  return { from, to, limit: parseLimit(query.limit) };
}

function parseCategory(value: unknown): OperatingExpenseCategory {
  try {
    return parseOperatingExpenseCategory(value);
  } catch (error) {
    if (error instanceof ExpenseCategoryError) {
      throw apiError("bad_request", error.code, error.message);
    }
    throw error;
  }
}

function parseSpentAt(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw apiError("bad_request", "validation", "Expense date is invalid.");
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return businessDayBounds(assertCalendarDate(value)).gte.toISOString();
  }
  if (Number.isNaN(Date.parse(value))) {
    throw apiError("bad_request", "validation", "Expense date is invalid.");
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

function blank(value: string | undefined): boolean {
  return value === undefined || value.trim() === "";
}
