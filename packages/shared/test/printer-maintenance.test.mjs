import assert from "node:assert/strict";
import test from "node:test";
import {
  FIBER_ROLL_THRESHOLD,
  GRAMS_PER_ROLL,
  MAINTENANCE_DEFINITIONS,
  MAINTENANCE_EXTRUDER_GEAR,
  MAINTENANCE_FANS,
  MAINTENANCE_KINDS,
  MAINTENANCE_NOZZLE,
  MAINTENANCE_STATUS_OVERDUE,
  MAINTENANCE_STATUS_SCHEDULED,
  MAINTENANCE_STATUS_SOON,
  MAINTENANCE_Y_RAIL,
  NORMAL_ROLL_THRESHOLD,
  countMaintenanceReminders,
  evaluateMaintenanceSchedule,
  isFiberMaterialType,
  sortMaintenanceSchedules,
  summarizeRollUsage,
} from "../dist/index.js";

test("defines the seven printer maintenance kinds with instructions", () => {
  assert.equal(MAINTENANCE_KINDS.length, 7);
  assert.equal(MAINTENANCE_DEFINITIONS.length, 7);
  for (const definition of MAINTENANCE_DEFINITIONS) {
    assert.ok(definition.title.length > 0);
    assert.ok(definition.instructions.length > 0);
  }
});

test("detects fiber material types and summarizes rolls after the anchor", () => {
  assert.equal(isFiberMaterialType("PLA-CF"), true);
  assert.equal(isFiberMaterialType("PETG GF"), true);
  assert.equal(isFiberMaterialType("carbon fiber"), true);
  assert.equal(isFiberMaterialType("PLA"), false);
  assert.equal(isFiberMaterialType("PETG"), false);

  const anchor = new Date("2026-01-01T00:00:00.000Z");
  const usage = summarizeRollUsage(
    [
      { quantityG: 1500, materialType: "PLA", consumedAt: new Date("2026-01-02T00:00:00.000Z") },
      { quantityG: 500, materialType: "PLA-CF", consumedAt: new Date("2026-01-03T00:00:00.000Z") },
      { quantityG: 900, materialType: "PETG", consumedAt: new Date("2025-12-31T00:00:00.000Z") },
    ],
    anchor,
  );
  assert.equal(usage.normalGrams, 1500);
  assert.equal(usage.fiberGrams, 500);
  assert.equal(usage.normalRolls, 1.5);
  assert.equal(usage.fiberRolls, 0.5);
});

test("calendar tasks mark overdue and soon windows", () => {
  const base = {
    id: "schedule-1",
    printerId: "printer-1",
    printerName: "Taller 1",
    kind: MAINTENANCE_Y_RAIL,
    usage: { normalGrams: 0, fiberGrams: 0, normalRolls: 0, fiberRolls: 0 },
  };
  const overdue = evaluateMaintenanceSchedule({
    ...base,
    anchorAt: new Date("2026-01-01T00:00:00.000Z"),
    today: new Date("2026-02-05T00:00:00.000Z"),
  });
  assert.equal(overdue.status, MAINTENANCE_STATUS_OVERDUE);
  assert.equal(overdue.dueAt, "2026-01-31");

  const soon = evaluateMaintenanceSchedule({
    ...base,
    anchorAt: new Date("2026-01-01T00:00:00.000Z"),
    today: new Date("2026-01-25T00:00:00.000Z"),
  });
  assert.equal(soon.status, MAINTENANCE_STATUS_SOON);

  const weeklySoon = evaluateMaintenanceSchedule({
    ...base,
    kind: MAINTENANCE_FANS,
    anchorAt: new Date("2026-01-01T00:00:00.000Z"),
    today: new Date("2026-01-06T00:00:00.000Z"),
  });
  assert.equal(weeklySoon.status, MAINTENANCE_STATUS_SOON);
  assert.equal(weeklySoon.dueAt, "2026-01-08");
});

