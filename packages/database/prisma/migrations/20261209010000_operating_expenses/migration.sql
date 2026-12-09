CREATE TABLE "operating_expenses" (
    "id" UUID NOT NULL,
    "category" VARCHAR(30) NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "spent_at" TIMESTAMPTZ(6) NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operating_expenses_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "operating_expenses_spent_at_idx" ON "operating_expenses"("spent_at");
CREATE INDEX "operating_expenses_user_id_idx" ON "operating_expenses"("user_id");

ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_category_known" CHECK ("category" IN ('PACKAGING', 'LABELS', 'PAINT', 'GLUE', 'TOOLS', 'MEMBERSHIP', 'OTHER'));
ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_description_present" CHECK (char_length(btrim("description")) >= 1);
