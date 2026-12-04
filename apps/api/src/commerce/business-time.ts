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
