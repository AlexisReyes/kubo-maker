-- AlterTable
ALTER TABLE "products" ADD COLUMN     "suggested_price" DECIMAL(14,2);

-- AlterTable
ALTER TABLE "product_variants" ADD COLUMN     "suggested_price" DECIMAL(14,2);

-- CreateTable
CREATE TABLE "materials" (
    "id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "material_type" VARCHAR(50) NOT NULL,
    "brand" VARCHAR(100),
    "color" VARCHAR(100),
    "waste_percentage" DECIMAL(7,4),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_lots" (
    "id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "lot_code" VARCHAR(100),
    "initial_weight_g" DECIMAL(14,4) NOT NULL,
    "remaining_weight_g" DECIMAL(14,4) NOT NULL,
    "purchase_cost" DECIMAL(14,2) NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "material_lots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_movements" (
    "id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "material_lot_id" UUID NOT NULL,
    "movement_type" VARCHAR(30) NOT NULL,
    "quantity_g" DECIMAL(14,4) NOT NULL,
    "reference_type" VARCHAR(50),
    "reference_id" UUID,
    "user_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "printers" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "model" VARCHAR(100),
    "power_kw" DECIMAL(10,4) NOT NULL,
    "acquisition_cost" DECIMAL(14,2),
    "residual_value" DECIMAL(14,2),
    "useful_life_hours" DECIMAL(14,2),
    "maintenance_cost_per_hour" DECIMAL(14,4),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "printers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_settings" (
    "id" UUID NOT NULL,
    "electricity_price_kwh" DECIMAL(14,4) NOT NULL,
    "labor_rate_hour" DECIMAL(14,4) NOT NULL,
    "global_waste_percentage" DECIMAL(7,4) NOT NULL,
    "default_margin" DECIMAL(7,4) NOT NULL,
    "rounding_mode" VARCHAR(20) NOT NULL,
    "effective_from" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cost_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "margin_overrides" (
    "id" UUID NOT NULL,
    "scope_type" VARCHAR(20) NOT NULL,
    "category_id" UUID,
    "product_id" UUID,
    "variant_id" UUID,
    "margin_percentage" DECIMAL(7,4) NOT NULL,
    "effective_from" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "margin_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_profiles" (
    "id" UUID NOT NULL,
    "product_id" UUID,
    "variant_id" UUID,
    "printer_id" UUID,
    "print_hours" DECIMAL(14,4) NOT NULL,
    "labor_hours" DECIMAL(14,4) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "cost_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_profile_materials" (
    "id" UUID NOT NULL,
    "cost_profile_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "weight_g" DECIMAL(14,4) NOT NULL,

    CONSTRAINT "cost_profile_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_profile_additional_items" (
    "id" UUID NOT NULL,
    "cost_profile_id" UUID NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "cost_profile_additional_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_calculations" (
    "id" UUID NOT NULL,
    "product_id" UUID,
    "variant_id" UUID,
    "quote_item_id" UUID,
    "printer_id" UUID,
    "settings_snapshot" JSONB NOT NULL,
    "material_cost" DECIMAL(14,2) NOT NULL,
    "electricity_cost" DECIMAL(14,2) NOT NULL,
    "maintenance_cost" DECIMAL(14,2) NOT NULL,
    "depreciation_cost" DECIMAL(14,2) NOT NULL,
    "labor_cost" DECIMAL(14,2) NOT NULL,
    "additional_cost" DECIMAL(14,2) NOT NULL,
    "total_cost" DECIMAL(14,2) NOT NULL,
    "margin_percentage" DECIMAL(7,4) NOT NULL,
    "suggested_price" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cost_calculations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_additional_items" (
    "id" UUID NOT NULL,
    "cost_calculation_id" UUID NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "cost_additional_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "materials_name_idx" ON "materials"("name");

-- CreateIndex
CREATE INDEX "material_lots_material_id_idx" ON "material_lots"("material_id");

-- CreateIndex
CREATE INDEX "material_lots_received_at_idx" ON "material_lots"("received_at");

-- CreateIndex
CREATE INDEX "inventory_movements_material_id_idx" ON "inventory_movements"("material_id");

-- CreateIndex
CREATE INDEX "inventory_movements_material_lot_id_idx" ON "inventory_movements"("material_lot_id");

-- CreateIndex
CREATE INDEX "cost_settings_effective_from_idx" ON "cost_settings"("effective_from");

-- CreateIndex
CREATE INDEX "margin_overrides_category_id_effective_from_idx" ON "margin_overrides"("category_id", "effective_from");

-- CreateIndex
CREATE INDEX "margin_overrides_product_id_effective_from_idx" ON "margin_overrides"("product_id", "effective_from");

-- CreateIndex
CREATE INDEX "margin_overrides_variant_id_effective_from_idx" ON "margin_overrides"("variant_id", "effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "cost_profiles_product_id_key" ON "cost_profiles"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "cost_profiles_variant_id_key" ON "cost_profiles"("variant_id");

-- CreateIndex
CREATE INDEX "cost_profiles_printer_id_idx" ON "cost_profiles"("printer_id");

-- CreateIndex
CREATE UNIQUE INDEX "cost_profile_materials_cost_profile_id_material_id_key" ON "cost_profile_materials"("cost_profile_id", "material_id");

-- CreateIndex
CREATE INDEX "cost_calculations_created_at_idx" ON "cost_calculations"("created_at");

-- CreateIndex
CREATE INDEX "cost_calculations_product_id_idx" ON "cost_calculations"("product_id");

-- CreateIndex
CREATE INDEX "cost_calculations_variant_id_idx" ON "cost_calculations"("variant_id");

-- AddForeignKey
ALTER TABLE "material_lots" ADD CONSTRAINT "material_lots_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_material_lot_id_fkey" FOREIGN KEY ("material_lot_id") REFERENCES "material_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "margin_overrides" ADD CONSTRAINT "margin_overrides_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "margin_overrides" ADD CONSTRAINT "margin_overrides_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "margin_overrides" ADD CONSTRAINT "margin_overrides_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_profiles" ADD CONSTRAINT "cost_profiles_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_profiles" ADD CONSTRAINT "cost_profiles_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_profiles" ADD CONSTRAINT "cost_profiles_printer_id_fkey" FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_profile_materials" ADD CONSTRAINT "cost_profile_materials_cost_profile_id_fkey" FOREIGN KEY ("cost_profile_id") REFERENCES "cost_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_profile_materials" ADD CONSTRAINT "cost_profile_materials_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_profile_additional_items" ADD CONSTRAINT "cost_profile_additional_items_cost_profile_id_fkey" FOREIGN KEY ("cost_profile_id") REFERENCES "cost_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_calculations" ADD CONSTRAINT "cost_calculations_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_calculations" ADD CONSTRAINT "cost_calculations_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_calculations" ADD CONSTRAINT "cost_calculations_printer_id_fkey" FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_additional_items" ADD CONSTRAINT "cost_additional_items_cost_calculation_id_fkey" FOREIGN KEY ("cost_calculation_id") REFERENCES "cost_calculations"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Integrity rules that Prisma does not model. Do not drop them in a later diff.

ALTER TABLE "material_lots" ADD CONSTRAINT "material_lots_weight_check" CHECK (
  "initial_weight_g" > 0
  AND "remaining_weight_g" >= 0
  AND "remaining_weight_g" <= "initial_weight_g"
  AND "purchase_cost" >= 0
);

ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_quantity_check" CHECK ("quantity_g" > 0);
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_type_check" CHECK (
  "movement_type" IN ('PURCHASE', 'CONSUMPTION', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT')
);

ALTER TABLE "printers" ADD CONSTRAINT "printers_power_check" CHECK ("power_kw" > 0);
ALTER TABLE "printers" ADD CONSTRAINT "printers_depreciation_check" CHECK (
  ("acquisition_cost" IS NULL OR "acquisition_cost" >= 0)
  AND ("residual_value" IS NULL OR "residual_value" >= 0)
  AND ("useful_life_hours" IS NULL OR "useful_life_hours" > 0)
  AND ("maintenance_cost_per_hour" IS NULL OR "maintenance_cost_per_hour" >= 0)
);

ALTER TABLE "cost_settings" ADD CONSTRAINT "cost_settings_values_check" CHECK (
  "electricity_price_kwh" >= 0
  AND "labor_rate_hour" >= 0
  AND "global_waste_percentage" >= 0
  AND "global_waste_percentage" <= 999.9999
  AND "default_margin" >= 0
  AND "default_margin" < 100
  AND "rounding_mode" IN ('INTEGER', 'MULTIPLE_OF_5', 'MULTIPLE_OF_10')
);

ALTER TABLE "margin_overrides" ADD CONSTRAINT "margin_overrides_margin_check" CHECK (
  "margin_percentage" >= 0 AND "margin_percentage" < 100
);
ALTER TABLE "margin_overrides" ADD CONSTRAINT "margin_overrides_scope_check" CHECK (
  ("scope_type" = 'CATEGORY' AND "category_id" IS NOT NULL AND "product_id" IS NULL AND "variant_id" IS NULL)
  OR ("scope_type" = 'PRODUCT' AND "product_id" IS NOT NULL AND "category_id" IS NULL AND "variant_id" IS NULL)
  OR ("scope_type" = 'VARIANT' AND "variant_id" IS NOT NULL AND "category_id" IS NULL AND "product_id" IS NULL)
);

ALTER TABLE "cost_profiles" ADD CONSTRAINT "cost_profiles_target_check" CHECK (
  ("product_id" IS NOT NULL AND "variant_id" IS NULL)
  OR ("product_id" IS NULL AND "variant_id" IS NOT NULL)
);
ALTER TABLE "cost_profiles" ADD CONSTRAINT "cost_profiles_hours_check" CHECK (
  "print_hours" >= 0 AND "labor_hours" >= 0
);
ALTER TABLE "cost_profile_materials" ADD CONSTRAINT "cost_profile_materials_weight_check" CHECK ("weight_g" > 0);
ALTER TABLE "cost_profile_additional_items" ADD CONSTRAINT "cost_profile_additional_items_amount_check" CHECK ("amount" >= 0);

ALTER TABLE "cost_calculations" ADD CONSTRAINT "cost_calculations_margin_check" CHECK (
  "margin_percentage" >= 0 AND "margin_percentage" < 100
);
ALTER TABLE "cost_additional_items" ADD CONSTRAINT "cost_additional_items_amount_check" CHECK ("amount" >= 0);
ALTER TABLE "materials" ADD CONSTRAINT "materials_waste_check" CHECK (
  "waste_percentage" IS NULL OR ("waste_percentage" >= 0 AND "waste_percentage" <= 999.9999)
);

CREATE FUNCTION "kubo_reject_mutation"() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'historical % rows are immutable', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER "inventory_movements_immutable"
BEFORE UPDATE OR DELETE ON "inventory_movements"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

CREATE TRIGGER "cost_settings_immutable"
BEFORE UPDATE OR DELETE ON "cost_settings"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

CREATE TRIGGER "margin_overrides_immutable"
BEFORE UPDATE OR DELETE ON "margin_overrides"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

CREATE TRIGGER "cost_calculations_immutable"
BEFORE UPDATE OR DELETE ON "cost_calculations"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

CREATE TRIGGER "cost_additional_items_immutable"
BEFORE UPDATE OR DELETE ON "cost_additional_items"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

CREATE TRIGGER "material_lots_no_delete"
BEFORE DELETE ON "material_lots"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

CREATE FUNCTION "kubo_protect_lot_identity"() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."material_id" IS DISTINCT FROM OLD."material_id"
     OR NEW."lot_code" IS DISTINCT FROM OLD."lot_code"
     OR NEW."initial_weight_g" IS DISTINCT FROM OLD."initial_weight_g"
     OR NEW."purchase_cost" IS DISTINCT FROM OLD."purchase_cost"
     OR NEW."received_at" IS DISTINCT FROM OLD."received_at"
     OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
     OR NEW."id" IS DISTINCT FROM OLD."id"
  THEN
    RAISE EXCEPTION 'material lot identity is immutable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "material_lots_identity"
BEFORE UPDATE ON "material_lots"
FOR EACH ROW EXECUTE FUNCTION "kubo_protect_lot_identity"();
