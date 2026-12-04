import { apiError } from "../http/api-error";
import { parseLimit, parseOffset } from "../http/catalog-validation";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const FILTER_MAX_LENGTH = 100;
const DEFAULT_LIMIT = 100;

export type AuditListQuery = {
  action?: string;
  entityType?: string;
  date?: string;
  limit: number;
  offset: number;
};

export function parseAuditListQuery(input: {
  action?: unknown;
  entityType?: unknown;
  date?: unknown;
  limit?: unknown;
  offset?: unknown;
}): AuditListQuery {
  return {
    action: parseFilter(input.action, "Action"),
    entityType: parseFilter(input.entityType, "Entity type"),
    date: parseDate(input.date),
    limit: parseLimit(optionalQueryString(input.limit, "Limit"), DEFAULT_LIMIT),
    offset: parseOffset(optionalQueryString(input.offset, "Offset")),
  };
}

function parseFilter(value: unknown, label: string): string | undefined {
  const text = optionalQueryString(value, label);
  if (text === undefined) return undefined;
  const trimmed = text.trim();
  if (trimmed.length === 0) return undefined;
  if (trimmed.length > FILTER_MAX_LENGTH) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  return trimmed;
}

function parseDate(value: unknown): string | undefined {
  const text = optionalQueryString(value, "Date");
  if (text === undefined || text.trim() === "") return undefined;
  const match = DATE_PATTERN.exec(text.trim());
  if (!match) {
    throw apiError("bad_request", "validation", "Date is invalid.");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    throw apiError("bad_request", "validation", "Date is invalid.");
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function optionalQueryString(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  return value;
}
