-- AlterTable
ALTER TABLE "products" ADD COLUMN "distributor_price" DECIMAL(14,2);
ALTER TABLE "product_variants" ADD COLUMN "distributor_price" DECIMAL(14,2);

-- Only own (STANDARD) products carry a distributor price; default to the suggested price.
UPDATE "products"
SET "distributor_price" = COALESCE("suggested_price", "sale_price")
WHERE "product_type" = 'STANDARD';
