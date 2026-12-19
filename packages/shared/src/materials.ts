export const DEFAULT_MATERIAL_TYPE = "PLA";

export const MATERIAL_TYPES = [
  "PLA",
  "PETG",
  "TPU",
  "ABS",
  "ASA",
  "Nylon",
  "Policarbonato",
  "PVA",
  "HIPS",
  "PLA-CF",
  "PETG-CF",
  "ABS-CF",
  "ASA-CF",
  "Nylon-CF",
  "Policarbonato-CF",
] as const;

export type MaterialType = (typeof MATERIAL_TYPES)[number];

export function isMaterialType(value: string): value is MaterialType {
  return (MATERIAL_TYPES as readonly string[]).includes(value);
}
