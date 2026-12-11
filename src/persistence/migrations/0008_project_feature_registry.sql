CREATE TABLE "feature_estimate_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"feature_id" text NOT NULL,
	"revision_number" integer NOT NULL,
	"estimate_value" numeric(10, 2) NOT NULL,
	"estimate_unit" text NOT NULL,
	"note" text,
	CONSTRAINT "feature_estimate_revisions_number_positive" CHECK ("feature_estimate_revisions"."revision_number" >= 1),
	CONSTRAINT "feature_estimate_revisions_value_positive" CHECK ("feature_estimate_revisions"."estimate_value" > 0 and "feature_estimate_revisions"."estimate_value" <> 'NaN'::numeric),
	CONSTRAINT "feature_estimate_revisions_unit_valid" CHECK ("feature_estimate_revisions"."estimate_unit" in ('days', 'weeks', 'sp'))
);
--> statement-breakpoint
CREATE TABLE "feature_key_sequences" (
	"train_id" text PRIMARY KEY NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	CONSTRAINT "feature_key_sequences_last_number_nonnegative" CHECK ("feature_key_sequences"."last_number" >= 0)
);
--> statement-breakpoint
CREATE TABLE "features" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"train_id" text NOT NULL,
	"project_id" text NOT NULL,
	"owning_team_id" text NOT NULL,
	"pi_id" text NOT NULL,
	"feature_key" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"target_date" text,
	"color_token" text NOT NULL,
	CONSTRAINT "features_key_nonblank" CHECK (length(trim("features"."feature_key")) > 0),
	CONSTRAINT "features_name_nonblank" CHECK (length(trim("features"."name")) > 0),
	CONSTRAINT "features_target_date_valid" CHECK ("features"."target_date" is null or "features"."target_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "features_color_token_valid" CHECK ("features"."color_token" in ('sky', 'aqua', 'lilac', 'sand', 'rose', 'moss', 'slate', 'clay', 'coral', 'butter', 'mint', 'ice', 'periwinkle', 'orchid', 'tangerine', 'olive'))
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"train_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"color" text NOT NULL,
	CONSTRAINT "projects_name_nonblank" CHECK (length(trim("projects"."name")) > 0),
	CONSTRAINT "projects_color_valid" CHECK ("projects"."color" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
ALTER TABLE "feature_estimate_revisions" ADD CONSTRAINT "feature_estimate_revisions_feature_id_features_id_fk" FOREIGN KEY ("feature_id") REFERENCES "public"."features"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feature_key_sequences" ADD CONSTRAINT "feature_key_sequences_train_id_trains_id_fk" FOREIGN KEY ("train_id") REFERENCES "public"."trains"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "features" ADD CONSTRAINT "features_train_id_trains_id_fk" FOREIGN KEY ("train_id") REFERENCES "public"."trains"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "features" ADD CONSTRAINT "features_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "features" ADD CONSTRAINT "features_owning_team_id_teams_id_fk" FOREIGN KEY ("owning_team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "features" ADD CONSTRAINT "features_pi_id_pis_id_fk" FOREIGN KEY ("pi_id") REFERENCES "public"."pis"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_train_id_trains_id_fk" FOREIGN KEY ("train_id") REFERENCES "public"."trains"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "feature_estimate_revisions_feature_rev_unique" ON "feature_estimate_revisions" USING btree ("feature_id","revision_number");--> statement-breakpoint
CREATE INDEX "feature_estimate_revisions_feature_idx" ON "feature_estimate_revisions" USING btree ("feature_id");--> statement-breakpoint
CREATE UNIQUE INDEX "features_train_key_unique" ON "features" USING btree ("train_id",lower(trim("feature_key")));--> statement-breakpoint
CREATE INDEX "features_train_project_idx" ON "features" USING btree ("train_id","project_id");--> statement-breakpoint
CREATE INDEX "features_train_team_idx" ON "features" USING btree ("train_id","owning_team_id");--> statement-breakpoint
CREATE INDEX "features_train_pi_idx" ON "features" USING btree ("train_id","pi_id");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_train_name_unique" ON "projects" USING btree ("train_id",lower(trim("name")));--> statement-breakpoint
CREATE INDEX "projects_train_idx" ON "projects" USING btree ("train_id");