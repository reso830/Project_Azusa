ALTER TABLE "work_items" ADD COLUMN "backlog_rank" integer;--> statement-breakpoint
WITH ranked AS (
  SELECT id, row_number() OVER (
    PARTITION BY team_id
    ORDER BY created_at, CAST(substring(work_item_key FROM 4) AS integer), id
  ) * 1024 AS initial_rank
  FROM work_items
)
UPDATE work_items AS item
SET backlog_rank = ranked.initial_rank
FROM ranked
WHERE item.id = ranked.id;--> statement-breakpoint
ALTER TABLE "work_items" ALTER COLUMN "backlog_rank" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "work_items_team_backlog_rank_unique" ON "work_items" USING btree ("team_id","backlog_rank");--> statement-breakpoint
CREATE INDEX "work_items_team_active_rank_idx" ON "work_items" USING btree ("team_id","is_removed","backlog_rank");
