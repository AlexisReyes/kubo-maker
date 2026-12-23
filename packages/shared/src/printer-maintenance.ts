export const MAINTENANCE_Y_RAIL = "Y_RAIL";
export const MAINTENANCE_Z_LEADSCREW = "Z_LEADSCREW";
export const MAINTENANCE_NOZZLE = "NOZZLE";
export const MAINTENANCE_EXTRUDER_GEAR = "EXTRUDER_GEAR";
export const MAINTENANCE_FANS = "FANS";
export const MAINTENANCE_BELT = "BELT";
export const MAINTENANCE_BUILD_PLATE = "BUILD_PLATE";

export const MAINTENANCE_KINDS = [
  MAINTENANCE_Y_RAIL,
  MAINTENANCE_Z_LEADSCREW,
  MAINTENANCE_NOZZLE,
  MAINTENANCE_EXTRUDER_GEAR,
  MAINTENANCE_FANS,
  MAINTENANCE_BELT,
  MAINTENANCE_BUILD_PLATE,
] as const;

export type MaintenanceKind = (typeof MAINTENANCE_KINDS)[number];

export const MAINTENANCE_STATUS_OVERDUE = "OVERDUE";
export const MAINTENANCE_STATUS_SOON = "SOON";
export const MAINTENANCE_STATUS_SCHEDULED = "SCHEDULED";
export const MAINTENANCE_STATUSES = [
  MAINTENANCE_STATUS_OVERDUE,
  MAINTENANCE_STATUS_SOON,
  MAINTENANCE_STATUS_SCHEDULED,
] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const GRAMS_PER_ROLL = 1000;
export const NORMAL_ROLL_THRESHOLD = 5;
export const FIBER_ROLL_THRESHOLD = 2;
export const ROLL_SOON_THRESHOLD = 1;
export const CALENDAR_SOON_DAYS_WEEKLY = 3;
export const CALENDAR_SOON_DAYS_LONGER = 7;
export const MAINTENANCE_SOON_DAYS_MAX = 365;

type CalendarCadence = { mode: "calendar"; intervalDays: number; soonDays: number };
type RollCadence = { mode: "rolls"; normalRolls: number; fiberRolls: number; soonRolls: number };

export type MaintenanceDefinition = {
  kind: MaintenanceKind;
  title: string;
  instructions: string;
  cadence: CalendarCadence | RollCadence;
};

export const MAINTENANCE_DEFINITIONS: readonly MaintenanceDefinition[] = [
  {
    kind: MAINTENANCE_Y_RAIL,
    title: "Riel del eje Y",
    instructions:
      "1 vez por mes: lubricá con ACEITE, no grasa. Limpiá el polvo primero, poné una capa fina y pareja y quitá el excedente. Sirve el aceite del kit oficial o WD-40 Multi-Use.",
    cadence: { mode: "calendar", intervalDays: 30, soonDays: CALENDAR_SOON_DAYS_LONGER },
  },
  {
    kind: MAINTENANCE_Z_LEADSCREW,
    title: "Husillo del eje Z",
    instructions:
      "Cada 3 meses: acá va GRASA (se evapora menos que el aceite). Limpiá la suciedad vieja y poné una capa fina.",
    cadence: { mode: "calendar", intervalDays: 90, soonDays: CALENDAR_SOON_DAYS_LONGER },
  },
  {
    kind: MAINTENANCE_NOZZLE,
    title: "Limpieza del nozzle",
    instructions:
      "Cada 5 rollos con PLA/PETG, o cada 2 rollos si imprimís con fibra (CF/GF): sacá los residuos pegados en la punta.",
    cadence: {
      mode: "rolls",
      normalRolls: NORMAL_ROLL_THRESHOLD,
      fiberRolls: FIBER_ROLL_THRESHOLD,
      soonRolls: ROLL_SOON_THRESHOLD,
    },
  },
  {
    kind: MAINTENANCE_EXTRUDER_GEAR,
    title: "Engranaje del extrusor",
    instructions:
      "Cada 5 rollos (o cada 2 con fibra): abrí y limpiá los restos de filamento y polvo que le hacen perder agarre.",
    cadence: {
      mode: "rolls",
      normalRolls: NORMAL_ROLL_THRESHOLD,
      fiberRolls: FIBER_ROLL_THRESHOLD,
      soonRolls: ROLL_SOON_THRESHOLD,
    },
  },
  {
    kind: MAINTENANCE_FANS,
    title: "Ventiladores de capa y hotend",
    instructions:
      "Revisá semanalmente que no tengan polvo ni objetos en los conductos de aire. El del hotend es clave: si no enfría, aparecen atascos por heat creep.",
    cadence: { mode: "calendar", intervalDays: 7, soonDays: CALENDAR_SOON_DAYS_WEEKLY },
  },
  {
    kind: MAINTENANCE_BELT,
    title: "Correa",
    instructions:
      "La propia impresora detecta si está floja (por la calibración de vibración) y te avisa; corré el tensor automático cuando lo pida. Reemplazala solo si está gastada. Revisión preventiva semanal.",
    cadence: { mode: "calendar", intervalDays: 7, soonDays: CALENDAR_SOON_DAYS_WEEKLY },
  },
  {
    kind: MAINTENANCE_BUILD_PLATE,
    title: "Placa de impresión (PEI texturizada)",
    instructions:
      "Cuando notes que baja la adherencia: lavala con agua caliente y jabón/desengrasante y no la toques con los dedos. Revisión preventiva semanal.",
    cadence: { mode: "calendar", intervalDays: 7, soonDays: CALENDAR_SOON_DAYS_WEEKLY },
  },
];

