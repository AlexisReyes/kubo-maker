-- CreateTable
CREATE TABLE "production_orders" (
    "id" UUID NOT NULL,
    "folio" VARCHAR(50) NOT NULL,
    "order_id" UUID NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(6),
    "closed_by" UUID,

    CONSTRAINT "production_orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "production_jobs" (
    "id" UUID NOT NULL,
    "production_order_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "printer_id" UUID,
    "replaces_job_id" UUID,
    "status" VARCHAR(30) NOT NULL,
    "estimated_hours" DECIMAL(10,2),
    "actual_hours" DECIMAL(10,2),
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_jobs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "production_job_events" (
    "id" UUID NOT NULL,
    "production_job_id" UUID NOT NULL,
    "previous_status" VARCHAR(30),
    "new_status" VARCHAR(30) NOT NULL,
    "user_id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "notes" TEXT,

    CONSTRAINT "production_job_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "material_consumptions" (
    "id" UUID NOT NULL,
    "production_job_id" UUID NOT NULL,
    "material_lot_id" UUID NOT NULL,
    "quantity_g" DECIMAL(14,4) NOT NULL,
    "unit_cost_snapshot" DECIMAL(14,4) NOT NULL,
    "total_cost_snapshot" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "material_consumptions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quality_checks" (
    "id" UUID NOT NULL,
    "production_job_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "result" VARCHAR(20) NOT NULL,
    "observations" TEXT,
    "checked_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "quality_checks_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE UNIQUE INDEX "production_orders_folio_key" ON "production_orders"("folio");
CREATE UNIQUE INDEX "production_orders_order_id_key" ON "production_orders"("order_id");
CREATE INDEX "production_orders_order_id_idx" ON "production_orders"("order_id");
CREATE INDEX "production_orders_status_idx" ON "production_orders"("status");
CREATE UNIQUE INDEX "production_jobs_replaces_job_id_key" ON "production_jobs"("replaces_job_id");
CREATE INDEX "production_jobs_production_order_id_idx" ON "production_jobs"("production_order_id");
CREATE INDEX "production_jobs_order_item_id_idx" ON "production_jobs"("order_item_id");
CREATE INDEX "production_jobs_status_idx" ON "production_jobs"("status");
CREATE INDEX "production_job_events_production_job_id_idx" ON "production_job_events"("production_job_id");
CREATE INDEX "material_consumptions_production_job_id_idx" ON "material_consumptions"("production_job_id");
CREATE INDEX "material_consumptions_material_lot_id_idx" ON "material_consumptions"("material_lot_id");
CREATE UNIQUE INDEX "quality_checks_production_job_id_key" ON "quality_checks"("production_job_id");

-- ForeignKeys
ALTER TABLE "production_orders" ADD CONSTRAINT "production_orders_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "production_orders" ADD CONSTRAINT "production_orders_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "production_jobs" ADD CONSTRAINT "production_jobs_production_order_id_fkey" FOREIGN KEY ("production_order_id") REFERENCES "production_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "production_jobs" ADD CONSTRAINT "production_jobs_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "production_jobs" ADD CONSTRAINT "production_jobs_printer_id_fkey" FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "production_jobs" ADD CONSTRAINT "production_jobs_replaces_job_id_fkey" FOREIGN KEY ("replaces_job_id") REFERENCES "production_jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "production_job_events" ADD CONSTRAINT "production_job_events_production_job_id_fkey" FOREIGN KEY ("production_job_id") REFERENCES "production_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "production_job_events" ADD CONSTRAINT "production_job_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "material_consumptions" ADD CONSTRAINT "material_consumptions_production_job_id_fkey" FOREIGN KEY ("production_job_id") REFERENCES "production_jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "material_consumptions" ADD CONSTRAINT "material_consumptions_material_lot_id_fkey" FOREIGN KEY ("material_lot_id") REFERENCES "material_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_production_job_id_fkey" FOREIGN KEY ("production_job_id") REFERENCES "production_jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Checks
ALTER TABLE "production_jobs" ADD CONSTRAINT "production_jobs_hours_check" CHECK (
  ("estimated_hours" IS NULL OR "estimated_hours" > 0) AND ("actual_hours" IS NULL OR "actual_hours" >= 0)
);
ALTER TABLE "material_consumptions" ADD CONSTRAINT "material_consumptions_quantity_check" CHECK (
  "quantity_g" > 0 AND "unit_cost_snapshot" >= 0 AND "total_cost_snapshot" >= 0
);
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_result_check" CHECK ("result" IN ('APPROVED', 'REJECTED'));

-- Immutable history
CREATE TRIGGER "production_job_events_immutable"
BEFORE UPDATE OR DELETE ON "production_job_events"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

CREATE TRIGGER "material_consumptions_immutable"
BEFORE UPDATE OR DELETE ON "material_consumptions"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

CREATE TRIGGER "quality_checks_immutable"
BEFORE UPDATE OR DELETE ON "quality_checks"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

-- Seed sequence
INSERT INTO "document_sequences" ("key", "next_value", "updated_at") VALUES
  ('production_orders', 1, CURRENT_TIMESTAMP);
