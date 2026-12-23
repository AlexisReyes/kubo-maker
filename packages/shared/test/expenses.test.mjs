import assert from "node:assert/strict";
import test from "node:test";
import {
  DASHBOARD_DEFAULT_RANGE_DAYS,
  DASHBOARD_LIST_LIMIT,
  DASHBOARD_RANGE_DAYS,
  DASHBOARD_SERIES_DAYS,
  DashboardRangeError,
  ExpenseCategoryError,
  LOW_FINISHED_FREE_QUANTITY,
  LOW_MATERIAL_REMAINING_GRAMS,
  OPERATING_EXPENSE_CATEGORIES,
  buildDashboardSeries,
  isBelowFinishedThreshold,
  isBelowMaterialThreshold,
  parseDashboardRangeDays,
  parseOperatingExpenseCategory,
} from "../dist/index.js";

test("operating expense categories are the seven shop costs", () => {
  assert.deepEqual(OPERATING_EXPENSE_CATEGORIES, [
    "PACKAGING",
    "LABELS",
    "PAINT",
    "GLUE",
    "TOOLS",
    "MEMBERSHIP",
    "OTHER",
  ]);
  assert.equal(parseOperatingExpenseCategory("GLUE"), "GLUE");
  assert.throws(() => parseOperatingExpenseCategory("RENT"), ExpenseCategoryError);
  assert.throws(() => parseOperatingExpenseCategory("glue"), ExpenseCategoryError);
});

test("dashboard presets are 7, 30, 90 and 180 days, defaulting to 7", () => {
  assert.deepEqual(DASHBOARD_RANGE_DAYS, [7, 30, 90, 180]);
  assert.equal(DASHBOARD_DEFAULT_RANGE_DAYS, 7);
  assert.equal(parseDashboardRangeDays(undefined), 7);
  assert.equal(parseDashboardRangeDays(""), 7);
  assert.equal(parseDashboardRangeDays("7"), 7);
  assert.equal(parseDashboardRangeDays("30"), 30);
  assert.equal(parseDashboardRangeDays("90"), 90);
  assert.equal(parseDashboardRangeDays("180"), 180);
  assert.throws(() => parseDashboardRangeDays("15"), DashboardRangeError);
  assert.throws(() => parseDashboardRangeDays("0"), DashboardRangeError);
  assert.throws(() => parseDashboardRangeDays("30.5"), DashboardRangeError);
});

test("low stock thresholds default to under 500 g and under 2 free units", () => {
  assert.equal(LOW_MATERIAL_REMAINING_GRAMS, "500");
  assert.equal(LOW_FINISHED_FREE_QUANTITY, "2");
  assert.equal(DASHBOARD_SERIES_DAYS, 30);
  assert.equal(DASHBOARD_LIST_LIMIT, 10);
  assert.equal(isBelowMaterialThreshold("499.9999"), true);
  assert.equal(isBelowMaterialThreshold("0.0000"), true);
  assert.equal(isBelowMaterialThreshold("500"), false);
  assert.equal(isBelowMaterialThreshold("500.0000"), false);
  assert.equal(isBelowFinishedThreshold("1.9999"), true);
  assert.equal(isBelowFinishedThreshold("1.0000"), true);
  assert.equal(isBelowFinishedThreshold("2"), false);
  assert.equal(isBelowFinishedThreshold("2.0000"), false);
});

test("a configured minimum replaces the default threshold", () => {
  assert.equal(isBelowMaterialThreshold("600", 1000), true);
  assert.equal(isBelowMaterialThreshold("1000", 1000), false);
  assert.equal(isBelowMaterialThreshold("100", 0), false);
  assert.equal(isBelowFinishedThreshold("4", 5), true);
  assert.equal(isBelowFinishedThreshold("5", 5), false);
  assert.equal(isBelowFinishedThreshold("1", 0), false);
});

test("a business day sums coil purchases and operating expenses, then subtracts them from sales", () => {
  const dates = ["2026-12-07", "2026-12-08"];
  const result = buildDashboardSeries(dates, {
    sales: [
      { date: "2026-12-08", amount: "200.00" },
      { date: "2026-11-01", amount: "50.00" },
    ],
    expenses: [
      { date: "2026-12-08", amount: "80.00" },
      { date: "2026-12-08", amount: "20.00" },
      { date: "2026-11-01", amount: "40.00" },
    ],
  });
  assert.deepEqual(result.series, [
    { date: "2026-12-07", sales: "0.00", expenses: "0.00", profit: "0.00" },
    { date: "2026-12-08", sales: "200.00", expenses: "100.00", profit: "100.00" },
  ]);
  assert.deepEqual(result.metrics, { sales: "200.00", expenses: "100.00", profit: "100.00" });
});

test("dashboard series carries daily sales and expenses forward", () => {
  const dates = ["2026-12-07", "2026-12-08", "2026-12-09"];
  const result = buildDashboardSeries(dates, {
    sales: [
      { date: "2026-12-07", amount: "50.00" },
      { date: "2026-12-08", amount: "200.00" },
      { date: "2026-11-01", amount: "9.00" },
    ],
    expenses: [
      { date: "2026-12-08", amount: "100.00" },
      { date: "2026-11-01", amount: "40.00" },
    ],
  });
  assert.deepEqual(result.series, [
    { date: "2026-12-07", sales: "50.00", expenses: "0.00", profit: "50.00" },
    { date: "2026-12-08", sales: "250.00", expenses: "100.00", profit: "150.00" },
    { date: "2026-12-09", sales: "250.00", expenses: "100.00", profit: "150.00" },
  ]);
  assert.deepEqual(result.metrics, { sales: "250.00", expenses: "100.00", profit: "150.00" });
});
