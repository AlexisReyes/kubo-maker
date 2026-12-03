import { apiError } from "./api-error";

const DECIMAL_PATTERN = /^\d+(\.\d+)?$/;

export function parseScaledDecimal(
  value: unknown,
  label: string,
  scale: number,
  options: { allowZero?: boolean; integerDigits?: number } = {},
): string {
  if (typeof value !== "number" && typeof value !== "string") {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  const text = typeof value === "number" ? value.toString() : value.trim();
  if (!DECIMAL_PATTERN.test(text)) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > scale || whole.length > (options.integerDigits ?? 10)) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  const normalized = `${BigInt(whole).toString()}.${fraction.padEnd(scale, "0")}`;
  if (!options.allowZero && /^0\.0+$/.test(normalized)) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  return normalized;
}

export function parsePercentage(value: unknown, label: string, maximumExclusive?: number): string {
  const parsed = parseScaledDecimal(value, label, 4, { allowZero: true, integerDigits: 3 });
  if (maximumExclusive !== undefined && Number(parsed) >= maximumExclusive) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  return parsed;
}
