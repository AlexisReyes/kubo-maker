const SCALE = 8;
const FACTOR = 10n ** BigInt(SCALE);

export class CostingError extends Error {
  readonly code: CostingCode;
  readonly availableGrams?: string;

  constructor(code: CostingCode, message: string, availableGrams?: string) {
    super(message);
    this.name = "CostingError";
    this.code = code;
    this.availableGrams = availableGrams;
  }
}

export type CostingCode =
  | "insufficient_stock"
  | "invalid_quantity"
  | "invalid_margin"
  | "invalid_decimal"
  | "invalid_rounding"
  | "invalid_depreciation"
  | "lot_capacity";

export function parseDecimal(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(value.trim());
  if (!match) {
    throw new CostingError("invalid_decimal", `Invalid decimal ${value}.`);
  }
  const fraction = (match[2] ?? "").padEnd(SCALE, "0");
  return BigInt(match[1]) * FACTOR + BigInt(fraction);
}

export function formatDecimal(value: bigint, places: number): string {
  if (places < 0 || places > SCALE) {
    throw new CostingError("invalid_decimal", "Decimal scale is invalid.");
  }
  const rounded = roundToPlaces(value, places);
  const negative = rounded < 0n;
  const absolute = negative ? -rounded : rounded;
  const factor = 10n ** BigInt(places);
  const whole = absolute / factor;
  const body = places === 0 ? whole.toString() : `${whole.toString()}.${(absolute % factor).toString().padStart(places, "0")}`;
  return negative ? `-${body}` : body;
}

export function addDecimal(left: bigint, right: bigint): bigint {
  return left + right;
}

export function compareDecimal(left: bigint, right: bigint): number {
  if (left === right) return 0;
  return left > right ? 1 : -1;
}

export function multiplyDecimal(left: bigint, right: bigint): bigint {
  return divideHalfUp(left * right, FACTOR);
}

export function multiplyAll(values: readonly bigint[]): bigint {
  if (values.length === 0) return FACTOR;
  if (values.length === 1) return values[0];
  let numerator = values[0];
  for (const value of values.slice(1)) numerator *= value;
  return divideHalfUp(numerator, FACTOR ** BigInt(values.length - 1));
}

export function divideDecimal(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new CostingError("invalid_decimal", "Division by zero.");
  }
  return divideHalfUp(numerator * FACTOR, denominator);
}

export function applyRatio(value: bigint, numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new CostingError("invalid_decimal", "Division by zero.");
  }
  return divideHalfUp(value * numerator, denominator);
}

export function roundMoney(value: bigint): bigint {
  return roundToPlaces(value, 2) * 10n ** BigInt(SCALE - 2);
}

export function roundQuantity(value: bigint): bigint {
  return roundToPlaces(value, 4) * 10n ** BigInt(SCALE - 4);
}

export function roundToStep(value: bigint, stepPesos: bigint): bigint {
  if (stepPesos <= 0n) {
    throw new CostingError("invalid_rounding", "Rounding step is invalid.");
  }
  const step = stepPesos * FACTOR;
  return divideHalfUp(value, step) * step;
}

/** Round money up to the next multiple of `stepPesos` pesos (never down). Exact multiples stay. */
export function ceilToStep(value: bigint, stepPesos: bigint): bigint {
  if (stepPesos <= 0n) {
    throw new CostingError("invalid_rounding", "Rounding step is invalid.");
  }
  const step = stepPesos * FACTOR;
  if (value === 0n) return 0n;
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const quotient = absolute / step;
  const remainder = absolute % step;
  const ceiled = remainder === 0n ? quotient : quotient + 1n;
  const result = ceiled * step;
  return negative ? -result : result;
}

function roundToPlaces(value: bigint, places: number): bigint {
  return divideHalfUp(value, 10n ** BigInt(SCALE - places));
}

function divideHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new CostingError("invalid_decimal", "Division by zero.");
  }
  const negative = (numerator < 0n) !== (denominator < 0n);
  const absoluteNumerator = numerator < 0n ? -numerator : numerator;
  const absoluteDenominator = denominator < 0n ? -denominator : denominator;
  const quotient = absoluteNumerator / absoluteDenominator;
  const remainder = absoluteNumerator % absoluteDenominator;
  const rounded = remainder * 2n >= absoluteDenominator ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}
