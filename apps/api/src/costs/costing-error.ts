import { CostingError } from "@kubo-maker/shared";
import { apiError } from "../http/api-error";

export function rethrowCosting(error: unknown): never {
  if (error instanceof CostingError) {
    if (error.code === "insufficient_stock") {
      throw apiError("conflict", "insufficient_stock", error.message);
    }
    if (error.code === "lot_capacity") {
      throw apiError("conflict", "lot_capacity", error.message);
    }
    throw apiError("bad_request", "validation", error.message);
  }
  throw error;
}
