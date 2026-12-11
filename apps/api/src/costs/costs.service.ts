import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { CostCalculation, CostSettings, Printer } from "@prisma/client";
import {
  CostingError,
  depreciationPerHour,
  resolveMargin,
  type ManufacturingCost,
  type MarginScope,
} from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { businessDayBounds } from "../commerce/business-time";
import { apiError } from "../http/api-error";
import { lockMaterialRows, runStockTransaction } from "../inventory/material-lock";
import {
  assertAcquisitionExpense,
  type CalculationAddition,
  type CalculationMaterial,
  type PrinterInput,
} from "../http/inventory-validation";
import { fixed, toFifoLot } from "../inventory/inventory-views";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import { rethrowCosting } from "./costing-error";
import {
  presentCalculation,
  presentMargin,
  presentPrinter,
  presentSettings,
  type CalculationView,
  type PriceSkip,
  type PriceUpdate,
  type PrinterView,
} from "./cost-views";
import { priceManufacturing, type PricingPrinter, type PricingSettings } from "./price-manufacturing";

function printerPurchasedAt(value: string | null): Date | null {
  if (value === null) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return businessDayBounds(value).gte;
  }
  return new Date(value);
}

type Tx = Prisma.TransactionClient;
type RecalcScope =
  | { all: true }
  | { materialId: string }
  | { printerId: string }
  | { categoryId: string }
  | { productId: string }
  | { variantId: string };

type ProfileRecord = Prisma.CostProfileGetPayload<{ include: typeof profileInclude }>;

const profileInclude = {
  materials: true,
  additions: true,
  printer: true,
  product: true,
  variant: { include: { product: true } },
} as const;

class SkipPrice extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

