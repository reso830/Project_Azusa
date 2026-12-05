CREATE TABLE "team_category_defaults" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"team_id" text NOT NULL,
	"category_id" text NOT NULL,
	"override_pct" integer NOT NULL,
	CONSTRAINT "team_category_defaults_override_pct_valid" CHECK ("team_category_defaults"."override_pct" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "team_overhead_defaults" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"team_id" text NOT NULL,
	"category_id" text NOT NULL,
	"fixed_hours_value" double precision,
	"percent_value" double precision,
	CONSTRAINT "team_overhead_defaults_fixed_hours_valid" CHECK ("team_overhead_defaults"."fixed_hours_value" is null or ("team_overhead_defaults"."fixed_hours_value" between 0 and 744 and round("team_overhead_defaults"."fixed_hours_value" * 4) = "team_overhead_defaults"."fixed_hours_value" * 4)),
	CONSTRAINT "team_overhead_defaults_percent_valid" CHECK ("team_overhead_defaults"."percent_value" is null or "team_overhead_defaults"."percent_value" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "team_pi_capacity_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"team_id" text NOT NULL,
	"pi_id" text NOT NULL,
	"review_kind" text NOT NULL,
	"dismissed_at" timestamp with time zone,
	CONSTRAINT "team_pi_capacity_reviews_kind_valid" CHECK ("team_pi_capacity_reviews"."review_kind" = 'post_fte_general_work')
);
--> statement-breakpoint
ALTER TABLE "teams" DROP CONSTRAINT "teams_deduction_mode_valid";--> statement-breakpoint
DROP INDEX "planned_overtime_member_date_unique";--> statement-breakpoint
UPDATE "teams" SET "deduction_mode" = 'fixed_hours' WHERE "deduction_mode" = 'fixed_days';--> statement-breakpoint
ALTER TABLE "teams" ALTER COLUMN "deduction_mode" SET DEFAULT 'fixed_hours';--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "planning_style" text DEFAULT 'distributed' NOT NULL;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "daily_standup_minutes" integer DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "velocity_rolling_window" integer DEFAULT 4 NOT NULL;--> statement-breakpoint
ALTER TABLE "planned_overtime" ADD COLUMN "kind" text DEFAULT 'planned' NOT NULL;--> statement-breakpoint
ALTER TABLE "team_category_defaults" ADD CONSTRAINT "team_category_defaults_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_category_defaults" ADD CONSTRAINT "team_category_defaults_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_overhead_defaults" ADD CONSTRAINT "team_overhead_defaults_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_overhead_defaults" ADD CONSTRAINT "team_overhead_defaults_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_pi_capacity_reviews" ADD CONSTRAINT "team_pi_capacity_reviews_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_pi_capacity_reviews" ADD CONSTRAINT "team_pi_capacity_reviews_pi_id_pis_id_fk" FOREIGN KEY ("pi_id") REFERENCES "public"."pis"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "team_category_defaults_unique" ON "team_category_defaults" USING btree ("team_id","category_id");--> statement-breakpoint
CREATE INDEX "team_category_defaults_category_idx" ON "team_category_defaults" USING btree ("category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "team_overhead_defaults_unique" ON "team_overhead_defaults" USING btree ("team_id","category_id");--> statement-breakpoint
CREATE INDEX "team_overhead_defaults_category_idx" ON "team_overhead_defaults" USING btree ("category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "team_pi_capacity_reviews_unique" ON "team_pi_capacity_reviews" USING btree ("team_id","pi_id","review_kind");--> statement-breakpoint
CREATE UNIQUE INDEX "planned_overtime_member_date_kind_unique" ON "planned_overtime" USING btree ("member_id","date","kind");--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_planning_style_valid" CHECK ("teams"."planning_style" in ('owner', 'distributed'));--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_daily_standup_minutes_valid" CHECK ("teams"."daily_standup_minutes" between 0 and 120 and "teams"."daily_standup_minutes" % 15 = 0);--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_velocity_rolling_window_valid" CHECK ("teams"."velocity_rolling_window" between 1 and 12);--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_deduction_mode_valid" CHECK ("teams"."deduction_mode" in ('fixed_hours', 'percent'));--> statement-breakpoint
ALTER TABLE "planned_overtime" ADD CONSTRAINT "planned_overtime_kind_valid" CHECK ("planned_overtime"."kind" in ('planned', 'actual'));
--> statement-breakpoint
INSERT INTO team_category_allocations (id, team_id, pi_id, category_id, override_pct, created_by, updated_by)
SELECT gen_random_uuid()::text, t.id, p.id, c.id, COALESCE(tcd.override_pct, c.default_pct),
       'system:migration', 'system:migration'
FROM teams t
JOIN pis p ON p.train_id = t.train_id
JOIN categories c ON c.train_id = t.train_id
LEFT JOIN team_category_defaults tcd ON tcd.team_id = t.id AND tcd.category_id = c.id
WHERE c.kind = 'development' AND c.record_status = 'active' AND c.default_pct IS NOT NULL
ON CONFLICT (team_id, pi_id, category_id) DO NOTHING;
--> statement-breakpoint
UPDATE categories SET color = '#00B0F0'
WHERE lower(trim(name)) = 'training' AND upper(color) = '#5C7A1F';
