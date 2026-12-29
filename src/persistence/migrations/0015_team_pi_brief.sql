CREATE TABLE "confidence_votes" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"pi_id" text NOT NULL,
	"step" text DEFAULT 'draft' NOT NULL,
	"count_1" integer NOT NULL,
	"count_2" integer NOT NULL,
	"count_3" integer NOT NULL,
	"count_4" integer NOT NULL,
	"count_5" integer NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "confidence_votes_step_valid" CHECK ("confidence_votes"."step" in ('draft','final')),
	CONSTRAINT "confidence_votes_counts_valid" CHECK (least("confidence_votes"."count_1","confidence_votes"."count_2","confidence_votes"."count_3","confidence_votes"."count_4","confidence_votes"."count_5") >= 0)
);
--> statement-breakpoint
CREATE TABLE "pi_objective_features" (
	"objective_id" text NOT NULL,
	"feature_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	CONSTRAINT "pi_objective_features_objective_id_feature_id_pk" PRIMARY KEY("objective_id","feature_id")
);
--> statement-breakpoint
CREATE TABLE "pi_objectives" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"team_id" text NOT NULL,
	"pi_id" text NOT NULL,
	"text" text NOT NULL,
	"commitment" text NOT NULL,
	"bv_planned" integer NOT NULL,
	"bv_actual" integer,
	"scored_by" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"mutation_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "pi_objectives_text_valid" CHECK (length(trim("pi_objectives"."text")) > 0 and length("pi_objectives"."text") <= 280),
	CONSTRAINT "pi_objectives_commitment_valid" CHECK ("pi_objectives"."commitment" in ('committed','uncommitted')),
	CONSTRAINT "pi_objectives_bv_planned_valid" CHECK ("pi_objectives"."bv_planned" between 1 and 10),
	CONSTRAINT "pi_objectives_bv_actual_valid" CHECK ("pi_objectives"."bv_actual" between 0 and 10),
	CONSTRAINT "pi_objectives_scored_by_valid" CHECK (length(trim("pi_objectives"."scored_by")) > 0),
	CONSTRAINT "pi_objectives_sort_order_valid" CHECK ("pi_objectives"."sort_order" >= 0),
	CONSTRAINT "pi_objectives_version_valid" CHECK ("pi_objectives"."mutation_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "risk_history_events" (
	"id" text PRIMARY KEY NOT NULL,
	"risk_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"event_type" text NOT NULL,
	"summary" text NOT NULL,
	"payload_json" text,
	CONSTRAINT "risk_history_events_type_valid" CHECK ("risk_history_events"."event_type" in ('created','roam_changed','owner_changed','due_changed','plan_changed','outcome_changed','links_changed','details_updated')),
	CONSTRAINT "risk_history_events_summary_valid" CHECK (length(trim("risk_history_events"."summary")) > 0)
);
--> statement-breakpoint
CREATE TABLE "risk_key_counters" (
	"team_id" text NOT NULL,
	"pi_id" text NOT NULL,
	"next_number" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "risk_key_counters_team_id_pi_id_pk" PRIMARY KEY("team_id","pi_id"),
	CONSTRAINT "risk_key_counters_next_number_valid" CHECK ("risk_key_counters"."next_number" >= 1)
);
--> statement-breakpoint
CREATE TABLE "risk_links" (
	"id" text PRIMARY KEY NOT NULL,
	"risk_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	CONSTRAINT "risk_links_target_type_valid" CHECK ("risk_links"."target_type" in ('feature','work_item','internal_dependency','external_dependency','iteration'))
);
--> statement-breakpoint
CREATE TABLE "risks" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"scope_type" text DEFAULT 'team' NOT NULL,
	"train_id" text NOT NULL,
	"team_id" text,
	"pi_id" text NOT NULL,
	"risk_key" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"roam_status" text DEFAULT 'unroamed' NOT NULL,
	"owner_member_id" text,
	"due_sprint_id" text,
	"due_date" text,
	"plan_text" text,
	"outcome" text,
	"outcome_note" text,
	"mutation_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "risks_scope_team_valid" CHECK (("risks"."scope_type" = 'team' and "risks"."team_id" is not null) or ("risks"."scope_type" = 'art' and "risks"."team_id" is null)),
	CONSTRAINT "risks_key_valid" CHECK ("risks"."risk_key" ~ '^R-[0-9]{2,}$'),
	CONSTRAINT "risks_title_valid" CHECK (length(trim("risks"."title")) > 0 and length("risks"."title") <= 200),
	CONSTRAINT "risks_description_valid" CHECK (length("risks"."description") <= 4000),
	CONSTRAINT "risks_roam_status_valid" CHECK ("risks"."roam_status" in ('unroamed','resolved','owned','accepted','mitigated')),
	CONSTRAINT "risks_due_date_valid" CHECK ("risks"."due_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "risks_due_exclusive" CHECK ("risks"."due_sprint_id" is null or "risks"."due_date" is null),
	CONSTRAINT "risks_plan_text_valid" CHECK (length("risks"."plan_text") <= 4000),
	CONSTRAINT "risks_outcome_valid" CHECK ("risks"."outcome" in ('avoided','happened')),
	CONSTRAINT "risks_outcome_note_valid" CHECK (length("risks"."outcome_note") <= 500),
	CONSTRAINT "risks_version_valid" CHECK ("risks"."mutation_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "vote_comments" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"pi_id" text NOT NULL,
	"step" text DEFAULT 'draft' NOT NULL,
	"score" integer,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vote_comments_step_valid" CHECK ("vote_comments"."step" in ('draft','final')),
	CONSTRAINT "vote_comments_score_valid" CHECK ("vote_comments"."score" between 1 and 5),
	CONSTRAINT "vote_comments_text_valid" CHECK (length(trim("vote_comments"."text")) > 0 and length("vote_comments"."text") <= 1000)
);
--> statement-breakpoint
ALTER TABLE "external_dependencies" ADD COLUMN "direction" text DEFAULT 'predecessor' NOT NULL;--> statement-breakpoint
ALTER TABLE "external_dependencies" ADD COLUMN "landing_sprint_manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "external_dependencies" ADD COLUMN "last_arrived_at" timestamp with time zone;--> statement-breakpoint
UPDATE "external_dependencies" SET "landing_sprint_manual" = true WHERE "landing_sprint_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "confidence_votes" ADD CONSTRAINT "confidence_votes_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "confidence_votes" ADD CONSTRAINT "confidence_votes_pi_id_pis_id_fk" FOREIGN KEY ("pi_id") REFERENCES "public"."pis"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pi_objective_features" ADD CONSTRAINT "pi_objective_features_objective_id_pi_objectives_id_fk" FOREIGN KEY ("objective_id") REFERENCES "public"."pi_objectives"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pi_objective_features" ADD CONSTRAINT "pi_objective_features_feature_id_features_id_fk" FOREIGN KEY ("feature_id") REFERENCES "public"."features"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pi_objectives" ADD CONSTRAINT "pi_objectives_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pi_objectives" ADD CONSTRAINT "pi_objectives_pi_id_pis_id_fk" FOREIGN KEY ("pi_id") REFERENCES "public"."pis"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_history_events" ADD CONSTRAINT "risk_history_events_risk_id_risks_id_fk" FOREIGN KEY ("risk_id") REFERENCES "public"."risks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_key_counters" ADD CONSTRAINT "risk_key_counters_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_key_counters" ADD CONSTRAINT "risk_key_counters_pi_id_pis_id_fk" FOREIGN KEY ("pi_id") REFERENCES "public"."pis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_links" ADD CONSTRAINT "risk_links_risk_id_risks_id_fk" FOREIGN KEY ("risk_id") REFERENCES "public"."risks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risks" ADD CONSTRAINT "risks_train_id_trains_id_fk" FOREIGN KEY ("train_id") REFERENCES "public"."trains"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risks" ADD CONSTRAINT "risks_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risks" ADD CONSTRAINT "risks_pi_id_pis_id_fk" FOREIGN KEY ("pi_id") REFERENCES "public"."pis"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risks" ADD CONSTRAINT "risks_owner_member_id_members_id_fk" FOREIGN KEY ("owner_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risks" ADD CONSTRAINT "risks_due_sprint_id_iterations_id_fk" FOREIGN KEY ("due_sprint_id") REFERENCES "public"."iterations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vote_comments" ADD CONSTRAINT "vote_comments_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vote_comments" ADD CONSTRAINT "vote_comments_pi_id_pis_id_fk" FOREIGN KEY ("pi_id") REFERENCES "public"."pis"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "confidence_votes_current_unique" ON "confidence_votes" USING btree ("team_id","pi_id","step") WHERE "confidence_votes"."is_current" = true;--> statement-breakpoint
CREATE INDEX "confidence_votes_history_idx" ON "confidence_votes" USING btree ("team_id","pi_id","step","recorded_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "pi_objective_features_feature_idx" ON "pi_objective_features" USING btree ("feature_id");--> statement-breakpoint
CREATE INDEX "pi_objectives_team_pi_order_idx" ON "pi_objectives" USING btree ("team_id","pi_id","sort_order","created_at");--> statement-breakpoint
CREATE INDEX "risk_history_events_risk_idx" ON "risk_history_events" USING btree ("risk_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "risk_links_unique" ON "risk_links" USING btree ("risk_id","target_type","target_id");--> statement-breakpoint
CREATE INDEX "risk_links_target_idx" ON "risk_links" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "risks_team_pi_key_unique" ON "risks" USING btree ("team_id","pi_id","risk_key") WHERE "risks"."scope_type" = 'team';--> statement-breakpoint
CREATE INDEX "risks_team_pi_created_idx" ON "risks" USING btree ("team_id","pi_id","created_at","id");--> statement-breakpoint
CREATE INDEX "risks_owner_idx" ON "risks" USING btree ("owner_member_id");--> statement-breakpoint
CREATE INDEX "risks_due_sprint_idx" ON "risks" USING btree ("due_sprint_id");--> statement-breakpoint
CREATE INDEX "vote_comments_scope_idx" ON "vote_comments" USING btree ("team_id","pi_id","step","created_at","id");--> statement-breakpoint
ALTER TABLE "external_dependencies" ADD CONSTRAINT "external_dependencies_direction_valid" CHECK ("external_dependencies"."direction" in ('predecessor','successor'));--> statement-breakpoint
ALTER TABLE "external_dependencies" ADD CONSTRAINT "external_dependencies_outgoing_status_valid" CHECK ("external_dependencies"."direction" = 'predecessor' or "external_dependencies"."status" = 'upcoming');
