import { DashboardRangeError, parseDashboardRangeDays, type DashboardRangeDays } from "@kubo-maker/shared";
import { apiError } from "./api-error";

export function parseDashboardDays(value: unknown): DashboardRangeDays {
  if (Array.isArray(value)) {
    throw apiError("bad_request", "invalid_range", "Dashboard range is invalid.");
  }
  try {
    return parseDashboardRangeDays(value);
  } catch (error) {
    if (error instanceof DashboardRangeError) {
      throw apiError("bad_request", error.code, error.message);
    }
    throw error;
  }
}
