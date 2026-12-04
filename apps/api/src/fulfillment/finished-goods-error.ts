import { FinishedGoodsError } from "@kubo-maker/shared";
import { apiError } from "../http/api-error";

export function rethrowFinished(error: unknown): never {
  if (error instanceof FinishedGoodsError) {
    const status = error.code === "invalid_quantity" || error.code === "empty_delivery" ? "bad_request" : "conflict";
    throw apiError(status, error.code, error.message);
  }
  throw error;
}
