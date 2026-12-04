import { toast } from "sonner";
import type { ApiResult } from "./api";

export function notifyResult(result: ApiResult<unknown>, success: string): boolean {
  if (result.ok) {
    toast.success(success);
    return true;
  }
  toast.error(result.error ?? "No se pudo completar la acción.");
  return false;
}
