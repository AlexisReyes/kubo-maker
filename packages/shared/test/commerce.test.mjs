import assert from "node:assert/strict";
import test from "node:test";
import {
  CostingError,
  DISCOUNT_FIXED,
  DISCOUNT_PERCENT,
  PAYMENT_COVERAGE_PAID,
  PAYMENT_COVERAGE_PARTIAL,
  PAYMENT_COVERAGE_UNPAID,
  QUOTE_STATUS_ACCEPTED,
  QUOTE_STATUS_DRAFT,
  QUOTE_STATUS_SENT,
  calculateDocumentTotals,
  calculateOrderBalance,
  canTransitionQuote,
  formatDocumentFolio,
} from "../dist/index.js";

test("line percent and fixed discounts reduce the line total", () => {
  const totals = calculateDocumentTotals(
    [
      {
        quantity: "2",
        unitPrice: "100.00",
        discount: { type: DISCOUNT_PERCENT, value: "10" },
      },
      {
        quantity: "1",
        unitPrice: "50.00",
        discount: { type: DISCOUNT_FIXED, value: "5.00" },
      },
    ],
    { type: null, value: null },
  );
  assert.equal(totals.lines[0].discountAmount, "20.00");
  assert.equal(totals.lines[0].lineTotal, "180.00");
  assert.equal(totals.lines[1].lineTotal, "45.00");
  assert.equal(totals.subtotal, "225.00");
  assert.equal(totals.total, "225.00");
});

test("document discount is not prorated across lines", () => {
  const totals = calculateDocumentTotals(
    [
      {
        quantity: "1",
        unitPrice: "100.00",
        discount: { type: DISCOUNT_FIXED, value: "10.00" },
      },
      {
        quantity: "1",
        unitPrice: "100.00",
        discount: { type: null, value: null },
      },
    ],
    { type: DISCOUNT_PERCENT, value: "10" },
  );
  assert.equal(totals.subtotal, "190.00");
  assert.equal(totals.discountAmount, "19.00");
  assert.equal(totals.total, "171.00");
  assert.equal(totals.lines[0].lineTotal, "90.00");
  assert.equal(totals.lines[1].lineTotal, "100.00");
});

test("document total cannot go negative", () => {
  assert.throws(
    () =>
      calculateDocumentTotals(
        [{ quantity: "1", unitPrice: "10.00", discount: { type: null, value: null } }],
        { type: DISCOUNT_FIXED, value: "10.01" },
      ),
    (error) => {
      assert.ok(error instanceof CostingError);
      assert.equal(error.code, "invalid_quantity");
      return true;
    },
  );
});

test("order balance derives coverage from payments", () => {
  assert.deepEqual(calculateOrderBalance("100.00", []), {
    paidTotal: "0.00",
    balance: "100.00",
    coverage: PAYMENT_COVERAGE_UNPAID,
  });
  assert.deepEqual(calculateOrderBalance("100.00", ["40.00", "30.00"]), {
    paidTotal: "70.00",
    balance: "30.00",
    coverage: PAYMENT_COVERAGE_PARTIAL,
  });
  assert.deepEqual(calculateOrderBalance("100.00", ["60.00", "40.00"]), {
    paidTotal: "100.00",
    balance: "0.00",
    coverage: PAYMENT_COVERAGE_PAID,
  });
});

test("payments cannot exceed the order total", () => {
  assert.throws(
    () => calculateOrderBalance("50.00", ["50.01"]),
    (error) => error instanceof CostingError && error.code === "invalid_quantity",
  );
});

test("folios pad six digits and quote transitions stay narrow", () => {
  assert.equal(formatDocumentFolio("COT", 1), "COT-000001");
  assert.equal(formatDocumentFolio("PED", 42), "PED-000042");
  assert.equal(canTransitionQuote(QUOTE_STATUS_DRAFT, QUOTE_STATUS_SENT), true);
  assert.equal(canTransitionQuote(QUOTE_STATUS_SENT, QUOTE_STATUS_ACCEPTED), true);
  assert.equal(canTransitionQuote(QUOTE_STATUS_DRAFT, QUOTE_STATUS_ACCEPTED), false);
});
