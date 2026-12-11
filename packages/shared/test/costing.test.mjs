import assert from "node:assert/strict";
import test from "node:test";
import {
  CostingError,
  ROUNDING_INTEGER,
  ROUNDING_MULTIPLE_OF_10,
  ROUNDING_MULTIPLE_OF_5,
  allocateFifo,
  applyLotAdjustment,
  calculateManufacturingCost,
  depreciationPerHour,
  gramsWithWaste,
  inventoryValuation,
  resolveMargin,
  resolveWaste,
  sumMoney,
} from "../dist/index.js";

const spool = (id, receivedAt, createdAt, remaining, cost, initial = "1000") => ({
  id,
  receivedAt,
  createdAt,
  initialGrams: initial,
  remainingGrams: remaining,
  purchaseCost: cost,
});

const diagramLots = [
  spool("lot-c", "2026-03-01T00:00:00.000Z", "2026-03-01T00:00:00.000Z", "1000", "320"),
  spool("lot-a", "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z", "1000", "300"),
  spool("lot-b", "2026-02-01T00:00:00.000Z", "2026-02-01T00:00:00.000Z", "1000", "350"),
];

test("FIFO consumes the oldest spools from the diagram example and keeps their unit cost", () => {
  const result = allocateFifo(diagramLots, "1500");
  assert.deepEqual(
    result.allocations.map((item) => item.lotId),
    ["lot-a", "lot-b"],
  );
  assert.equal(result.allocations[0].grams, "1000.0000");
  assert.equal(result.allocations[0].unitCostPerGram, "0.300000");
  assert.equal(result.allocations[0].cost, "300.000000");
  assert.equal(result.allocations[1].grams, "500.0000");
  assert.equal(result.allocations[1].unitCostPerGram, "0.350000");
  assert.equal(result.allocations[1].cost, "175.000000");
  assert.equal(result.totalCost, "475.00");
  assert.deepEqual(result.updates, [
    { id: "lot-a", remainingGrams: "0.0000" },
    { id: "lot-b", remainingGrams: "500.0000" },
  ]);
  assert.equal(diagramLots[1].remainingGrams, "1000");
});

test("FIFO orders equal receipt dates by creation time and then id", () => {
  const lots = [
    spool("b", "2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z", "10", "20", "10"),
    spool("c", "2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z", "10", "30", "10"),
    spool("a", "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z", "10", "10", "10"),
  ];
  const result = allocateFifo(lots, "15");
  assert.deepEqual(
    result.allocations.map((item) => item.lotId),
    ["a", "b"],
  );
});

test("FIFO rejects a consumption larger than the available stock", () => {
  assert.throws(
    () => allocateFifo(diagramLots, "3000.0001"),
    (error) => {
      assert.ok(error instanceof CostingError);
      assert.equal(error.code, "insufficient_stock");
      assert.equal(error.availableGrams, "3000.0000");
      return true;
    },
  );
});

test("one gram from a three-gram lot rounds the material cost to cents", () => {
  const result = allocateFifo(
    [spool("partial", "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z", "3", "1.00", "3")],
    "1",
  );
  assert.equal(result.allocations[0].unitCostPerGram, "0.333333");
  assert.equal(result.totalCost, "0.33");
});

test("stock valuation exposes carrying cost per gram and the next FIFO gram", () => {
  const valuation = inventoryValuation(diagramLots);
  assert.equal(valuation.remainingGrams, "3000.0000");
  assert.equal(valuation.inventoryValue, "970.00");
  assert.equal(valuation.costPerGram, "0.323333");
  assert.equal(valuation.nextFifoCostPerGram, "0.300000");
  assert.equal(inventoryValuation([]).costPerGram, null);
});

test("material waste replaces the global percentage, including an explicit zero", () => {
  assert.equal(resolveWaste(null, "8"), "8.0000");
  assert.equal(resolveWaste("0", "8"), "0.0000");
  assert.equal(resolveWaste("12.5", "8"), "12.5000");
  assert.equal(gramsWithWaste("1000", resolveWaste("10", "0")), "1100.0000");
  assert.equal(gramsWithWaste("10.5", "10"), "11.5500");
});

test("manufacturing cost keeps electricity, maintenance and depreciation separate", () => {
  const cost = calculateManufacturingCost({
    materialCost: "475.00",
    powerKw: "0.2",
    printHours: "3",
    electricityPriceKwh: "2.5",
    maintenanceCostPerHour: "5",
    depreciationPerHour: "10",
    laborRateHour: "80",
    laborHours: "0.5",
    additionalCost: "12.50",
    marginPercentage: "40",
    roundingMode: ROUNDING_INTEGER,
  });
  assert.equal(cost.materialCost, "475.00");
  assert.equal(cost.electricityCost, "1.50");
  assert.equal(cost.maintenanceCost, "15.00");
  assert.equal(cost.depreciationCost, "30.00");
  assert.equal(cost.laborCost, "40.00");
  assert.equal(cost.additionalCost, "12.50");
  assert.equal(cost.totalCost, "574.00");
  assert.equal(sumMoney(["475.00", "1.50", "15.00", "30.00", "40.00", "12.50"]), "574.00");
});

