import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_MATERIAL_TYPE,
  MATERIAL_TYPES,
  isMaterialType,
} from "../dist/index.js";

test("closed material types include fiber variants and default to PLA", () => {
  assert.equal(DEFAULT_MATERIAL_TYPE, "PLA");
  assert.deepEqual(MATERIAL_TYPES, [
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
  ]);
  assert.equal(isMaterialType("PLA"), true);
  assert.equal(isMaterialType("PLA-CF"), true);
  assert.equal(isMaterialType("WOOD"), false);
});
