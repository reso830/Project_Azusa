CREATE TABLE "feature_comments" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"feature_id" text NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "feature_comments_body_valid" CHECK (length(trim("feature_comments"."body")) > 0 and length("feature_comments"."body") <= 4000)
);
--> statement-breakpoint
CREATE TABLE "feature_history_events" (
	"id" text PRIMARY KEY NOT NULL,
	"feature_id" text NOT NULL,
	"event_type" text NOT NULL,
	"summary" text NOT NULL,
	"payload_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recorded_by" text DEFAULT 'local:sm' NOT NULL,
	CONSTRAINT "feature_history_events_type_valid" CHECK ("feature_history_events"."event_type" in ('created','target_date_changed','project_changed','pi_changed','team_changed','details_updated')),
	CONSTRAINT "feature_history_events_summary_valid" CHECK (length(trim("feature_history_events"."summary")) > 0)
);
--> statement-breakpoint
CREATE TABLE "board_instances" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"view_type" text NOT NULL,
	"train_id" text NOT NULL,
	"team_id" text,
	"pi_id" text NOT NULL,
	CONSTRAINT "board_instances_view_valid" CHECK ("board_instances"."view_type" in ('team_pi_stories','team_pi_features')),
	CONSTRAINT "board_instances_team_required" CHECK ("board_instances"."view_type" not in ('team_pi_stories','team_pi_features') or "board_instances"."team_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "board_lane_layouts" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"board_instance_id" text NOT NULL,
	"lane_key" text NOT NULL,
	"height_px" integer NOT NULL,
	CONSTRAINT "board_lane_layouts_lane_nonempty" CHECK (length(trim("board_lane_layouts"."lane_key")) > 0),
	CONSTRAINT "board_lane_layouts_height_valid" CHECK ("board_lane_layouts"."height_px" between 120 and 10000)
);
--> statement-breakpoint
CREATE TABLE "board_placements" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"board_instance_id" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" text NOT NULL,
	"visual_lane_key" text NOT NULL,
	"x_px" integer NOT NULL,
	"y_px" integer NOT NULL,
	CONSTRAINT "board_placements_subject_valid" CHECK ("board_placements"."subject_type" in ('work_item','buffer','feature')),
	CONSTRAINT "board_placements_lane_nonempty" CHECK (length(trim("board_placements"."visual_lane_key")) > 0),
	CONSTRAINT "board_placements_x_valid" CHECK ("board_placements"."x_px" between -232 and 1000),
	CONSTRAINT "board_placements_y_valid" CHECK ("board_placements"."y_px" >= 0)
);
--> statement-breakpoint
CREATE TABLE "buffers" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"train_id" text NOT NULL,
	"team_id" text NOT NULL,
	"iteration_id" text NOT NULL,
	"category_id" text NOT NULL,
	"holder_member_id" text NOT NULL,
	"size_sp" integer NOT NULL,
	"title" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'reserved' NOT NULL,
	"mutation_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "buffers_size_valid" CHECK ("buffers"."size_sp" between 1 and 1000),
	CONSTRAINT "buffers_title_valid" CHECK (length(trim("buffers"."title")) > 0 and length("buffers"."title") <= 160),
	CONSTRAINT "buffers_note_valid" CHECK ("buffers"."note" is null or length("buffers"."note") <= 2000),
	CONSTRAINT "buffers_status_valid" CHECK ("buffers"."status" in ('reserved','released')),
	CONSTRAINT "buffers_version_valid" CHECK ("buffers"."mutation_version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "feature_comments" ADD CONSTRAINT "feature_comments_feature_id_features_id_fk" FOREIGN KEY ("feature_id") REFERENCES "public"."features"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feature_history_events" ADD CONSTRAINT "feature_history_events_feature_id_features_id_fk" FOREIGN KEY ("feature_id") REFERENCES "public"."features"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_instances" ADD CONSTRAINT "board_instances_train_id_trains_id_fk" FOREIGN KEY ("train_id") REFERENCES "public"."trains"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_instances" ADD CONSTRAINT "board_instances_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_instances" ADD CONSTRAINT "board_instances_pi_id_pis_id_fk" FOREIGN KEY ("pi_id") REFERENCES "public"."pis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_lane_layouts" ADD CONSTRAINT "board_lane_layouts_board_instance_id_board_instances_id_fk" FOREIGN KEY ("board_instance_id") REFERENCES "public"."board_instances"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_placements" ADD CONSTRAINT "board_placements_board_instance_id_board_instances_id_fk" FOREIGN KEY ("board_instance_id") REFERENCES "public"."board_instances"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buffers" ADD CONSTRAINT "buffers_train_id_trains_id_fk" FOREIGN KEY ("train_id") REFERENCES "public"."trains"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buffers" ADD CONSTRAINT "buffers_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buffers" ADD CONSTRAINT "buffers_iteration_id_iterations_id_fk" FOREIGN KEY ("iteration_id") REFERENCES "public"."iterations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buffers" ADD CONSTRAINT "buffers_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buffers" ADD CONSTRAINT "buffers_holder_member_id_members_id_fk" FOREIGN KEY ("holder_member_id") REFERENCES "public"."members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feature_comments_feature_created_idx" ON "feature_comments" USING btree ("feature_id","created_at","id");--> statement-breakpoint
CREATE INDEX "feature_history_events_feature_recorded_idx" ON "feature_history_events" USING btree ("feature_id","recorded_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "board_instances_team_view_pi_unique" ON "board_instances" USING btree ("view_type","team_id","pi_id") WHERE "board_instances"."team_id" is not null;--> statement-breakpoint
CREATE INDEX "board_instances_train_pi_idx" ON "board_instances" USING btree ("train_id","pi_id");--> statement-breakpoint
CREATE UNIQUE INDEX "board_lane_layouts_instance_lane_unique" ON "board_lane_layouts" USING btree ("board_instance_id","lane_key");--> statement-breakpoint
CREATE UNIQUE INDEX "board_placements_instance_subject_unique" ON "board_placements" USING btree ("board_instance_id","subject_type","subject_id");--> statement-breakpoint
CREATE INDEX "board_placements_subject_lookup_idx" ON "board_placements" USING btree ("subject_type","subject_id");--> statement-breakpoint
CREATE INDEX "board_placements_lane_idx" ON "board_placements" USING btree ("visual_lane_key");--> statement-breakpoint
CREATE INDEX "buffers_team_iteration_idx" ON "buffers" USING btree ("team_id","iteration_id");--> statement-breakpoint
CREATE INDEX "buffers_train_idx" ON "buffers" USING btree ("train_id");