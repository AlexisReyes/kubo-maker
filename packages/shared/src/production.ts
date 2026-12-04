export const PRODUCTION_ORDER_STATUS_OPEN = "OPEN";
export const PRODUCTION_ORDER_STATUS_CLOSED = "CLOSED";
export const PRODUCTION_ORDER_STATUSES = [
  PRODUCTION_ORDER_STATUS_OPEN,
  PRODUCTION_ORDER_STATUS_CLOSED,
] as const;
export type ProductionOrderStatus = (typeof PRODUCTION_ORDER_STATUSES)[number];

export const JOB_STATUS_PENDING = "PENDING";
export const JOB_STATUS_SCHEDULED = "SCHEDULED";
export const JOB_STATUS_IN_PRODUCTION = "IN_PRODUCTION";
export const JOB_STATUS_PAUSED = "PAUSED";
export const JOB_STATUS_FINISHED = "FINISHED";
export const JOB_STATUS_FAILED = "FAILED";
export const JOB_STATUS_CANCELLED = "CANCELLED";
export const JOB_STATUSES = [
  JOB_STATUS_PENDING,
  JOB_STATUS_SCHEDULED,
  JOB_STATUS_IN_PRODUCTION,
  JOB_STATUS_PAUSED,
  JOB_STATUS_FINISHED,
  JOB_STATUS_FAILED,
  JOB_STATUS_CANCELLED,
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const QUALITY_APPROVED = "APPROVED";
export const QUALITY_REJECTED = "REJECTED";
export const QUALITY_RESULTS = [QUALITY_APPROVED, QUALITY_REJECTED] as const;
export type QualityResult = (typeof QUALITY_RESULTS)[number];

export const JOB_BUCKET_PENDING = "pending";
export const JOB_BUCKET_IN_PRODUCTION = "in_production";
export const JOB_BUCKET_FINISHED = "finished";
export const JOB_BUCKETS = [JOB_BUCKET_PENDING, JOB_BUCKET_IN_PRODUCTION, JOB_BUCKET_FINISHED] as const;
export type JobBucket = (typeof JOB_BUCKETS)[number];

export type JobTransition =
  | "assign"
  | "start"
  | "pause"
  | "resume"
  | "finish"
  | "fail"
  | "cancel";

const TRANSITIONS: Record<JobTransition, { from: readonly JobStatus[]; to: JobStatus }> = {
  assign: { from: [JOB_STATUS_PENDING, JOB_STATUS_SCHEDULED], to: JOB_STATUS_SCHEDULED },
  start: { from: [JOB_STATUS_SCHEDULED], to: JOB_STATUS_IN_PRODUCTION },
  pause: { from: [JOB_STATUS_IN_PRODUCTION], to: JOB_STATUS_PAUSED },
  resume: { from: [JOB_STATUS_PAUSED], to: JOB_STATUS_IN_PRODUCTION },
  finish: { from: [JOB_STATUS_IN_PRODUCTION, JOB_STATUS_PAUSED], to: JOB_STATUS_FINISHED },
  fail: { from: [JOB_STATUS_IN_PRODUCTION, JOB_STATUS_PAUSED], to: JOB_STATUS_FAILED },
  cancel: { from: [JOB_STATUS_PENDING, JOB_STATUS_SCHEDULED], to: JOB_STATUS_CANCELLED },
};

export type JobEventLike = {
  previousStatus: JobStatus | null;
  newStatus: JobStatus;
  occurredAt: string;
};

export type LineProgressInput = {
  orderItemId: string;
  jobs: Array<{
    status: JobStatus;
    qualityResult: QualityResult | null;
  }>;
};

export function canTransitionJob(from: JobStatus, transition: JobTransition): boolean {
  return TRANSITIONS[transition].from.includes(from);
}

export function nextJobStatus(from: JobStatus, transition: JobTransition): JobStatus {
  if (!canTransitionJob(from, transition)) {
    throw new Error(`Cannot ${transition} a job in status ${from}.`);
  }
  return TRANSITIONS[transition].to;
}

export function jobStatusesForBucket(bucket: JobBucket): readonly JobStatus[] {
  if (bucket === JOB_BUCKET_PENDING) return [JOB_STATUS_PENDING, JOB_STATUS_SCHEDULED];
  if (bucket === JOB_BUCKET_IN_PRODUCTION) return [JOB_STATUS_IN_PRODUCTION, JOB_STATUS_PAUSED];
  return [JOB_STATUS_FINISHED];
}

export function isOpenJobStatus(status: JobStatus): boolean {
  return (
    status === JOB_STATUS_PENDING ||
    status === JOB_STATUS_SCHEDULED ||
    status === JOB_STATUS_IN_PRODUCTION ||
    status === JOB_STATUS_PAUSED
  );
}

export function isTerminalJobStatus(status: JobStatus): boolean {
  return (
    status === JOB_STATUS_FINISHED || status === JOB_STATUS_FAILED || status === JOB_STATUS_CANCELLED
  );
}

export function canReprintFrom(status: JobStatus, qualityResult: QualityResult | null): boolean {
  if (status === JOB_STATUS_FAILED) return true;
  return status === JOB_STATUS_FINISHED && qualityResult === QUALITY_REJECTED;
}

export function lineReadyForDelivery(jobs: LineProgressInput["jobs"]): boolean {
  return jobs.some((job) => job.status === JOB_STATUS_FINISHED && job.qualityResult === QUALITY_APPROVED);
}

export function canCloseProductionOrder(lines: LineProgressInput[]): boolean {
  if (lines.length === 0) return false;
  for (const line of lines) {
    if (line.jobs.some((job) => isOpenJobStatus(job.status))) return false;
    if (!lineReadyForDelivery(line.jobs)) return false;
  }
  return true;
}

/** Effective hours: only IN_PRODUCTION segments. Elapsed hours: wall clock from first start to finish/now. */
export function calculateJobTimes(
  events: JobEventLike[],
  options: { now: string; finishedAt?: string | null } = { now: new Date().toISOString() },
): { effectiveHours: string; elapsedHours: string } {
  const sorted = [...events].sort(
    (a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime(),
  );
  let effectiveMs = 0;
  let segmentStart: number | null = null;
  let firstStart: number | null = null;
  let lastEnd: number | null = null;

  for (const event of sorted) {
    const at = new Date(event.occurredAt).getTime();
    if (event.newStatus === JOB_STATUS_IN_PRODUCTION) {
      if (firstStart === null) firstStart = at;
      segmentStart = at;
    } else if (
      segmentStart !== null &&
      (event.newStatus === JOB_STATUS_PAUSED ||
        event.newStatus === JOB_STATUS_FINISHED ||
        event.newStatus === JOB_STATUS_FAILED)
    ) {
      effectiveMs += at - segmentStart;
      segmentStart = null;
      if (event.newStatus === JOB_STATUS_FINISHED || event.newStatus === JOB_STATUS_FAILED) {
        lastEnd = at;
      }
    }
  }

  const nowMs = new Date(options.now).getTime();
  if (segmentStart !== null) {
    effectiveMs += nowMs - segmentStart;
  }
  const endMs = options.finishedAt
    ? new Date(options.finishedAt).getTime()
    : lastEnd ?? (firstStart !== null ? nowMs : null);
  const elapsedMs = firstStart !== null && endMs !== null ? Math.max(0, endMs - firstStart) : 0;

  return {
    effectiveHours: msToHours(effectiveMs),
    elapsedHours: msToHours(elapsedMs),
  };
}

function msToHours(ms: number): string {
  const hours = ms / 3_600_000;
  return hours.toFixed(4);
}

export function formatProductionFolio(value: number): string {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error("Sequence value must be a positive integer.");
  }
  return `OF-${String(value).padStart(6, "0")}`;
}
