import {
  allocateFifo,
  calculateManufacturingCost,
  depreciationPerHour,
  gramsWithWaste,
  resolveWaste,
  sumMoney,
  type FifoLot,
  type ManufacturingCost,
  type MarginSource,
  type RoundingMode,
} from "@kubo-maker/shared";

export type PricingMaterial = {
  materialId: string;
  name: string;
  wastePercentage: string | null;
  requestedGrams: string;
  lots: FifoLot[];
};

export type PricingPrinter = {
  id: string;
  name: string;
  powerKw: string;
  maintenanceCostPerHour: string | null;
  acquisitionCost: string | null;
  residualValue: string | null;
  usefulLifeHours: string | null;
};

export type PricingSettings = {
  id: string;
  electricityPriceKwh: string;
  laborRateHour: string;
  globalWastePercentage: string;
  defaultMargin: string;
  roundingMode: RoundingMode;
};

export type PricedManufacturing = {
  breakdown: ManufacturingCost;
  snapshot: Record<string, unknown>;
};

export function priceManufacturing(input: {
  settings: PricingSettings;
  marginPercentage: string;
  marginSource: MarginSource;
  printer: PricingPrinter | null;
  printHours: string;
  laborHours: string;
  materials: PricingMaterial[];
  additionalItems: Array<{ description: string; amount: string }>;
}): PricedManufacturing {
  const materials = input.materials.map((material) => {
    const wastePercentage = resolveWaste(material.wastePercentage, input.settings.globalWastePercentage);
    const grams = gramsWithWaste(material.requestedGrams, wastePercentage);
    return { ...material, wastePercentage, gramsWithWaste: grams, fifo: allocateFifo(material.lots, grams) };
  });
  const depreciation = input.printer
    ? depreciationPerHour({
        acquisitionCost: input.printer.acquisitionCost,
        residualValue: input.printer.residualValue,
        usefulLifeHours: input.printer.usefulLifeHours,
      })
    : "0.0000";
  const breakdown = calculateManufacturingCost({
    materialCost: sumMoney(materials.map((material) => material.fifo.totalCost)),
    powerKw: input.printer?.powerKw ?? "0",
    printHours: input.printHours,
    electricityPriceKwh: input.settings.electricityPriceKwh,
    maintenanceCostPerHour: input.printer?.maintenanceCostPerHour ?? "0",
    depreciationPerHour: depreciation,
    laborRateHour: input.settings.laborRateHour,
    laborHours: input.laborHours,
    additionalCost: sumMoney(input.additionalItems.map((item) => item.amount)),
    marginPercentage: input.marginPercentage,
    roundingMode: input.settings.roundingMode,
  });

  return {
    breakdown,
    snapshot: {
      settingsId: input.settings.id,
      electricityPriceKwh: input.settings.electricityPriceKwh,
      laborRateHour: input.settings.laborRateHour,
      globalWastePercentage: input.settings.globalWastePercentage,
      defaultMargin: input.settings.defaultMargin,
      roundingMode: input.settings.roundingMode,
      marginSource: input.marginSource,
      printer: input.printer
        ? {
            id: input.printer.id,
            name: input.printer.name,
            powerKw: input.printer.powerKw,
            maintenanceCostPerHour: input.printer.maintenanceCostPerHour ?? "0.0000",
            depreciationPerHour: depreciation,
            acquisitionCost: input.printer.acquisitionCost,
            residualValue: input.printer.residualValue,
            usefulLifeHours: input.printer.usefulLifeHours,
          }
        : null,
      printHours: input.printHours,
      laborHours: input.laborHours,
      materials: materials.map((material) => ({
        materialId: material.materialId,
        name: material.name,
        wastePercentage: material.wastePercentage,
        requestedGrams: material.requestedGrams,
        gramsWithWaste: material.gramsWithWaste,
        allocations: material.fifo.allocations,
      })),
      additionalItems: input.additionalItems,
      unroundedSuggestedPrice: breakdown.unroundedSuggestedPrice,
    },
  };
}
