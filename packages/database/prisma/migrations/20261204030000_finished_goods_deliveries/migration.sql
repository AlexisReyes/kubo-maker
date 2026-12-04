-- CreateTable
CREATE TABLE "deliveries" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "delivery_type" VARCHAR(30) NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "responsible_user_id" UUID NOT NULL,
    "delivered_at" TIMESTAMPTZ(6) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_items" (
    "id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "quantity" DECIMAL(14,4) NOT NULL,

    CONSTRAINT "delivery_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finished_inventory_movements" (
    "id" UUID NOT NULL,
    "product_id" UUID,
    "variant_id" UUID,
    "order_item_id" UUID,
    "movement_type" VARCHAR(30) NOT NULL,
    "quantity" DECIMAL(14,4) NOT NULL,
    "delivery_item_id" UUID,
    "quality_check_id" UUID,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finished_inventory_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "deliveries_order_id_idx" ON "deliveries"("order_id");

-- CreateIndex
CREATE INDEX "deliveries_created_at_idx" ON "deliveries"("created_at");

-- CreateIndex
CREATE INDEX "delivery_items_delivery_id_idx" ON "delivery_items"("delivery_id");

-- CreateIndex
CREATE INDEX "delivery_items_order_item_id_idx" ON "delivery_items"("order_item_id");

-- CreateIndex
CREATE INDEX "finished_inventory_movements_product_id_variant_id_idx" ON "finished_inventory_movements"("product_id", "variant_id");

-- CreateIndex
CREATE INDEX "finished_inventory_movements_order_item_id_idx" ON "finished_inventory_movements"("order_item_id");

-- CreateIndex
CREATE INDEX "finished_inventory_movements_created_at_idx" ON "finished_inventory_movements"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "finished_inventory_one_receipt_per_line" ON "finished_inventory_movements"("order_item_id") WHERE "movement_type" = 'IN_QUALITY';

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_responsible_user_id_fkey" FOREIGN KEY ("responsible_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_items" ADD CONSTRAINT "delivery_items_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_items" ADD CONSTRAINT "delivery_items_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_movements_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_movements_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_movements_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_movements_delivery_item_id_fkey" FOREIGN KEY ("delivery_item_id") REFERENCES "delivery_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_movements_quality_check_id_fkey" FOREIGN KEY ("quality_check_id") REFERENCES "quality_checks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_movements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_type_known" CHECK ("delivery_type" IN ('LOCAL', 'OWN_COURIER'));

ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_status_known" CHECK ("status" IN ('DELIVERED'));

ALTER TABLE "delivery_items" ADD CONSTRAINT "delivery_items_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_type_known" CHECK ("movement_type" IN ('IN_QUALITY', 'OUT_DELIVERY'));

ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_receipt_is_reserved" CHECK ("movement_type" <> 'IN_QUALITY' OR "order_item_id" IS NOT NULL);

ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_free_requires_product" CHECK ("order_item_id" IS NOT NULL OR "product_id" IS NOT NULL);
