-- CreateTable
CREATE TABLE "document_sequences" (
    "key" VARCHAR(50) NOT NULL,
    "next_value" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "document_sequences_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "quotes" (
    "id" UUID NOT NULL,
    "folio" VARCHAR(50) NOT NULL,
    "customer_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "discount_type" VARCHAR(20),
    "discount_value" DECIMAL(14,4),
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_reason" TEXT,
    "total" DECIMAL(14,2) NOT NULL,
    "valid_until" DATE,
    "notes" TEXT,
    "pdf_storage_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_items" (
    "id" UUID NOT NULL,
    "quote_id" UUID NOT NULL,
    "product_id" UUID,
    "variant_id" UUID,
    "description" TEXT NOT NULL,
    "sku_snapshot" VARCHAR(100),
    "quantity" DECIMAL(14,4) NOT NULL,
    "unit_price" DECIMAL(14,2) NOT NULL,
    "discount_type" VARCHAR(20),
    "discount_value" DECIMAL(14,4),
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_reason" TEXT,
    "line_total" DECIMAL(14,2) NOT NULL,
    "is_custom" BOOLEAN NOT NULL DEFAULT false,
    "cost_input" JSONB,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quote_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "folio" VARCHAR(50) NOT NULL,
    "customer_id" UUID NOT NULL,
    "quote_id" UUID,
    "status" VARCHAR(30) NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "discount_type" VARCHAR(20),
    "discount_value" DECIMAL(14,4),
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_reason" TEXT,
    "total" DECIMAL(14,2) NOT NULL,
    "delivery_name" VARCHAR(200) NOT NULL,
    "delivery_phone" VARCHAR(30),
    "delivery_address" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID,
    "variant_id" UUID,
    "description_snapshot" TEXT NOT NULL,
    "sku_snapshot" VARCHAR(100),
    "quantity" DECIMAL(14,4) NOT NULL,
    "unit_price" DECIMAL(14,2) NOT NULL,
    "discount_type" VARCHAR(20),
    "discount_value" DECIMAL(14,4),
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_reason" TEXT,
    "line_total" DECIMAL(14,2) NOT NULL,
    "is_custom" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "payment_method" VARCHAR(30) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "paid_at" TIMESTAMPTZ(6) NOT NULL,
    "reference" VARCHAR(150),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quotes_folio_key" ON "quotes"("folio");
CREATE INDEX "quotes_customer_id_idx" ON "quotes"("customer_id");
CREATE INDEX "quotes_status_idx" ON "quotes"("status");
CREATE INDEX "quote_items_quote_id_idx" ON "quote_items"("quote_id");
CREATE UNIQUE INDEX "orders_folio_key" ON "orders"("folio");
CREATE UNIQUE INDEX "orders_quote_id_key" ON "orders"("quote_id");
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");
CREATE INDEX "orders_status_idx" ON "orders"("status");
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");
CREATE INDEX "payments_order_id_idx" ON "payments"("order_id");
CREATE INDEX "cost_calculations_quote_item_id_idx" ON "cost_calculations"("quote_item_id");

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cost_calculations" ADD CONSTRAINT "cost_calculations_quote_item_id_fkey" FOREIGN KEY ("quote_item_id") REFERENCES "quote_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Checks
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_next_value_check" CHECK ("next_value" >= 1);
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_amounts_check" CHECK (
  "subtotal" >= 0 AND "discount_amount" >= 0 AND "total" >= 0 AND "total" <= "subtotal"
);
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_amounts_check" CHECK (
  "quantity" > 0 AND "unit_price" >= 0 AND "discount_amount" >= 0 AND "line_total" >= 0
);
ALTER TABLE "orders" ADD CONSTRAINT "orders_amounts_check" CHECK (
  "subtotal" >= 0 AND "discount_amount" >= 0 AND "total" >= 0 AND "total" <= "subtotal"
);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_amounts_check" CHECK (
  "quantity" > 0 AND "unit_price" >= 0 AND "discount_amount" >= 0 AND "line_total" >= 0
);
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check" CHECK ("amount" > 0);

-- Immutable payments
CREATE TRIGGER "payments_immutable"
BEFORE UPDATE OR DELETE ON "payments"
FOR EACH ROW EXECUTE FUNCTION "kubo_reject_mutation"();

-- Seed sequences
INSERT INTO "document_sequences" ("key", "next_value", "updated_at") VALUES
  ('quotes', 1, CURRENT_TIMESTAMP),
  ('orders', 1, CURRENT_TIMESTAMP);
