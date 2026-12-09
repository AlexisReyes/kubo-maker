import { apiError } from "../http/api-error";

export function businessTimeZone(): string {
  const zone = process.env.KUBO_BUSINESS_TIMEZONE?.trim();
  if (!zone) {
    throw apiError("conflict", "business_timezone_missing", "KUBO_BUSINESS_TIMEZONE must be set.");
  }
  try {
    Intl.DateTimeFormat(undefined, { timeZone: zone });
  } catch {
    throw apiError("conflict", "business_timezone_invalid", "KUBO_BUSINESS_TIMEZONE is invalid.");
  }
  return zone;
}

export function businessCalendarDate(at: Date = new Date(), timeZone = businessTimeZone()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) {
    throw apiError("conflict", "business_timezone_invalid", "Could not resolve the business date.");
  }
  return `${year}-${month}-${day}`;
}

export function formatBusinessDateTime(at: Date, timeZone = businessTimeZone()): string {
  return new Intl.DateTimeFormat("es-MX", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(at);
}

export function businessDayBounds(date: string, timeZone = businessTimeZone()): { gte: Date; lt: Date } {
  return {
    gte: zonedMidnightUtc(date, timeZone),
    lt: zonedMidnightUtc(nextCalendarDate(date), timeZone),
  };
}

export function recentBusinessDates(count: number, at: Date = new Date()): string[] {
  if (!Number.isInteger(count) || count < 1) {
    throw apiError("conflict", "business_timezone_invalid", "Business date window is invalid.");
  }
  const today = businessCalendarDate(at);
  const dates: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    dates.push(shiftCalendarDate(today, -offset));
  }
  return dates;
}

function nextCalendarDate(date: string): string {
  return shiftCalendarDate(date, 1);
}

function shiftCalendarDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function zonedMidnightUtc(date: string, timeZone: string): Date {
  const utcGuess = new Date(`${date}T00:00:00.000Z`);
  let instant = utcGuess;
  // The first offset can be wrong when the guess crosses a DST boundary.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    instant = new Date(utcGuess.getTime() - zoneOffsetMilliseconds(instant, timeZone));
  }
  return instant;
}

function zoneOffsetMilliseconds(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  let year = Number(read("year"));
  let month = Number(read("month"));
  let day = Number(read("day"));
  let hour = Number(read("hour"));
  if (hour === 24) {
    hour = 0;
    const rolled = new Date(Date.UTC(year, month - 1, day + 1));
    year = rolled.getUTCFullYear();
    month = rolled.getUTCMonth() + 1;
    day = rolled.getUTCDate();
  }
  const zonedAsUtc = Date.UTC(year, month - 1, day, hour, Number(read("minute")), Number(read("second")));
  return zonedAsUtc - instant.getTime();
}
