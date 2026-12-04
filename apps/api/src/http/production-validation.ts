import {
  JOB_BUCKETS,
  JOB_BUCKET_PENDING,
  QUALITY_APPROVED,
  QUALITY_REJECTED,
  QUALITY_RESULTS,
  type JobBucket,
  type QualityResult,
} from "@kubo-maker/shared";
import { parseOptionalString } from "./catalog-validation";
import { apiError } from "./api-error";
import { parseScaledDecimal } from "./quantity";
import { isRecord, parseUuid } from "./validation";

export type CreateProductionOrderInput = {
  orderId: string;
};

export type AssignPrinterInput = {
  printerId: string;
};

export type StartJobMaterial = {
  materialId: string;
  quantityG: string;
};

export type StartJobInput = {
  estimatedHours: string;
  materials: StartJobMaterial[];
  notes: string | null;
};

export type JobNoteInput = {
  notes: string | null;
};

export type FinishJobInput = {
  actualHours: string;
  notes: string | null;
};

export type ActualHoursInput = {
  actualHours: string;
};

export type QualityCheckInput = {
  productionJobId: string;
  result: QualityResult;
  observations: string | null;
};

export function parseCreateProductionOrder(body: unknown): CreateProductionOrderInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Production order data is invalid.");
  return { orderId: parseUuid(body.orderId, "Order") };
}

export function parseAssignPrinter(body: unknown): AssignPrinterInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Printer assignment is invalid.");
  return { printerId: parseUuid(body.printerId, "Printer") };
}

export function parseStartJob(body: unknown): StartJobInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Start job data is invalid.");
  if (!Array.isArray(body.materials) || body.materials.length === 0) {
    throw apiError("bad_request", "validation", "At least one material is required.");
  }
  const materials = body.materials.map((item, index) => {
    if (!isRecord(item)) {
      throw apiError("bad_request", "validation", `Material ${index + 1} is invalid.`);
    }
    return {
      materialId: parseUuid(item.materialId, "Material"),
      quantityG: parseScaledDecimal(item.quantityG, "Quantity", 4, { integerDigits: 10 }),
    };
  });
  return {
    estimatedHours: parseScaledDecimal(body.estimatedHours, "Estimated hours", 2, { integerDigits: 8 }),
    materials,
    notes: parseOptionalString(body.notes, "Notes", 2000) ?? null,
  };
}

export function parseJobNote(body: unknown): JobNoteInput {
  if (body === undefined || body === null) return { notes: null };
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Job note is invalid.");
  return { notes: parseOptionalString(body.notes, "Notes", 2000) ?? null };
}

export function parseFinishJob(body: unknown): FinishJobInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Finish job data is invalid.");
  return {
    actualHours: parseScaledDecimal(body.actualHours, "Actual hours", 2, { allowZero: true, integerDigits: 8 }),
    notes: parseOptionalString(body.notes, "Notes", 2000) ?? null,
  };
}

export function parseActualHours(body: unknown): ActualHoursInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Actual hours data is invalid.");
  return {
    actualHours: parseScaledDecimal(body.actualHours, "Actual hours", 2, { allowZero: true, integerDigits: 8 }),
  };
}

export function parseQualityCheck(body: unknown): QualityCheckInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Quality check data is invalid.");
  if (typeof body.result !== "string" || !(QUALITY_RESULTS as readonly string[]).includes(body.result)) {
    throw apiError("bad_request", "validation", "Quality result is invalid.");
  }
  return {
    productionJobId: parseUuid(body.productionJobId, "Production job"),
    result: body.result as QualityResult,
    observations: parseOptionalString(body.observations, "Observations", 2000) ?? null,
  };
}

export function parseJobBucket(value: string | undefined): JobBucket {
  if (!value) return JOB_BUCKET_PENDING;
  if (!(JOB_BUCKETS as readonly string[]).includes(value)) {
    throw apiError("bad_request", "validation", "Job bucket is invalid.");
  }
  return value as JobBucket;
}

export function assertQualityResult(result: string): asserts result is typeof QUALITY_APPROVED | typeof QUALITY_REJECTED {
  if (result !== QUALITY_APPROVED && result !== QUALITY_REJECTED) {
    throw apiError("bad_request", "validation", "Quality result is invalid.");
  }
}
