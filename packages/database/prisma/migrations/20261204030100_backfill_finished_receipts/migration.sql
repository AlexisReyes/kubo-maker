-- Lines already approved before finished inventory existed still need their single receipt.
INSERT INTO "finished_inventory_movements" (
    "id",
    "product_id",
    "variant_id",
    "order_item_id",
    "movement_type",
    "quantity",
    "quality_check_id",
    "user_id",
    "created_at"
)
SELECT
    gen_random_uuid(),
    item."product_id",
    item."variant_id",
    item."id",
    'IN_QUALITY',
    item."quantity",
    check_row."id",
    check_row."user_id",
    check_row."checked_at"
FROM "order_items" AS item
JOIN LATERAL (
    SELECT quality."id", quality."user_id", quality."checked_at"
    FROM "production_jobs" AS job
    JOIN "quality_checks" AS quality ON quality."production_job_id" = job."id"
    WHERE job."order_item_id" = item."id"
      AND quality."result" = 'APPROVED'
    ORDER BY quality."checked_at" ASC, quality."id" ASC
    LIMIT 1
) AS check_row ON true
WHERE NOT EXISTS (
    SELECT 1
    FROM "finished_inventory_movements" AS movement
    WHERE movement."order_item_id" = item."id"
      AND movement."movement_type" = 'IN_QUALITY'
);
