import assert from "node:assert/strict";
import test from "node:test";
import {
  FINISHED_MOVEMENT_IN_QUALITY,
  FINISHED_MOVEMENT_OUT_DELIVERY,
  FinishedGoodsError,
  JOB_STATUS_FINISHED,
  JOB_STATUS_IN_PRODUCTION,
  QUALITY_APPROVED,
  QUALITY_REJECTED,
  lineIsDeliverable,
  planDelivery,
  planQualityReceipt,
  stockPositions,
} from "../dist/index.js";

const lineId = "line-1";
const otherLineId = "line-2";

test("approval receipts the line quantity once and rejection receipts nothing", () => {
  const receipt = planQualityReceipt({
    approved: true,
    alreadyReceived: false,
    orderItemId: lineId,
    productId: "product-1",
    variantId: null,
    quantity: "2",
  });
  assert.equal(receipt.movementType, FINISHED_MOVEMENT_IN_QUALITY);
  assert.equal(receipt.quantity, "2.0000");
  assert.equal(receipt.orderItemId, lineId);

  assert.equal(
    planQualityReceipt({
      approved: false,
      alreadyReceived: false,
      orderItemId: lineId,
      productId: "product-1",
      variantId: null,
      quantity: "2",
    }),
    null,
  );
  assert.equal(
    planQualityReceipt({
      approved: true,
      alreadyReceived: true,
      orderItemId: lineId,
      productId: "product-1",
      variantId: null,
      quantity: "2",
    }),
    null,
  );
});

test("on-hand is entries minus deliveries, split between reserved and free", () => {
  const positions = stockPositions([
    {
      productId: "product-1",
      variantId: null,
      orderItemId: lineId,
      movementType: FINISHED_MOVEMENT_IN_QUALITY,
      quantity: "2.0000",
    },
    {
      productId: "product-1",
      variantId: null,
      orderItemId: null,
      movementType: FINISHED_MOVEMENT_IN_QUALITY,
      quantity: "1.0000",
    },
    {
      productId: "product-1",
      variantId: null,
      orderItemId: lineId,
      movementType: FINISHED_MOVEMENT_OUT_DELIVERY,
      quantity: "0.5000",
    },
  ]);
  const reserved = positions.find((position) => position.orderItemId === lineId);
  const free = positions.find((position) => position.orderItemId === null);
  assert.equal(reserved.onHand, "1.5000");
  assert.equal(free.onHand, "1.0000");
});

test("a rejected line cannot be delivered and an approved line can, even with a balance", () => {
  assert.equal(lineIsDeliverable([]), true);
  assert.equal(
    lineIsDeliverable([{ status: JOB_STATUS_FINISHED, qualityResult: QUALITY_REJECTED }]),
    false,
  );
  assert.equal(
    lineIsDeliverable([{ status: JOB_STATUS_IN_PRODUCTION, qualityResult: null }]),
    false,
  );
  assert.equal(
    lineIsDeliverable([{ status: JOB_STATUS_FINISHED, qualityResult: QUALITY_APPROVED }]),
    true,
  );
});

test("delivery takes reserved stock first, then free stock, and never another line's reserve", () => {
  const movements = [
    {
      productId: "product-1",
      variantId: "variant-1",
      orderItemId: lineId,
      movementType: FINISHED_MOVEMENT_IN_QUALITY,
      quantity: "1.0000",
    },
    {
      productId: "product-1",
      variantId: "variant-1",
      orderItemId: null,
      movementType: FINISHED_MOVEMENT_IN_QUALITY,
      quantity: "1.0000",
    },
    {
      productId: "product-1",
      variantId: "variant-1",
      orderItemId: otherLineId,
      movementType: FINISHED_MOVEMENT_IN_QUALITY,
      quantity: "5.0000",
    },
  ];
  const planned = planDelivery(
    [
      {
        orderItemId: lineId,
        productId: "product-1",
        variantId: "variant-1",
        orderedQuantity: "2.0000",
        deliveredQuantity: "0.0000",
        requestedQuantity: "2.0000",
        deliverable: true,
      },
    ],
    movements,
  );
  assert.equal(planned.items[0].quantity, "2.0000");
  assert.deepEqual(
    planned.issues.map((issue) => [issue.reservationOrderItemId, issue.quantity]),
    [
      [lineId, "1.0000"],
      [null, "1.0000"],
    ],
  );

  assert.throws(
    () =>
      planDelivery(
        [
          {
            orderItemId: lineId,
            productId: "product-1",
            variantId: "variant-1",
            orderedQuantity: "3.0000",
            deliveredQuantity: "0.0000",
            requestedQuantity: "2.5000",
            deliverable: true,
          },
        ],
        movements,
      ),
    (error) => error instanceof FinishedGoodsError && error.code === "finished_unavailable",
  );
});

test("delivery cannot exceed the remaining order or ship a custom line from free stock", () => {
  assert.throws(
    () =>
      planDelivery(
        [
          {
            orderItemId: lineId,
            productId: "product-1",
            variantId: null,
            orderedQuantity: "1.0000",
            deliveredQuantity: "0.5000",
            requestedQuantity: "0.6000",
            deliverable: true,
          },
        ],
        [],
      ),
    (error) => error instanceof FinishedGoodsError && error.code === "exceeds_ordered",
  );

  assert.throws(
    () =>
      planDelivery(
        [
          {
            orderItemId: lineId,
            productId: null,
            variantId: null,
            orderedQuantity: "1.0000",
            deliveredQuantity: "0.0000",
            requestedQuantity: "1.0000",
            deliverable: true,
          },
        ],
        [
          {
            productId: "product-1",
            variantId: null,
            orderItemId: null,
            movementType: FINISHED_MOVEMENT_IN_QUALITY,
            quantity: "4.0000",
          },
        ],
      ),
    (error) => error instanceof FinishedGoodsError && error.code === "finished_unavailable",
  );

  assert.throws(
    () =>
      planDelivery(
        [
          {
            orderItemId: lineId,
            productId: "product-1",
            variantId: null,
            orderedQuantity: "1.0000",
            deliveredQuantity: "0.0000",
            requestedQuantity: "1.0000",
            deliverable: false,
          },
        ],
        [],
      ),
    (error) => error instanceof FinishedGoodsError && error.code === "not_deliverable",
  );
});
