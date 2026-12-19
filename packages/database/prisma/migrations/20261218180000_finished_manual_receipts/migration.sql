-- AlterTable
ALTER TABLE "finished_inventory_movements" ADD COLUMN "notes" TEXT;

-- Recreate finished inventory movement type checks for manual receipts.
ALTER TABLE "finished_inventory_movements" DROP CONSTRAINT "finished_inventory_type_known";

ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_type_known" CHECK ("movement_type" IN ('IN_QUALITY', 'IN_MANUAL', 'OUT_DELIVERY'));

ALTER TABLE "finished_inventory_movements" ADD CONSTRAINT "finished_inventory_manual_is_free" CHECK ("movement_type" <> 'IN_MANUAL' OR ("product_id" IS NOT NULL AND "order_item_id" IS NULL));
