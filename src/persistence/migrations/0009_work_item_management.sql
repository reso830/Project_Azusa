CREATE TABLE "workflow_state_order" (
	"id" text PRIMARY KEY NOT NULL,
	"workflow_id" text NOT NULL,
	"state_id" text NOT NULL,
	"sort_order" integer NOT NULL,
	CONSTRAINT "workflow_state_order_sort_nonnegative" CHECK ("workflow_state_order"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "workflow_states" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"state_type" text NOT NULL,
	"color" text NOT NULL,
	"is_system_seed" boolean DEFAULT false NOT NULL,
	CONSTRAINT "workflow_states_slug_unique" UNIQUE("slug"),
	CONSTRAINT "workflow_states_slug_valid" CHECK ("workflow_states"."slug" ~ '^[a-z0-9]+(_[a-z0-9]+)*$'),
	CONSTRAINT "workflow_states_name_nonblank" CHECK (length(trim("workflow_states"."name")) > 0),
	CONSTRAINT "workflow_states_type_valid" CHECK ("workflow_states"."state_type" in ('waiting', 'active', 'done')),
	CONSTRAINT "workflow_states_color_valid" CHECK ("workflow_states"."color" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
CREATE TABLE "workflows" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"train_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"target_state_id" text NOT NULL,
	CONSTRAINT "workflows_name_nonblank" CHECK (length(trim("workflows"."name")) > 0),
	CONSTRAINT "workflows_kind_valid" CHECK ("workflows"."kind" in ('delivery', 'bug', 'custom'))
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "tags_name_unique" UNIQUE("name"),
	CONSTRAINT "tags_name_normalized" CHECK (length("tags"."name") between 1 and 48 and "tags"."name" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "work_item_checklist_items" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"work_item_id" text NOT NULL,
	"checklist_kind" text NOT NULL,
	"source" text NOT NULL,
	"sort_order" integer NOT NULL,
	"label" text NOT NULL,
	"status" text DEFAULT 'not_done' NOT NULL,
	CONSTRAINT "work_item_checklist_items_kind_valid" CHECK ("work_item_checklist_items"."checklist_kind" in ('ac', 'dor', 'dod')),
	CONSTRAINT "work_item_checklist_items_source_valid" CHECK ("work_item_checklist_items"."source" in ('template', 'custom')),
	CONSTRAINT "work_item_checklist_items_sort_nonnegative" CHECK ("work_item_checklist_items"."sort_order" >= 0),
	CONSTRAINT "work_item_checklist_items_label_nonblank" CHECK (length(trim("work_item_checklist_items"."label")) > 0),
	CONSTRAINT "work_item_checklist_items_status_valid" CHECK ("work_item_checklist_items"."status" in ('not_done', 'done', 'na'))
);
--> statement-breakpoint
CREATE TABLE "work_item_checklist_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"team_id" text NOT NULL,
	"layout_kind" text NOT NULL,
	"checklist_kind" text NOT NULL,
	"sort_order" integer NOT NULL,
	"label" text NOT NULL,
	CONSTRAINT "work_item_checklist_templates_layout_valid" CHECK ("work_item_checklist_templates"."layout_kind" in ('full_story', 'light_story', 'bug')),
	CONSTRAINT "work_item_checklist_templates_kind_valid" CHECK ("work_item_checklist_templates"."checklist_kind" in ('dor', 'dod')),
	CONSTRAINT "work_item_checklist_templates_light_story_no_dor" CHECK (not ("work_item_checklist_templates"."layout_kind" = 'light_story' and "work_item_checklist_templates"."checklist_kind" = 'dor')),
	CONSTRAINT "work_item_checklist_templates_sort_nonnegative" CHECK ("work_item_checklist_templates"."sort_order" >= 0),
	CONSTRAINT "work_item_checklist_templates_label_nonblank" CHECK (length(trim("work_item_checklist_templates"."label")) > 0)
);
--> statement-breakpoint
CREATE TABLE "work_item_comments" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"work_item_id" text NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "work_item_comments_body_nonblank" CHECK (length(trim("work_item_comments"."body")) > 0)
);
--> statement-breakpoint
CREATE TABLE "work_item_history_events" (
	"id" text PRIMARY KEY NOT NULL,
	"work_item_id" text NOT NULL,
	"event_type" text NOT NULL,
	"summary" text NOT NULL,
	"payload_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recorded_by" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_item_key_sequences" (
	"scope" text PRIMARY KEY NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	CONSTRAINT "work_item_key_sequences_scope_valid" CHECK ("work_item_key_sequences"."scope" = 'global'),
	CONSTRAINT "work_item_key_sequences_last_number_nonnegative" CHECK ("work_item_key_sequences"."last_number" >= 0)
);
--> statement-breakpoint
CREATE TABLE "work_item_repro_steps" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"work_item_id" text NOT NULL,
	"sort_order" integer NOT NULL,
	"step_text" text NOT NULL,
	CONSTRAINT "work_item_repro_steps_sort_nonnegative" CHECK ("work_item_repro_steps"."sort_order" >= 0),
	CONSTRAINT "work_item_repro_steps_text_nonblank" CHECK (length(trim("work_item_repro_steps"."step_text")) > 0)
);
--> statement-breakpoint
CREATE TABLE "work_item_state_changes" (
	"id" text PRIMARY KEY NOT NULL,
	"work_item_id" text NOT NULL,
	"from_state_id" text,
	"from_is_removed" boolean DEFAULT false NOT NULL,
	"to_state_id" text,
	"to_is_removed" boolean DEFAULT false NOT NULL,
	"reason" text,
	"note" text,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by" text NOT NULL,
	CONSTRAINT "work_item_state_changes_to_state_valid" CHECK (("work_item_state_changes"."to_is_removed" = false and "work_item_state_changes"."to_state_id" is not null) or ("work_item_state_changes"."to_is_removed" = true and "work_item_state_changes"."to_state_id" is null)),
	CONSTRAINT "work_item_state_changes_from_state_valid" CHECK (not ("work_item_state_changes"."from_is_removed" = true and "work_item_state_changes"."from_state_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "work_item_tags" (
	"work_item_id" text NOT NULL,
	"tag_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	CONSTRAINT "work_item_tags_work_item_id_tag_id_pk" PRIMARY KEY("work_item_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "work_item_team_changes" (
	"id" text PRIMARY KEY NOT NULL,
	"work_item_id" text NOT NULL,
	"from_train_id" text NOT NULL,
	"from_team_id" text NOT NULL,
	"to_train_id" text NOT NULL,
	"to_team_id" text NOT NULL,
	"from_project_id" text NOT NULL,
	"to_project_id" text NOT NULL,
	"cleared_feature_key" text,
	"cleared_feature_name" text,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_items" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"work_item_key" text NOT NULL,
	"item_type" text NOT NULL,
	"train_id" text NOT NULL,
	"project_id" text NOT NULL,
	"team_id" text NOT NULL,
	"feature_id" text,
	"category_id" text NOT NULL,
	"pi_id" text,
	"sprint_id" text,
	"owner_id" text,
	"size_sp" integer,
	"state_id" text,
	"is_removed" boolean DEFAULT false NOT NULL,
	"removed_reason" text,
	"removed_note" text,
	"commitment_type" text DEFAULT 'committed' NOT NULL,
	"stretch_reason" text,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"user_story_as_a" text,
	"user_story_i_want" text,
	"user_story_so_that" text,
	"bug_severity" text,
	"bug_environment" text,
	"bug_version" text,
	"bug_device_os" text,
	"bug_expected_result" text,
	"bug_actual_result" text,
	"bug_root_cause_type" text,
	"bug_root_cause" text,
	"target_date" text,
	"milestone_id" text,
	"is_blocked" boolean DEFAULT false NOT NULL,
	"blocked_reason" text,
	"related_source_item_id" text,
	"created_by_duplicate" boolean DEFAULT false NOT NULL,
	"mutation_version" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "work_items_work_item_key_unique" UNIQUE("work_item_key"),
	CONSTRAINT "work_items_key_valid" CHECK ("work_items"."work_item_key" ~ '^WI-[1-9][0-9]*$'),
	CONSTRAINT "work_items_type_valid" CHECK ("work_items"."item_type" in ('story', 'bug')),
	CONSTRAINT "work_items_size_sp_valid" CHECK ("work_items"."size_sp" is null or "work_items"."size_sp" in (0, 1, 2, 3, 5, 8, 13, 20)),
	CONSTRAINT "work_items_commitment_type_valid" CHECK ("work_items"."commitment_type" in ('committed', 'stretch', 'unplanned')),
	CONSTRAINT "work_items_title_nonblank" CHECK (length(trim("work_items"."title")) > 0),
	CONSTRAINT "work_items_bug_severity_valid" CHECK ("work_items"."bug_severity" is null or "work_items"."bug_severity" in ('s1', 's2', 's3', 's4')),
	CONSTRAINT "work_items_bug_environment_valid" CHECK ("work_items"."bug_environment" is null or "work_items"."bug_environment" in ('production', 'staging', 'qa', 'development')),
	CONSTRAINT "work_items_bug_root_cause_type_valid" CHECK ("work_items"."bug_root_cause_type" is null or "work_items"."bug_root_cause_type" in ('requirements', 'design', 'code', 'integration', 'configuration', 'data', 'environment', 'third_party')),
	CONSTRAINT "work_items_target_date_valid" CHECK ("work_items"."target_date" is null or "work_items"."target_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "work_items_mutation_version_nonnegative" CHECK ("work_items"."mutation_version" >= 0),
	CONSTRAINT "work_items_removed_state_valid" CHECK ((
      "work_items"."is_removed" = false and "work_items"."state_id" is not null and "work_items"."removed_reason" is null and "work_items"."removed_note" is null
    ) or (
      "work_items"."is_removed" = true and "work_items"."state_id" is null and "work_items"."removed_reason" is not null and length(trim("work_items"."removed_reason")) > 0
    )),
	CONSTRAINT "work_items_sprint_requires_pi_and_owner" CHECK ("work_items"."sprint_id" is null or ("work_items"."pi_id" is not null and "work_items"."owner_id" is not null)),
	CONSTRAINT "work_items_story_excludes_bug_fields" CHECK ("work_items"."item_type" = 'bug' or (
      "work_items"."bug_severity" is null and "work_items"."bug_environment" is null and "work_items"."bug_version" is null
      and "work_items"."bug_device_os" is null and "work_items"."bug_expected_result" is null and "work_items"."bug_actual_result" is null
      and "work_items"."bug_root_cause_type" is null and "work_items"."bug_root_cause" is null
    )),
	CONSTRAINT "work_items_bug_excludes_story_fields" CHECK ("work_items"."item_type" = 'story' or (
      "work_items"."user_story_as_a" is null and "work_items"."user_story_i_want" is null and "work_items"."user_story_so_that" is null
    ))
);
--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "workflow_id" text;--> statement-breakpoint
ALTER TABLE "workflow_state_order" ADD CONSTRAINT "workflow_state_order_workflow_id_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_state_order" ADD CONSTRAINT "workflow_state_order_state_id_workflow_states_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."workflow_states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_train_id_trains_id_fk" FOREIGN KEY ("train_id") REFERENCES "public"."trains"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_target_state_id_workflow_states_id_fk" FOREIGN KEY ("target_state_id") REFERENCES "public"."workflow_states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_checklist_items" ADD CONSTRAINT "work_item_checklist_items_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_checklist_templates" ADD CONSTRAINT "work_item_checklist_templates_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_comments" ADD CONSTRAINT "work_item_comments_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_history_events" ADD CONSTRAINT "work_item_history_events_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_repro_steps" ADD CONSTRAINT "work_item_repro_steps_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_state_changes" ADD CONSTRAINT "work_item_state_changes_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_state_changes" ADD CONSTRAINT "work_item_state_changes_from_state_id_workflow_states_id_fk" FOREIGN KEY ("from_state_id") REFERENCES "public"."workflow_states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_state_changes" ADD CONSTRAINT "work_item_state_changes_to_state_id_workflow_states_id_fk" FOREIGN KEY ("to_state_id") REFERENCES "public"."workflow_states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_tags" ADD CONSTRAINT "work_item_tags_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_tags" ADD CONSTRAINT "work_item_tags_tag_id_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."tags"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_team_changes" ADD CONSTRAINT "work_item_team_changes_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_team_changes" ADD CONSTRAINT "work_item_team_changes_from_train_id_trains_id_fk" FOREIGN KEY ("from_train_id") REFERENCES "public"."trains"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_team_changes" ADD CONSTRAINT "work_item_team_changes_from_team_id_teams_id_fk" FOREIGN KEY ("from_team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_team_changes" ADD CONSTRAINT "work_item_team_changes_to_train_id_trains_id_fk" FOREIGN KEY ("to_train_id") REFERENCES "public"."trains"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_team_changes" ADD CONSTRAINT "work_item_team_changes_to_team_id_teams_id_fk" FOREIGN KEY ("to_team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_team_changes" ADD CONSTRAINT "work_item_team_changes_from_project_id_projects_id_fk" FOREIGN KEY ("from_project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_team_changes" ADD CONSTRAINT "work_item_team_changes_to_project_id_projects_id_fk" FOREIGN KEY ("to_project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_train_id_trains_id_fk" FOREIGN KEY ("train_id") REFERENCES "public"."trains"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_feature_id_features_id_fk" FOREIGN KEY ("feature_id") REFERENCES "public"."features"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_pi_id_pis_id_fk" FOREIGN KEY ("pi_id") REFERENCES "public"."pis"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_sprint_id_iterations_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "public"."iterations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_owner_id_members_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_state_id_workflow_states_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."workflow_states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_related_source_item_id_work_items_id_fk" FOREIGN KEY ("related_source_item_id") REFERENCES "public"."work_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_state_order_state_unique" ON "workflow_state_order" USING btree ("workflow_id","state_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_state_order_sort_unique" ON "workflow_state_order" USING btree ("workflow_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_states_name_ci_unique" ON "workflow_states" USING btree (lower(trim("name")));--> statement-breakpoint
CREATE UNIQUE INDEX "workflows_train_name_ci_unique" ON "workflows" USING btree ("train_id",lower(trim("name")));--> statement-breakpoint
CREATE INDEX "work_item_checklist_items_item_kind_sort_idx" ON "work_item_checklist_items" USING btree ("work_item_id","checklist_kind","sort_order");--> statement-breakpoint
CREATE INDEX "work_item_checklist_templates_team_layout_sort_idx" ON "work_item_checklist_templates" USING btree ("team_id","layout_kind","checklist_kind","sort_order");--> statement-breakpoint
CREATE INDEX "work_item_comments_item_created_idx" ON "work_item_comments" USING btree ("work_item_id","created_at");--> statement-breakpoint
CREATE INDEX "work_item_history_events_item_recorded_idx" ON "work_item_history_events" USING btree ("work_item_id","recorded_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "work_item_repro_steps_item_sort_idx" ON "work_item_repro_steps" USING btree ("work_item_id","sort_order");--> statement-breakpoint
CREATE INDEX "work_item_state_changes_item_changed_idx" ON "work_item_state_changes" USING btree ("work_item_id","changed_at");--> statement-breakpoint
CREATE INDEX "work_item_tags_tag_idx" ON "work_item_tags" USING btree ("tag_id");--> statement-breakpoint
CREATE INDEX "work_item_team_changes_item_changed_idx" ON "work_item_team_changes" USING btree ("work_item_id","changed_at");--> statement-breakpoint
CREATE INDEX "work_items_train_team_idx" ON "work_items" USING btree ("train_id","team_id");--> statement-breakpoint
CREATE INDEX "work_items_project_idx" ON "work_items" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "work_items_feature_idx" ON "work_items" USING btree ("feature_id");--> statement-breakpoint
CREATE INDEX "work_items_sprint_idx" ON "work_items" USING btree ("sprint_id");--> statement-breakpoint
CREATE INDEX "work_items_state_idx" ON "work_items" USING btree ("state_id");--> statement-breakpoint
CREATE INDEX "work_items_removed_updated_idx" ON "work_items" USING btree ("is_removed","updated_at");--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_workflow_id_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."workflows"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
INSERT INTO "workflow_states" ("id", "slug", "name", "state_type", "color", "is_system_seed") VALUES
  ('4e4e45fc-9593-47a9-8e95-9c9251861001', 'new', 'New', 'waiting', '#8A847C', true),
  ('4e4e45fc-9593-47a9-8e95-9c9251861002', 'parked', 'Parked', 'waiting', '#C3B1E6', true),
  ('4e4e45fc-9593-47a9-8e95-9c9251861003', 'active', 'Active', 'active', '#2F62C8', true),
  ('4e4e45fc-9593-47a9-8e95-9c9251861004', 'quality_check', 'Quality Check', 'active', '#7A4CC2', true),
  ('4e4e45fc-9593-47a9-8e95-9c9251861005', 'acceptance', 'Acceptance', 'waiting', '#C27A10', true),
  ('4e4e45fc-9593-47a9-8e95-9c9251861006', 'triage', 'Triage', 'waiting', '#FFC8C8', true),
  ('4e4e45fc-9593-47a9-8e95-9c9251861007', 'investigating', 'Investigating', 'active', '#F0C419', true),
  ('4e4e45fc-9593-47a9-8e95-9c9251861008', 'correcting', 'Correcting', 'active', '#E9A23B', true),
  ('4e4e45fc-9593-47a9-8e95-9c9251861009', 'verification', 'Verification', 'done', '#2E8B57', true),
  ('4e4e45fc-9593-47a9-8e95-9c9251861010', 'closed', 'Closed', 'done', '#2E7D46', true);--> statement-breakpoint
WITH definitions (kind, name, target_slug, state_slugs) AS (
  VALUES
    ('delivery', 'Delivery', 'acceptance', ARRAY['new', 'parked', 'active', 'quality_check', 'acceptance', 'closed']),
    ('bug', 'Bug', 'verification', ARRAY['triage', 'parked', 'investigating', 'correcting', 'verification', 'closed'])
), seeded_workflows AS (
  INSERT INTO "workflows" ("id", "train_id", "name", "kind", "target_state_id")
  SELECT gen_random_uuid()::text, train.id, definition.name, definition.kind, target.id
  FROM "trains" AS train
  CROSS JOIN definitions AS definition
  JOIN "workflow_states" AS target ON target.slug = definition.target_slug
  RETURNING id, kind
)
INSERT INTO "workflow_state_order" ("id", "workflow_id", "state_id", "sort_order")
SELECT gen_random_uuid()::text, workflow.id, state.id, (ordered.position - 1)::integer
FROM seeded_workflows AS workflow
JOIN definitions AS definition ON definition.kind = workflow.kind
CROSS JOIN LATERAL unnest(definition.state_slugs) WITH ORDINALITY AS ordered(slug, position)
JOIN "workflow_states" AS state ON state.slug = ordered.slug;--> statement-breakpoint
UPDATE "categories" AS category
SET "workflow_id" = workflow.id
FROM "workflows" AS workflow
WHERE category.kind = 'development'
  AND workflow.train_id = category.train_id
  AND workflow.kind = CASE WHEN category.semantic_role = 'maintenance_bugs' THEN 'bug' ELSE 'delivery' END;--> statement-breakpoint
INSERT INTO "work_item_key_sequences" ("scope", "last_number") VALUES ('global', 0);