test("roll tasks expire at five normal rolls or two fiber rolls", () => {
  const base = {
    id: "schedule-2",
    printerId: "printer-1",
    printerName: "Taller 1",
    kind: MAINTENANCE_NOZZLE,
    anchorAt: new Date("2026-01-01T00:00:00.000Z"),
    today: new Date("2026-01-20T00:00:00.000Z"),
  };

  const normalOverdue = evaluateMaintenanceSchedule({
    ...base,
    usage: {
      normalGrams: NORMAL_ROLL_THRESHOLD * GRAMS_PER_ROLL,
      fiberGrams: 0,
      normalRolls: NORMAL_ROLL_THRESHOLD,
      fiberRolls: 0,
    },
  });
  assert.equal(normalOverdue.status, MAINTENANCE_STATUS_OVERDUE);

  const fiberOverdue = evaluateMaintenanceSchedule({
    ...base,
    kind: MAINTENANCE_EXTRUDER_GEAR,
    usage: {
      normalGrams: 0,
      fiberGrams: FIBER_ROLL_THRESHOLD * GRAMS_PER_ROLL,
      normalRolls: 0,
      fiberRolls: FIBER_ROLL_THRESHOLD,
    },
  });
  assert.equal(fiberOverdue.status, MAINTENANCE_STATUS_OVERDUE);

  const soon = evaluateMaintenanceSchedule({
    ...base,
    usage: {
      normalGrams: 4200,
      fiberGrams: 0,
      normalRolls: 4.2,
      fiberRolls: 0,
    },
  });
  assert.equal(soon.status, MAINTENANCE_STATUS_SOON);
  assert.ok(soon.dueAt);

  const waiting = evaluateMaintenanceSchedule({
    ...base,
    usage: { normalGrams: 0, fiberGrams: 0, normalRolls: 0, fiberRolls: 0 },
  });
  assert.equal(waiting.status, MAINTENANCE_STATUS_SCHEDULED);
  assert.equal(waiting.dueAt, null);
  assert.ok(waiting.sortKey > Number.MAX_SAFE_INTEGER / 2);
});

test("configured warning days replace the calendar window only", () => {
  const usage = { normalGrams: 0, fiberGrams: 0, normalRolls: 0, fiberRolls: 0 };
  const evaluate = (kind, soonDays, today, rollUsage = usage) =>
    evaluateMaintenanceSchedule({
      id: "schedule-1",
      printerId: "printer-1",
      printerName: "Taller 1",
      kind,
      anchorAt: new Date("2026-01-01T00:00:00.000Z"),
      today: new Date(`${today}T00:00:00.000Z`),
      usage: rollUsage,
      soonDays,
    }).status;

  // Y rail is due 2026-01-31; fans (weekly) on 2026-01-08.
  assert.equal(evaluate(MAINTENANCE_Y_RAIL, undefined, "2026-01-21"), MAINTENANCE_STATUS_SCHEDULED);
  assert.equal(evaluate(MAINTENANCE_Y_RAIL, null, "2026-01-21"), MAINTENANCE_STATUS_SCHEDULED);
  assert.equal(evaluate(MAINTENANCE_Y_RAIL, 10, "2026-01-21"), MAINTENANCE_STATUS_SOON);
  assert.equal(evaluate(MAINTENANCE_FANS, undefined, "2026-01-05"), MAINTENANCE_STATUS_SOON);
  assert.equal(evaluate(MAINTENANCE_FANS, 1, "2026-01-05"), MAINTENANCE_STATUS_SCHEDULED);
  assert.equal(evaluate(MAINTENANCE_FANS, 0, "2026-01-08"), MAINTENANCE_STATUS_SOON);
  assert.equal(evaluate(MAINTENANCE_FANS, 0, "2026-01-09"), MAINTENANCE_STATUS_OVERDUE);
  const fewRolls = { normalGrams: 1000, fiberGrams: 0, normalRolls: 1, fiberRolls: 0 };
  assert.equal(evaluate(MAINTENANCE_NOZZLE, 365, "2026-01-05", fewRolls), MAINTENANCE_STATUS_SCHEDULED);
  // A window as long as the interval must not flag a task that was just done.
  assert.equal(evaluate(MAINTENANCE_FANS, 10, "2026-01-01"), MAINTENANCE_STATUS_SCHEDULED);
  assert.equal(evaluate(MAINTENANCE_FANS, 10, "2026-01-02"), MAINTENANCE_STATUS_SOON);
  assert.equal(evaluate(MAINTENANCE_Y_RAIL, 365, "2026-01-01"), MAINTENANCE_STATUS_SCHEDULED);
});

test("sorts by soonest due and counts reminders", () => {
  const items = sortMaintenanceSchedules([
    evaluateMaintenanceSchedule({
      id: "a",
      printerId: "p1",
      printerName: "B",
      kind: MAINTENANCE_Y_RAIL,
      anchorAt: new Date("2026-01-01T00:00:00.000Z"),
      today: new Date("2026-01-10T00:00:00.000Z"),
      usage: { normalGrams: 0, fiberGrams: 0, normalRolls: 0, fiberRolls: 0 },
    }),
    evaluateMaintenanceSchedule({
      id: "b",
      printerId: "p2",
      printerName: "A",
      kind: MAINTENANCE_FANS,
      anchorAt: new Date("2026-01-01T00:00:00.000Z"),
      today: new Date("2026-01-10T00:00:00.000Z"),
      usage: { normalGrams: 0, fiberGrams: 0, normalRolls: 0, fiberRolls: 0 },
    }),
  ]);
  assert.equal(items[0].kind, MAINTENANCE_FANS);
  assert.equal(items[1].kind, MAINTENANCE_Y_RAIL);
  assert.deepEqual(countMaintenanceReminders(items), { overdue: 1, soon: 0 });
});
