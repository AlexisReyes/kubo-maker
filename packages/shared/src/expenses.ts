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
export const DASHBOARD_SERIES_DAYS = 30;
export const DASHBOARD_LIST_LIMIT = 10;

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

export function isBelowMaterialThreshold(remainingGrams: string): boolean {
  return compareDecimal(parseDecimal(remainingGrams), parseDecimal(LOW_MATERIAL_REMAINING_GRAMS)) < 0;
}

export function isBelowFinishedThreshold(freeQuantity: string): boolean {
  return compareDecimal(parseDecimal(freeQuantity), parseDecimal(LOW_FINISHED_FREE_QUANTITY)) < 0;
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
  const series = dates.map((date) => {
    const daySales = sumMoney(sales.get(date) ?? []);
    const dayExpenses = sumMoney(expenses.get(date) ?? []);
    return {
      date,
      sales: daySales,
      expenses: dayExpenses,
      profit: subtractMoney(daySales, dayExpenses),
    };
  });
  const totalSales = sumMoney(series.map((point) => point.sales));
  const totalExpenses = sumMoney(series.map((point) => point.expenses));
  return {
    metrics: {
      sales: totalSales,
      expenses: totalExpenses,
      profit: subtractMoney(totalSales, totalExpenses),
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