@Injectable()
export class CostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listPrinters(includeInactive: boolean): Promise<{ printers: PrinterView[] }> {
    const printers = await this.prisma.client.printer.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: { name: "asc" },
    });
    return { printers: printers.map(presentPrinter) };
  }

  async createPrinter(actor: AuthenticatedUser, input: PrinterInput): Promise<PrinterView> {
    this.assertDepreciation(input);
    assertAcquisitionExpense(input);
    return this.prisma.client.$transaction(async (tx) => {
      const printer = await tx.printer.create({
        data: {
          ...input,
          purchasedAt: printerPurchasedAt(input.purchasedAt),
        },
      });
      const view = presentPrinter(printer);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "printer.created",
        entityType: "printer",
        entityId: printer.id,
        newData: view,
      });
      return view;
    });
  }

  async updatePrinter(actor: AuthenticatedUser, printerId: string, changes: Partial<PrinterInput>): Promise<{
    printer: PrinterView;
    suggestedPrices: PriceUpdate[];
    skippedPrices: PriceSkip[];
  }> {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.printer.findUnique({ where: { id: printerId } });
      if (!existing) throw apiError("not_found", "not_found", "Printer does not exist.");
      const next = {
        ...presentPrinter(existing),
        ...changes,
      };
      if (!next.countAcquisitionAsExpense) {
        next.purchasedAt = null;
        changes = { ...changes, purchasedAt: null };
      }
      this.assertDepreciation(next);
      assertAcquisitionExpense({
        countAcquisitionAsExpense: next.countAcquisitionAsExpense,
        acquisitionCost: next.acquisitionCost,
        purchasedAt: next.purchasedAt,
      });
      const { purchasedAt: _purchasedAt, ...scalarChanges } = changes;
      const data: Prisma.PrinterUpdateInput = { ...scalarChanges };
      if ("purchasedAt" in changes || !next.countAcquisitionAsExpense) {
        data.purchasedAt = printerPurchasedAt(next.purchasedAt);
      }
      const printer = await tx.printer.update({ where: { id: printerId }, data });
      const view = presentPrinter(printer);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "printer.updated",
        entityType: "printer",
        entityId: printer.id,
        previousData: presentPrinter(existing),
        newData: view,
      });
      const prices = await this.recalculate(tx, { printerId });
      return { printer: view, ...prices };
    }, transactionOptions),
    );
  }

  async setPrinterActive(actor: AuthenticatedUser, printerId: string, isActive: boolean): Promise<PrinterView> {
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.printer.findUnique({ where: { id: printerId } });
      if (!existing) throw apiError("not_found", "not_found", "Printer does not exist.");
      const printer = await tx.printer.update({ where: { id: printerId }, data: { isActive } });
      const view = presentPrinter(printer);
      await this.audit.record(tx, {
        userId: actor.id,
        action: isActive ? "printer.activated" : "printer.deactivated",
        entityType: "printer",
        entityId: printer.id,
        previousData: presentPrinter(existing),
        newData: view,
      });
      return view;
    });
  }

  async listSettings(): Promise<{ current: ReturnType<typeof presentSettings> | null; history: ReturnType<typeof presentSettings>[] }> {
    const history = await this.prisma.client.costSettings.findMany({
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      take: 20,
    });
    return { current: history[0] ? presentSettings(history[0]) : null, history: history.map(presentSettings) };
  }

  async createSettings(actor: AuthenticatedUser, input: SettingsInput) {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
      const settings = await tx.costSettings.create({ data: { ...input, effectiveFrom: new Date() } });
      const view = presentSettings(settings);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "cost_settings.created",
        entityType: "cost_settings",
        entityId: settings.id,
        newData: view,
      });
      const prices = await this.recalculate(tx, { all: true });
      return { settings: view, ...prices };
    }, transactionOptions),
    );
  }

  async listMargins() {
    const margins = await this.prisma.client.marginOverride.findMany({
      include: { category: true, product: true, variant: true },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      take: 100,
    });
    return { margins: margins.map(presentMargin) };
  }

  async createMargin(
    actor: AuthenticatedUser,
    input: { scopeType: MarginScope; categoryId: string | null; productId: string | null; variantId: string | null; marginPercentage: string },
  ) {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
      await this.assertMarginTarget(tx, input);
      const margin = await tx.marginOverride.create({
        data: { ...input, effectiveFrom: new Date() },
        include: { category: true, product: true, variant: true },
      });
      const view = presentMargin(margin);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "margin_override.created",
        entityType: "margin_override",
        entityId: margin.id,
        newData: view,
      });
      const scope: RecalcScope =
        input.scopeType === "CATEGORY"
          ? { categoryId: input.categoryId ?? "" }
          : input.scopeType === "PRODUCT"
            ? { productId: input.productId ?? "" }
            : { variantId: input.variantId ?? "" };
      const prices = await this.recalculate(tx, scope);
      return { margin: view, ...prices };
    }, transactionOptions),
    );
  }

  async listCalculations(productId?: string, variantId?: string, limit = 20, offset = 0) {
    const calculations = await this.prisma.client.costCalculation.findMany({
      where: { productId, variantId },
      include: { additionalItems: true },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    });
    return { calculations: calculations.map(presentCalculation) };
  }

  async calculate(actor: AuthenticatedUser, input: CalculationInput): Promise<CalculationResult> {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
      const result = await this.calculateIn(tx, input, "interactive");
      await this.audit.record(tx, {
        userId: actor.id,
        action: "cost_calculation.created",
        entityType: "cost_calculation",
        entityId: result.calculation.id,
        newData: { calculationId: result.calculation.id, suggestedPrice: result.calculation.suggestedPrice, salePrice: result.salePrice },
      });
      return result;
    }, transactionOptions),
    );
  }

  async preview(input: CalculationInput): Promise<{ suggestedPrice: string; totalCost: string; salePrice: string | null }> {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
        const settings = await this.currentSettings(tx);
        if (!settings) throw apiError("conflict", "cost_settings_missing", "Cost settings are missing.");
        const priced = await this.price(tx, input, settings, "interactive");
        const target = await this.resolveTarget(tx, input);
        return {
          suggestedPrice: priced.breakdown.suggestedPrice,
          totalCost: priced.breakdown.totalCost,
          salePrice: target.salePrice,
        };
      }, transactionOptions),
    );
  }

  async persistQuoteItemCalculation(
    tx: Tx,
    quoteItemId: string,
    input: CalculationInput,
  ): Promise<CalculationView> {
    const settings = await this.currentSettings(tx);
    if (!settings) throw apiError("conflict", "cost_settings_missing", "Cost settings are missing.");
    const priced = await this.price(tx, input, settings, "interactive");
    const calculation = await this.persistCalculation(tx, priced, input, quoteItemId);
    return presentCalculation(calculation);
  }

  async recalculate(tx: Tx, scope: RecalcScope): Promise<{ suggestedPrices: PriceUpdate[]; skippedPrices: PriceSkip[] }> {
    const settings = await this.currentSettings(tx);
    if (!settings) return { suggestedPrices: [], skippedPrices: [] };
    const profiles = await this.profilesFor(tx, scope);
    await lockMaterialRows(
      tx,
      profiles.flatMap((profile) => profile.materials.map((material) => material.materialId)),
    );
    const suggestedPrices: PriceUpdate[] = [];
    const skippedPrices: PriceSkip[] = [];
    for (const profile of profiles) {
      const targetType = profile.variantId ? "variant" : "product";
      const targetId = profile.variantId ?? profile.productId ?? profile.id;
      try {
        const update = await this.repriceProfile(tx, profile, settings);
        if (update) suggestedPrices.push(update);
      } catch (error) {
        if (error instanceof SkipPrice || error instanceof CostingError) {
          skippedPrices.push({ targetType, targetId, suggestedPrice: "", reason: error instanceof SkipPrice ? error.reason : error.code });
          continue;
        }
        throw error;
      }
    }
    return { suggestedPrices, skippedPrices };
  }

  private async repriceProfile(tx: Tx, profile: ProfileRecord, settings: CostSettings): Promise<PriceUpdate | null> {
    const product = profile.variant?.product ?? profile.product;
    if (!product) throw new SkipPrice("target_missing");
    const input: CalculationInput = {
      productId: product.id,
      variantId: profile.variantId,
      printerId: profile.printerId,
      printHours: fixed(profile.printHours, 4),
      laborHours: fixed(profile.laborHours, 4),
      materials: profile.materials.map((material) => ({ materialId: material.materialId, weightG: fixed(material.weightG, 4) })),
      additionalItems: profile.additions.map((item) => ({ description: item.description, amount: fixed(item.amount, 2) })),
      saveProfile: false,
    };
    const priced = await this.price(tx, input, settings, "recalculate");
    const latest = await tx.costCalculation.findFirst({
      where: profile.variantId ? { variantId: profile.variantId } : { productId: product.id, variantId: null },
      orderBy: { createdAt: "desc" },
    });
    if (latest && this.samePrice(latest, priced.breakdown)) return null;
    await this.persistCalculation(tx, priced, input);
    await this.writeSuggestedPrice(tx, profile.variantId, product.id, priced.breakdown.suggestedPrice);
    return {
      targetType: profile.variantId ? "variant" : "product",
      targetId: profile.variantId ?? product.id,
      suggestedPrice: priced.breakdown.suggestedPrice,
    };
  }

  private async calculateIn(tx: Tx, input: CalculationInput, mode: "interactive"): Promise<CalculationResult> {
    const settings = await this.currentSettings(tx);
    if (!settings) throw apiError("conflict", "cost_settings_missing", "Cost settings are missing.");
    const priced = await this.price(tx, input, settings, mode);
    const calculation = await this.persistCalculation(tx, priced, input);
    const target = await this.resolveTarget(tx, input);
    let suggestedPrice: string | null = null;
    if (input.saveProfile && (target.productId || target.variantId)) {
      await this.saveProfile(tx, input, target.productId, target.variantId);
      await this.writeSuggestedPrice(tx, target.variantId, target.productId, priced.breakdown.suggestedPrice);
      suggestedPrice = priced.breakdown.suggestedPrice;
    }
    return { calculation: presentCalculation(calculation), salePrice: target.salePrice, suggestedPrice };
  }

  private async price(tx: Tx, input: CalculationInput, settings: CostSettings, mode: "interactive" | "recalculate") {
    const target = await this.resolveTarget(tx, input);
    const margin = await this.resolveMarginFor(tx, settings, target);
    try {
      const printer = await this.loadPrinter(tx, input.printerId, mode);
      const materials = await this.loadMaterials(tx, input.materials, mode);
      return {
        ...priceManufacturing({
          settings: this.toSettings(settings),
          marginPercentage: margin.marginPercentage,
          marginSource: margin.source,
          printer,
          printHours: input.printHours,
          laborHours: input.laborHours,
          materials,
          additionalItems: input.additionalItems,
        }),
        productId: target.productId,
        variantId: target.variantId,
      };
    } catch (error) {
      if (mode === "recalculate" && (error instanceof SkipPrice || error instanceof CostingError)) throw error;
      rethrowCosting(error);
    }
  }

  private async persistCalculation(
    tx: Tx,
    priced: { breakdown: ManufacturingCost; snapshot: Record<string, unknown>; productId: string | null; variantId: string | null },
    input: CalculationInput,
    quoteItemId: string | null = null,
  ) {
    return tx.costCalculation.create({
      data: {
        productId: priced.productId,
        variantId: priced.variantId,
        quoteItemId,
        printerId: input.printerId,
        settingsSnapshot: priced.snapshot as Prisma.InputJsonValue,
        materialCost: priced.breakdown.materialCost,
        electricityCost: priced.breakdown.electricityCost,
        maintenanceCost: priced.breakdown.maintenanceCost,
        depreciationCost: priced.breakdown.depreciationCost,
        laborCost: priced.breakdown.laborCost,
        additionalCost: priced.breakdown.additionalCost,
        totalCost: priced.breakdown.totalCost,
        marginPercentage: priced.breakdown.marginPercentage,
        suggestedPrice: priced.breakdown.suggestedPrice,
        additionalItems: { create: input.additionalItems },
      },
      include: { additionalItems: true },
    });
  }

  private async saveProfile(tx: Tx, input: CalculationInput, productId: string | null, variantId: string | null): Promise<void> {
    if (variantId) {
      await tx.$queryRaw`SELECT "id" FROM "product_variants" WHERE "id" = CAST(${variantId} AS uuid) FOR UPDATE`;
    } else if (productId) {
      await tx.$queryRaw`SELECT "id" FROM "products" WHERE "id" = CAST(${productId} AS uuid) FOR UPDATE`;
    }
    const data = { printerId: input.printerId, printHours: input.printHours, laborHours: input.laborHours };
    const existing = variantId
      ? await tx.costProfile.findUnique({ where: { variantId } })
      : await tx.costProfile.findUnique({ where: { productId: productId ?? "" } });
    const profile = existing
      ? await tx.costProfile.update({ where: { id: existing.id }, data })
      : await tx.costProfile.create({
          data: { ...data, productId: variantId ? null : productId, variantId },
        });
    await tx.$queryRaw`SELECT "id" FROM "cost_profiles" WHERE "id" = CAST(${profile.id} AS uuid) FOR UPDATE`;
    await tx.costProfileMaterial.deleteMany({ where: { costProfileId: profile.id } });
    await tx.costProfileAdditionalItem.deleteMany({ where: { costProfileId: profile.id } });
    if (input.materials.length > 0) {
      await tx.costProfileMaterial.createMany({
        data: input.materials.map((material) => ({
          costProfileId: profile.id,
          materialId: material.materialId,
          weightG: material.weightG,
        })),
      });
    }
    if (input.additionalItems.length > 0) {
      await tx.costProfileAdditionalItem.createMany({
        data: input.additionalItems.map((item) => ({ costProfileId: profile.id, ...item })),
      });
    }
  }

  private async writeSuggestedPrice(tx: Tx, variantId: string | null, productId: string | null, suggestedPrice: string): Promise<void> {
    if (variantId) {
      await tx.productVariant.update({ where: { id: variantId }, data: { suggestedPrice } });
      return;
    }
    if (productId) {
      await tx.product.update({ where: { id: productId }, data: { suggestedPrice } });
    }
  }

  private async resolveTarget(tx: Tx, input: CalculationInput): Promise<Target> {
    if (input.variantId) {
      const variant = await tx.productVariant.findUnique({ where: { id: input.variantId }, include: { product: true } });
      if (!variant) throw apiError("not_found", "not_found", "Variant does not exist.");
      if (input.productId && input.productId !== variant.productId) {
        throw apiError("bad_request", "validation", "Variant does not belong to the product.");
      }
      return {
        productId: variant.productId,
        variantId: variant.id,
        categoryId: variant.product.categoryId,
        salePrice: variant.salePrice === null ? fixed(variant.product.salePrice, 2) : fixed(variant.salePrice, 2),
      };
    }
    if (input.productId) {
      const product = await tx.product.findUnique({ where: { id: input.productId } });
      if (!product) throw apiError("not_found", "not_found", "Product does not exist.");
      return { productId: product.id, variantId: null, categoryId: product.categoryId, salePrice: fixed(product.salePrice, 2) };
    }
    return { productId: null, variantId: null, categoryId: null, salePrice: null };
  }

  private async resolveMarginFor(tx: Tx, settings: CostSettings, target: Target) {
    return resolveMargin({
      variantMargin: target.variantId ? await this.latestMargin(tx, { variantId: target.variantId }) : null,
      productMargin: target.productId ? await this.latestMargin(tx, { productId: target.productId }) : null,
      categoryMargin: target.categoryId ? await this.latestMargin(tx, { categoryId: target.categoryId }) : null,
      defaultMargin: fixed(settings.defaultMargin, 4),
    });
  }

  private async latestMargin(tx: Tx, where: Prisma.MarginOverrideWhereInput): Promise<string | null> {
    const margin = await tx.marginOverride.findFirst({
      where,
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    });
    return margin ? fixed(margin.marginPercentage, 4) : null;
  }

  private async loadPrinter(tx: Tx, printerId: string | null, mode: "interactive" | "recalculate"): Promise<PricingPrinter | null> {
    if (!printerId) return null;
    const printer = await tx.printer.findUnique({ where: { id: printerId } });
    if (!printer) this.fail(mode, "not_found", "not_found", "Printer does not exist.");
    if (!printer.isActive) this.fail(mode, "conflict", "printer_inactive", "Printer is inactive.");
    return this.toPrinter(printer);
  }

  private async loadMaterials(tx: Tx, lines: CalculationMaterial[], mode: "interactive" | "recalculate") {
    const ids = [...new Set(lines.map((line) => line.materialId))].sort();
    await this.lockMaterials(tx, ids);
    const materials = [];
    for (const line of lines) {
      const material = await tx.material.findUnique({ where: { id: line.materialId } });
      if (!material) this.fail(mode, "not_found", "not_found", "Material does not exist.");
      if (!material.isActive) this.fail(mode, "conflict", "material_inactive", "Material is inactive.");
      const lots = await tx.materialLot.findMany({ where: { materialId: material.id } });
      materials.push({
        materialId: material.id,
        name: material.name,
        wastePercentage: material.wastePercentage === null ? null : fixed(material.wastePercentage, 4),
        requestedGrams: line.weightG,
        lots: lots.map(toFifoLot),
      });
    }
    return materials;
  }

  private async lockMaterials(tx: Tx, materialIds: string[]): Promise<void> {
    await lockMaterialRows(tx, materialIds);
  }

  private async profilesFor(tx: Tx, scope: RecalcScope): Promise<ProfileRecord[]> {
    if ("all" in scope) return tx.costProfile.findMany({ include: profileInclude });
    if ("materialId" in scope) {
      return tx.costProfile.findMany({ where: { materials: { some: { materialId: scope.materialId } } }, include: profileInclude });
    }
    if ("printerId" in scope) return tx.costProfile.findMany({ where: { printerId: scope.printerId }, include: profileInclude });
    if ("variantId" in scope) return tx.costProfile.findMany({ where: { variantId: scope.variantId }, include: profileInclude });
    if ("productId" in scope) {
      return tx.costProfile.findMany({
        where: { OR: [{ productId: scope.productId }, { variant: { productId: scope.productId } }] },
        include: profileInclude,
      });
    }
    return tx.costProfile.findMany({
      where: {
        OR: [{ product: { categoryId: scope.categoryId } }, { variant: { product: { categoryId: scope.categoryId } } }],
      },
      include: profileInclude,
    });
  }

  private async currentSettings(tx: Tx): Promise<CostSettings | null> {
    return tx.costSettings.findFirst({ orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }] });
  }

  private async assertMarginTarget(tx: Tx, input: { scopeType: MarginScope; categoryId: string | null; productId: string | null; variantId: string | null }): Promise<void> {
    if (input.categoryId && !(await tx.category.findUnique({ where: { id: input.categoryId } }))) {
      throw apiError("not_found", "not_found", "Category does not exist.");
    }
    if (input.productId && !(await tx.product.findUnique({ where: { id: input.productId } }))) {
      throw apiError("not_found", "not_found", "Product does not exist.");
    }
    if (input.variantId && !(await tx.productVariant.findUnique({ where: { id: input.variantId } }))) {
      throw apiError("not_found", "not_found", "Variant does not exist.");
    }
  }

  private assertDepreciation(input: { acquisitionCost?: string | null; residualValue?: string | null; usefulLifeHours?: string | null }): void {
    try {
      depreciationPerHour({
        acquisitionCost: input.acquisitionCost ?? null,
        residualValue: input.residualValue ?? null,
        usefulLifeHours: input.usefulLifeHours ?? null,
      });
    } catch (error) {
      rethrowCosting(error);
    }
  }

  private samePrice(latest: CostCalculation, breakdown: ManufacturingCost): boolean {
    return (
      fixed(latest.materialCost, 2) === breakdown.materialCost &&
      fixed(latest.electricityCost, 2) === breakdown.electricityCost &&
      fixed(latest.maintenanceCost, 2) === breakdown.maintenanceCost &&
      fixed(latest.depreciationCost, 2) === breakdown.depreciationCost &&
      fixed(latest.laborCost, 2) === breakdown.laborCost &&
      fixed(latest.additionalCost, 2) === breakdown.additionalCost &&
      fixed(latest.totalCost, 2) === breakdown.totalCost &&
      fixed(latest.marginPercentage, 4) === breakdown.marginPercentage &&
      fixed(latest.suggestedPrice, 2) === breakdown.suggestedPrice
    );
  }

  private toSettings(settings: CostSettings): PricingSettings {
    const view = presentSettings(settings);
    return {
      id: view.id,
      electricityPriceKwh: view.electricityPriceKwh,
      laborRateHour: view.laborRateHour,
      globalWastePercentage: view.globalWastePercentage,
      defaultMargin: view.defaultMargin,
      roundingMode: view.roundingMode,
    };
  }

  private toPrinter(printer: Printer): PricingPrinter {
    return {
      id: printer.id,
      name: printer.name,
      powerKw: fixed(printer.powerKw, 4),
      maintenanceCostPerHour: printer.maintenanceCostPerHour === null ? null : fixed(printer.maintenanceCostPerHour, 4),
      acquisitionCost: printer.acquisitionCost === null ? null : fixed(printer.acquisitionCost, 2),
      residualValue: printer.residualValue === null ? null : fixed(printer.residualValue, 2),
      usefulLifeHours: printer.usefulLifeHours === null ? null : fixed(printer.usefulLifeHours, 2),
    };
  }

  private fail(mode: "interactive" | "recalculate", status: "not_found" | "conflict", code: string, message: string): never {
    if (mode === "recalculate") throw new SkipPrice(code);
    throw apiError(status, code, message);
  }
}

type SettingsInput = {
  electricityPriceKwh: string;
  laborRateHour: string;
  globalWastePercentage: string;
  defaultMargin: string;
  roundingMode: PricingSettings["roundingMode"];
};

type CalculationInput = {
  productId: string | null;
  variantId: string | null;
  printerId: string | null;
  printHours: string;
  laborHours: string;
  materials: CalculationMaterial[];
  additionalItems: CalculationAddition[];
  saveProfile: boolean;
};

type CalculationResult = {
  calculation: CalculationView;
  salePrice: string | null;
  suggestedPrice: string | null;
};

type Target = {
  productId: string | null;
  variantId: string | null;
  categoryId: string | null;
  salePrice: string | null;
};

const transactionOptions = { timeout: 20_000 };
