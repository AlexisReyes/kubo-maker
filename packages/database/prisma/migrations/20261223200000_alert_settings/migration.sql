-- Configurable dashboard alerts. NULL keeps the built-in default.
ALTER TABLE "categories" ADD COLUMN "low_stock_minimum" INTEGER;
ALTER TABLE "categories" ADD CONSTRAINT "categories_low_stock_minimum_not_negative" CHECK ("low_stock_minimum" >= 0);

CREATE TABLE "alert_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "finished_minimum" INTEGER,
    "material_minimum_grams" INTEGER,
    "maintenance_soon_days" INTEGER,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "alert_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "alert_settings_single_row" CHECK ("id" = 1),
    CONSTRAINT "alert_settings_values_not_negative" CHECK ("finished_minimum" >= 0 AND "material_minimum_grams" >= 0 AND "maintenance_soon_days" >= 0)
);