const DEFINITION_BY_KIND = new Map(MAINTENANCE_DEFINITIONS.map((item) => [item.kind, item]));

export function maintenanceDefinition(kind: MaintenanceKind): MaintenanceDefinition {
  const definition = DEFINITION_BY_KIND.get(kind);
  if (!definition) throw new Error(`Unknown maintenance kind: ${kind}`);
  return definition;
}

export function isFiberMaterialType(materialType: string): boolean {
  const normalized = materialType.trim().toLowerCase();
  if (!normalized) return false;
  if (/\bcf\b/.test(normalized) || /\bgf\b/.test(normalized)) return true;
  if (normalized.includes("carbon") || normalized.includes("glass") || normalized.includes("fibra")) return true;
  if (normalized.includes("cf/") || normalized.includes("/cf") || normalized.includes("gf/") || normalized.includes("/gf")) {
    return true;
  }
  if (normalized.endsWith("-cf") || normalized.endsWith("-gf") || normalized.endsWith("_cf") || normalized.endsWith("_gf")) {
    return true;
  }
  if (normalized.includes(" cf") || normalized.includes(" gf")) return true;
  return false;
}

export type ConsumptionSample = {
  quantityG: number;
  materialType: string;
  consumedAt: Date;
};

export type RollUsage = {
  normalGrams: number;
  fiberGrams: number;
  normalRolls: number;
  fiberRolls: number;
};

export function summarizeRollUsage(samples: readonly ConsumptionSample[], since: Date): RollUsage {
  let normalGrams = 0;
  let fiberGrams = 0;
  for (const sample of samples) {
    if (sample.consumedAt.getTime() <= since.getTime()) continue;
    if (isFiberMaterialType(sample.materialType)) fiberGrams += sample.quantityG;
    else normalGrams += sample.quantityG;
  }
  return {
    normalGrams,
    fiberGrams,
    normalRolls: normalGrams / GRAMS_PER_ROLL,
    fiberRolls: fiberGrams / GRAMS_PER_ROLL,
  };
}

export type MaintenanceScheduleInput = {
  id: string;
  printerId: string;
  printerName: string;
  kind: MaintenanceKind;
  anchorAt: Date;
  today: Date;
  usage: RollUsage;
  /** Overrides the warning window of calendar tasks. Roll-based tasks ignore it. */
  soonDays?: number | null;
};

export type MaintenanceScheduleView = {
  id: string;
  printerId: string;
  printerName: string;
  kind: MaintenanceKind;
  title: string;
  instructions: string;
  status: MaintenanceStatus;
  dueAt: string | null;
  sortKey: number;
  progressLabel: string;
  remainingRolls: number | null;
  remainingGrams: number | null;
  usedNormalRolls: number | null;
  usedFiberRolls: number | null;
};

function calendarDateUtc(at: Date): string {
  return at.toISOString().slice(0, 10);
}

function addCalendarDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((end - start) / 86_400_000);
}

function rollThresholdReached(usage: RollUsage, cadence: RollCadence): boolean {
  return usage.fiberRolls >= cadence.fiberRolls || usage.normalRolls >= cadence.normalRolls;
}

function remainingRollGrams(usage: RollUsage, cadence: RollCadence): { remainingRolls: number; remainingGrams: number } {
  const fiberRemaining = Math.max(0, cadence.fiberRolls - usage.fiberRolls);
  const normalRemaining = Math.max(0, cadence.normalRolls - usage.normalRolls);
  const remainingRolls = Math.min(fiberRemaining, normalRemaining);
  return { remainingRolls, remainingGrams: remainingRolls * GRAMS_PER_ROLL };
}

