import assert from "node:assert/strict";
import test from "node:test";
import {
  JOB_STATUS_FAILED,
  JOB_STATUS_FINISHED,
  JOB_STATUS_IN_PRODUCTION,
  JOB_STATUS_PAUSED,
  JOB_STATUS_PENDING,
  JOB_STATUS_SCHEDULED,
  QUALITY_APPROVED,
  QUALITY_REJECTED,
  calculateJobTimes,
  canCloseProductionOrder,
  canReprintFrom,
  canTransitionJob,
  formatProductionFolio,
  lineReadyForDelivery,
  nextJobStatus,
} from "../dist/index.js";

test("job transitions follow the production state machine", () => {
  assert.equal(canTransitionJob(JOB_STATUS_PENDING, "assign"), true);
  assert.equal(nextJobStatus(JOB_STATUS_PENDING, "assign"), JOB_STATUS_SCHEDULED);
  assert.equal(nextJobStatus(JOB_STATUS_SCHEDULED, "start"), JOB_STATUS_IN_PRODUCTION);
  assert.equal(nextJobStatus(JOB_STATUS_IN_PRODUCTION, "pause"), JOB_STATUS_PAUSED);
  assert.equal(nextJobStatus(JOB_STATUS_PAUSED, "resume"), JOB_STATUS_IN_PRODUCTION);
  assert.equal(nextJobStatus(JOB_STATUS_IN_PRODUCTION, "finish"), JOB_STATUS_FINISHED);
  assert.equal(nextJobStatus(JOB_STATUS_PAUSED, "fail"), JOB_STATUS_FAILED);
  assert.equal(canTransitionJob(JOB_STATUS_IN_PRODUCTION, "cancel"), false);
  assert.throws(() => nextJobStatus(JOB_STATUS_FINISHED, "start"));
});

test("effective time excludes pauses and elapsed includes them", () => {
  const times = calculateJobTimes(
    [
      {
        previousStatus: JOB_STATUS_SCHEDULED,
        newStatus: JOB_STATUS_IN_PRODUCTION,
        occurredAt: "2026-01-01T10:00:00.000Z",
      },
      {
        previousStatus: JOB_STATUS_IN_PRODUCTION,
        newStatus: JOB_STATUS_PAUSED,
        occurredAt: "2026-01-01T11:00:00.000Z",
      },
      {
        previousStatus: JOB_STATUS_PAUSED,
        newStatus: JOB_STATUS_IN_PRODUCTION,
        occurredAt: "2026-01-01T12:00:00.000Z",
      },
      {
        previousStatus: JOB_STATUS_IN_PRODUCTION,
        newStatus: JOB_STATUS_FINISHED,
        occurredAt: "2026-01-01T13:30:00.000Z",
      },
    ],
    { now: "2026-01-01T14:00:00.000Z", finishedAt: "2026-01-01T13:30:00.000Z" },
  );
  assert.equal(times.effectiveHours, "2.5000");
  assert.equal(times.elapsedHours, "3.5000");
});

test("rejected quality blocks delivery readiness and order close", () => {
  const rejected = [{ status: JOB_STATUS_FINISHED, qualityResult: QUALITY_REJECTED }];
  assert.equal(lineReadyForDelivery(rejected), false);
  assert.equal(canReprintFrom(JOB_STATUS_FINISHED, QUALITY_REJECTED), true);
  assert.equal(canReprintFrom(JOB_STATUS_FAILED, null), true);
  assert.equal(
    canCloseProductionOrder([{ orderItemId: "line-1", jobs: rejected }]),
    false,
  );

  const approved = [{ status: JOB_STATUS_FINISHED, qualityResult: QUALITY_APPROVED }];
  assert.equal(lineReadyForDelivery(approved), true);
  assert.equal(canCloseProductionOrder([{ orderItemId: "line-1", jobs: approved }]), true);
  assert.equal(
    canCloseProductionOrder([
      { orderItemId: "line-1", jobs: approved },
      {
        orderItemId: "line-2",
        jobs: [{ status: JOB_STATUS_IN_PRODUCTION, qualityResult: null }],
      },
    ]),
    false,
  );
});

test("production folios use OF prefix", () => {
  assert.equal(formatProductionFolio(1), "OF-000001");
  assert.equal(formatProductionFolio(42), "OF-000042");
  assert.throws(() => formatProductionFolio(0));
});
