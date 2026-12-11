ALTER TABLE "printers"
ADD COLUMN "count_acquisition_as_expense" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "purchased_at" TIMESTAMPTZ(6);

CREATE INDEX "printers_purchased_at_idx" ON "printers"("purchased_at");

ALTER TABLE "printers" ADD CONSTRAINT "printers_acquisition_expense_fields"
CHECK (
  (
    "count_acquisition_as_expense" = false
    AND "purchased_at" IS NULL
  )
  OR (
    "count_acquisition_as_expense" = true
    AND "purchased_at" IS NOT NULL
    AND "acquisition_cost" IS NOT NULL
  )
);