function estimateRollDueDate(input: MaintenanceScheduleInput, remainingGrams: number): string | null {
  if (remainingGrams <= 0) return calendarDateUtc(input.today);
  const totalGrams = input.usage.normalGrams + input.usage.fiberGrams;
  if (totalGrams <= 0) return null;
  const elapsedDays = Math.max(1, daysBetween(calendarDateUtc(input.anchorAt), calendarDateUtc(input.today)));
  const gramsPerDay = totalGrams / elapsedDays;
  if (gramsPerDay <= 0) return null;
  const daysLeft = Math.ceil(remainingGrams / gramsPerDay);
  return addCalendarDays(calendarDateUtc(input.today), daysLeft);
}

export function evaluateMaintenanceSchedule(input: MaintenanceScheduleInput): MaintenanceScheduleView {
  const definition = maintenanceDefinition(input.kind);
  const today = calendarDateUtc(input.today);

  if (definition.cadence.mode === "calendar") {
    const dueAt = addCalendarDays(calendarDateUtc(input.anchorAt), definition.cadence.intervalDays);
    const remainingDays = daysBetween(today, dueAt);
    let status: MaintenanceStatus = MAINTENANCE_STATUS_SCHEDULED;
    if (remainingDays < 0) status = MAINTENANCE_STATUS_OVERDUE;
    else {
      // A window as long as the interval would keep a task flagged even right after completing it.
      const soonDays =
        input.soonDays == null
          ? definition.cadence.soonDays
          : Math.min(input.soonDays, definition.cadence.intervalDays - 1);
      if (remainingDays <= soonDays) status = MAINTENANCE_STATUS_SOON;
    }
    return {
      id: input.id,
      printerId: input.printerId,
      printerName: input.printerName,
      kind: input.kind,
      title: definition.title,
      instructions: definition.instructions,
      status,
      dueAt,
      sortKey: Date.parse(`${dueAt}T00:00:00.000Z`),
      progressLabel:
        remainingDays < 0
          ? `Vencido hace ${Math.abs(remainingDays)} día(s)`
          : remainingDays === 0
            ? "Vence hoy"
            : `En ${remainingDays} día(s)`,
      remainingRolls: null,
      remainingGrams: null,
      usedNormalRolls: null,
      usedFiberRolls: null,
    };
  }

  const cadence = definition.cadence;
  const overdue = rollThresholdReached(input.usage, cadence);
  const { remainingRolls, remainingGrams } = remainingRollGrams(input.usage, cadence);
  const dueAt = overdue ? today : estimateRollDueDate(input, remainingGrams);
  let status: MaintenanceStatus = MAINTENANCE_STATUS_SCHEDULED;
  if (overdue) status = MAINTENANCE_STATUS_OVERDUE;
  else if (remainingRolls <= cadence.soonRolls) status = MAINTENANCE_STATUS_SOON;

  const sortKey = dueAt
    ? Date.parse(`${dueAt}T00:00:00.000Z`)
    : Number.MAX_SAFE_INTEGER - Math.round(remainingGrams);

  return {
    id: input.id,
    printerId: input.printerId,
    printerName: input.printerName,
    kind: input.kind,
    title: definition.title,
    instructions: definition.instructions,
    status,
    dueAt,
    sortKey,
    progressLabel: overdue
      ? `Umbral alcanzado (${input.usage.normalRolls.toFixed(2)} rollo(s) normales · ${input.usage.fiberRolls.toFixed(2)} de fibra)`
      : dueAt
        ? `Faltan ${remainingRolls.toFixed(2)} rollo(s) · estimado ${dueAt}`
        : `Faltan ${remainingRolls.toFixed(2)} rollo(s) · sin consumo aún`,
    remainingRolls,
    remainingGrams,
    usedNormalRolls: input.usage.normalRolls,
    usedFiberRolls: input.usage.fiberRolls,
  };
}

export function sortMaintenanceSchedules(items: readonly MaintenanceScheduleView[]): MaintenanceScheduleView[] {
  return [...items].sort((left, right) => {
    if (left.sortKey !== right.sortKey) return left.sortKey - right.sortKey;
    const printer = left.printerName.localeCompare(right.printerName, "es");
    if (printer !== 0) return printer;
    return left.title.localeCompare(right.title, "es");
  });
}

export function countMaintenanceReminders(items: readonly MaintenanceScheduleView[]): {
  overdue: number;
  soon: number;
} {
  let overdue = 0;
  let soon = 0;
  for (const item of items) {
    if (item.status === MAINTENANCE_STATUS_OVERDUE) overdue += 1;
    if (item.status === MAINTENANCE_STATUS_SOON) soon += 1;
  }
  return { overdue, soon };
}
