import { addDecimal, compareDecimal, formatDecimal, parseDecimal, roundMoney } from "./decimal";
import { sumMoney } from "./costing";

export const OPERATING_EXPENSE_PACKAGING = "PACKAGING";
export const OPERATING_EXPENSE_LABELS = "LABELS";
export const OPERATING_EXPENSE_PAINT = "PAINT";
export const OPERATING_EXPENSE_GLUE = "GLUE";
export const OPERATING_EXPENSE_TOOLS = "TOOLS";
export const OPERATING_EXPENSE_MEMBERSHIP = "MEMBERSHIP";
export const OPERATING_EXPENSE_OTHER = "OTHER";

export const OPERATING_EXPENSE_CATEGORIES = [
  OPERATING_EXPENSE_PACKAGING,
  OPERATING_EXPENSE_LABELS,
  OPERATING_EXPENSE_PAINT,
  OPERATING_EXPENSE_GLUE,
  OPERATING_EXPENSE_TOOLS,
  OPERATING_EXPENSE_MEMBERSHIP,
  OPERATING_EXPENSE_OTHER,
] as const;

export type OperatingExpenseCategory = (typeof OPERATING_EXPENSE_CATEGORIES)[number];

export const LOW_MATERIAL_REMAINING_GRAMS = "500";
export const LOW_FINISHED_FREE_QUANTITY = "2";
export const ALERT_MINIMUM_MAX = 1_000_000;
export const DASHBOARD_SERIES_DAYS = 30;
export const DASHBOARD_LIST_LIMIT = 10;
export const DASHBOARD_RANGE_DAYS = [7, 30, 90, 180] as const;
export const DASHBOARD_DEFAULT_RANGE_DAYS = 7;

export type DashboardRangeDays = (typeof DASHBOARD_RANGE_DAYS)[number];

export class DashboardRangeError extends Error {
  readonly code = "invalid_range";

  constructor() {
    super("Dashboard range is invalid.");
    this.name = "DashboardRangeError";
  }
}

export function parseDashboardRangeDays(value: unknown): DashboardRangeDays {
  if (value === undefined || value === null || value === "") return DASHBOARD_DEFAULT_RANGE_DAYS;
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new DashboardRangeError();
  const days = Number(value);
  if (!(DASHBOARD_RANGE_DAYS as readonly number[]).includes(days)) throw new DashboardRangeError();
  return days as DashboardRangeDays;
}

export class ExpenseCategoryError extends Error {
  readonly code = "invalid_category";

  constructor() {
    super("Expense category is invalid.");
    this.name = "ExpenseCategoryError";
  }
}

export function parseOperatingExpenseCategory(value: unknown): OperatingExpenseCategory {
  if (typeof value !== "string" || !(OPERATING_EXPENSE_CATEGORIES as readonly string[]).includes(value)) {
    throw new ExpenseCategoryError();
  }
  return value as OperatingExpenseCategory;
}

export function isBelowMaterialThreshold(
  remainingGrams: string,
  minimum: number | string = LOW_MATERIAL_REMAINING_GRAMS,
): boolean {
  return compareDecimal(parseDecimal(remainingGrams), parseDecimal(String(minimum))) < 0;
}

export function isBelowFinishedThreshold(
  freeQuantity: string,
  minimum: number | string = LOW_FINISHED_FREE_QUANTITY,
): boolean {
  return compareDecimal(parseDecimal(freeQuantity), parseDecimal(String(minimum))) < 0;
}

export type DashboardMoneyPoint = {
  date: string;
  sales: string;
  expenses: string;
  profit: string;
};

export function buildDashboardSeries(
  dates: readonly string[],
  movements: {
    sales: readonly { date: string; amount: string }[];
    expenses: readonly { date: string; amount: string }[];
  },
): { metrics: { sales: string; expenses: string; profit: string }; series: DashboardMoneyPoint[] } {
  const allowed = new Set(dates);
  const sales = groupAmounts(movements.sales, allowed);
  const expenses = groupAmounts(movements.expenses, allowed);
  let runningSales = "0.00";
  let runningExpenses = "0.00";
  const series = dates.map((date) => {
    runningSales = sumMoney([runningSales, sumMoney(sales.get(date) ?? [])]);
    runningExpenses = sumMoney([runningExpenses, sumMoney(expenses.get(date) ?? [])]);
    return {
      date,
      sales: runningSales,
      expenses: runningExpenses,
      profit: subtractMoney(runningSales, runningExpenses),
    };
  });
  const last = series.at(-1) ?? { sales: "0.00", expenses: "0.00", profit: "0.00" };
  return {
    metrics: {
      sales: last.sales,
      expenses: last.expenses,
      profit: last.profit,
    },
    series,
  };
}

function groupAmounts(
  movements: readonly { date: string; amount: string }[],
  allowed: ReadonlySet<string>,
): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const movement of movements) {
    if (!allowed.has(movement.date)) continue;
    const current = grouped.get(movement.date) ?? [];
    current.push(movement.amount);
    grouped.set(movement.date, current);
  }
  return grouped;
}

function subtractMoney(minuend: string, subtrahend: string): string {
  const value = addDecimal(roundMoney(parseDecimal(minuend)), -roundMoney(parseDecimal(subtrahend)));
  return formatDecimal(value, 2);
}
