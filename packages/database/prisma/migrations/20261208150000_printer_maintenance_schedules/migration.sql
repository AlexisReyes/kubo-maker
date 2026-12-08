CREATE TABLE "printer_maintenance_schedules" (
    "id" UUID NOT NULL,
    "printer_id" UUID NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "last_completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "printer_maintenance_schedules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "printer_maintenance_schedules_printer_id_kind_key" ON "printer_maintenance_schedules"("printer_id", "kind");
CREATE INDEX "printer_maintenance_schedules_printer_id_idx" ON "printer_maintenance_schedules"("printer_id");

ALTER TABLE "printer_maintenance_schedules" ADD CONSTRAINT "printer_maintenance_schedules_printer_id_fkey" FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