test("suggested price uses total / (1 - margin) and the selected rounding", () => {
  const base = {
    materialCost: "574.00",
    powerKw: "0",
    printHours: "0",
    electricityPriceKwh: "0",
    maintenanceCostPerHour: "0",
    depreciationPerHour: "0",
    laborRateHour: "0",
    laborHours: "0",
    additionalCost: "0",
    marginPercentage: "40",
  };
  const integer = calculateManufacturingCost({ ...base, roundingMode: ROUNDING_INTEGER });
  assert.equal(integer.unroundedSuggestedPrice, "956.6667");
  assert.equal(integer.suggestedPrice, "957.00");
  assert.equal(
    calculateManufacturingCost({ ...base, roundingMode: ROUNDING_MULTIPLE_OF_5 }).suggestedPrice,
    "960.00",
  );
  assert.equal(
    calculateManufacturingCost({ ...base, roundingMode: ROUNDING_MULTIPLE_OF_10 }).suggestedPrice,
    "960.00",
  );

  const half = { ...base, materialCost: "12.50", marginPercentage: "0" };
  assert.equal(calculateManufacturingCost({ ...half, roundingMode: ROUNDING_INTEGER }).suggestedPrice, "13.00");
  assert.equal(
    calculateManufacturingCost({ ...half, roundingMode: ROUNDING_MULTIPLE_OF_5 }).suggestedPrice,
    "15.00",
  );
  assert.equal(
    calculateManufacturingCost({ ...half, roundingMode: ROUNDING_MULTIPLE_OF_10 }).suggestedPrice,
    "20.00",
  );

  const fortyTwo = { ...base, materialCost: "42.00", marginPercentage: "0" };
  assert.equal(
    calculateManufacturingCost({ ...fortyTwo, roundingMode: ROUNDING_MULTIPLE_OF_5 }).suggestedPrice,
    "45.00",
  );
  assert.equal(
    calculateManufacturingCost({
      ...base,
      materialCost: "45.00",
      marginPercentage: "0",
      roundingMode: ROUNDING_MULTIPLE_OF_5,
    }).suggestedPrice,
    "45.00",
  );
  assert.equal(
    calculateManufacturingCost({
      ...base,
      materialCost: "42.01",
      marginPercentage: "0",
      roundingMode: ROUNDING_INTEGER,
    }).suggestedPrice,
    "43.00",
  );
});

test("a later electricity rate does not change an earlier result", () => {
  const first = calculateManufacturingCost({
    materialCost: "0",
    powerKw: "1",
    printHours: "2",
    electricityPriceKwh: "3",
    maintenanceCostPerHour: "0",
    depreciationPerHour: "0",
    laborRateHour: "0",
    laborHours: "0",
    additionalCost: "0",
    marginPercentage: "0",
    roundingMode: ROUNDING_INTEGER,
  });
  calculateManufacturingCost({
    materialCost: "0",
    powerKw: "1",
    printHours: "2",
    electricityPriceKwh: "9",
    maintenanceCostPerHour: "0",
    depreciationPerHour: "0",
    laborRateHour: "0",
    laborHours: "0",
    additionalCost: "0",
    marginPercentage: "0",
    roundingMode: ROUNDING_INTEGER,
  });
  assert.equal(first.electricityCost, "6.00");
  assert.equal(first.suggestedPrice, "6.00");
});

test("the most specific margin wins and a margin of 100 percent is rejected", () => {
  assert.deepEqual(
    resolveMargin({ variantMargin: "50", productMargin: "40", categoryMargin: "30", defaultMargin: "20" }),
    { marginPercentage: "50.0000", source: "VARIANT" },
  );
  assert.equal(
    resolveMargin({ variantMargin: null, productMargin: null, categoryMargin: "30", defaultMargin: "20" }).source,
    "CATEGORY",
  );
  assert.equal(
    resolveMargin({ variantMargin: null, productMargin: null, categoryMargin: null, defaultMargin: "20" }).source,
    "DEFAULT",
  );
  assert.throws(
    () =>
      calculateManufacturingCost({
        materialCost: "10",
        powerKw: "0",
        printHours: "0",
        electricityPriceKwh: "0",
        maintenanceCostPerHour: "0",
        depreciationPerHour: "0",
        laborRateHour: "0",
        laborHours: "0",
        additionalCost: "0",
        marginPercentage: "100",
        roundingMode: ROUNDING_INTEGER,
      }),
    (error) => error instanceof CostingError && error.code === "invalid_margin",
  );
});

test("depreciation per hour comes from acquisition, residual value and useful life", () => {
  assert.equal(
    depreciationPerHour({ acquisitionCost: "10000", residualValue: "1000", usefulLifeHours: "900" }),
    "10.0000",
  );
  assert.equal(depreciationPerHour({ acquisitionCost: null, residualValue: "1", usefulLifeHours: "10" }), "0.0000");
  assert.throws(
    () => depreciationPerHour({ acquisitionCost: "10", residualValue: "11", usefulLifeHours: "10" }),
    (error) => error instanceof CostingError && error.code === "invalid_depreciation",
  );
});

test("an adjustment cannot make a spool negative or heavier than its initial weight", () => {
  assert.equal(applyLotAdjustment({ initialGrams: "1000", remainingGrams: "400" }, "in", "100").remainingGrams, "500.0000");
  assert.throws(
    () => applyLotAdjustment({ initialGrams: "1000", remainingGrams: "400" }, "in", "700"),
    (error) => error instanceof CostingError && error.code === "lot_capacity",
  );
  assert.throws(
    () => applyLotAdjustment({ initialGrams: "1000", remainingGrams: "400" }, "out", "401"),
    (error) => error instanceof CostingError && error.code === "insufficient_stock",
  );
});
