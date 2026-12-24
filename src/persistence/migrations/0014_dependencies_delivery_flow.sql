CREATE TABLE "external_dependencies" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"train_id" text NOT NULL,
	"title" text NOT NULL,
	"provider" text NOT NULL,
	"contact" text,
	"expected_date" text,
	"landing_sprint_id" text,
	"status" text DEFAULT 'upcoming' NOT NULL,
	"note" text,
	"mutation_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "external_dependencies_title_valid" CHECK (length(trim("external_dependencies"."title")) > 0 and length("external_dependencies"."title") <= 160),
	CONSTRAINT "external_dependencies_provider_valid" CHECK (length(trim("external_dependencies"."provider")) > 0 and length("external_dependencies"."provider") <= 120),
	CONSTRAINT "external_dependencies_contact_valid" CHECK (length("external_dependencies"."contact") <= 200),
	CONSTRAINT "external_dependencies_expected_date_valid" CHECK ("external_dependencies"."expected_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "external_dependencies_status_valid" CHECK ("external_dependencies"."status" in ('upcoming','arrived')),
	CONSTRAINT "external_dependencies_note_valid" CHECK (length("external_dependencies"."note") <= 2000),
	CONSTRAINT "external_dependencies_version_valid" CHECK ("external_dependencies"."mutation_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "work_item_dependencies" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"from_work_item_id" text NOT NULL,
	"to_work_item_id" text NOT NULL,
	"name" text,
	"note" text,
	CONSTRAINT "work_item_dependencies_no_self" CHECK ("work_item_dependencies"."from_work_item_id" <> "work_item_dependencies"."to_work_item_id"),
	CONSTRAINT "work_item_dependencies_name_valid" CHECK ("work_item_dependencies"."name" is null or (length(trim("work_item_dependencies"."name")) > 0 and length("work_item_dependencies"."name") <= 160)),
	CONSTRAINT "work_item_dependencies_note_valid" CHECK (length("work_item_dependencies"."note") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "work_item_external_dependencies" (
	"external_dependency_id" text NOT NULL,
	"work_item_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	CONSTRAINT "work_item_external_dependencies_external_dependency_id_work_item_id_pk" PRIMARY KEY("external_dependency_id","work_item_id")
);
--> statement-breakpoint
ALTER TABLE "board_placements" DROP CONSTRAINT "board_placements_subject_valid";--> statement-breakpoint
ALTER TABLE "external_dependencies" ADD CONSTRAINT "external_dependencies_train_id_trains_id_fk" FOREIGN KEY ("train_id") REFERENCES "public"."trains"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_dependencies" ADD CONSTRAINT "external_dependencies_landing_sprint_id_iterations_id_fk" FOREIGN KEY ("landing_sprint_id") REFERENCES "public"."iterations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_dependencies" ADD CONSTRAINT "work_item_dependencies_from_work_item_id_work_items_id_fk" FOREIGN KEY ("from_work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_dependencies" ADD CONSTRAINT "work_item_dependencies_to_work_item_id_work_items_id_fk" FOREIGN KEY ("to_work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_external_dependencies" ADD CONSTRAINT "work_item_external_dependencies_external_dependency_id_external_dependencies_id_fk" FOREIGN KEY ("external_dependency_id") REFERENCES "public"."external_dependencies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_item_external_dependencies" ADD CONSTRAINT "work_item_external_dependencies_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "external_dependencies_train_status_idx" ON "external_dependencies" USING btree ("train_id","status");--> statement-breakpoint
CREATE INDEX "external_dependencies_landing_sprint_idx" ON "external_dependencies" USING btree ("landing_sprint_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_item_dependencies_pair_unique" ON "work_item_dependencies" USING btree ("from_work_item_id","to_work_item_id");--> statement-breakpoint
CREATE INDEX "work_item_dependencies_from_idx" ON "work_item_dependencies" USING btree ("from_work_item_id");--> statement-breakpoint
CREATE INDEX "work_item_dependencies_to_idx" ON "work_item_dependencies" USING btree ("to_work_item_id");--> statement-breakpoint
CREATE INDEX "work_item_external_dependencies_item_idx" ON "work_item_external_dependencies" USING btree ("work_item_id");--> statement-breakpoint
ALTER TABLE "board_placements" ADD CONSTRAINT "board_placements_subject_valid" CHECK ("board_placements"."subject_type" in ('work_item','buffer','feature','external_dependency','cross_team_mirror'));