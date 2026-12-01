CREATE TABLE "holiday_suppressions" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"location_id" text NOT NULL,
	"library_source_key" text NOT NULL,
	"original_date" text NOT NULL,
	"original_name" text NOT NULL,
	CONSTRAINT "holiday_suppressions_key_nonempty" CHECK (length(trim("holiday_suppressions"."library_source_key")) > 0),
	CONSTRAINT "holiday_suppressions_date_valid" CHECK ("holiday_suppressions"."original_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "holiday_suppressions_name_nonempty" CHECK (length(trim("holiday_suppressions"."original_name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "meeting_attendees" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"meeting_id" text NOT NULL,
	"member_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meetings" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"team_id" text NOT NULL,
	"date" text NOT NULL,
	"name" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"whole_team" boolean DEFAULT true NOT NULL,
	CONSTRAINT "meetings_date_valid" CHECK ("meetings"."date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "meetings_name_nonempty" CHECK (length(trim("meetings"."name")) > 0),
	CONSTRAINT "meetings_duration_valid" CHECK ("meetings"."duration_minutes" > 0 and "meetings"."duration_minutes" <= 1440 and "meetings"."duration_minutes" % 15 = 0)
);
--> statement-breakpoint
CREATE TABLE "milestones" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"team_id" text NOT NULL,
	"date" text NOT NULL,
	"name" text NOT NULL,
	"scope" text DEFAULT 'team' NOT NULL,
	CONSTRAINT "milestones_date_valid" CHECK ("milestones"."date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "milestones_name_nonempty" CHECK (length(trim("milestones"."name")) > 0),
	CONSTRAINT "milestones_scope_valid" CHECK ("milestones"."scope" in ('team'))
);
--> statement-breakpoint
CREATE TABLE "planned_overtime" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"member_id" text NOT NULL,
	"date" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"note" text,
	CONSTRAINT "planned_overtime_date_valid" CHECK ("planned_overtime"."date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "planned_overtime_duration_valid" CHECK ("planned_overtime"."duration_minutes" > 0 and "planned_overtime"."duration_minutes" <= 1440 and "planned_overtime"."duration_minutes" % 15 = 0)
);
--> statement-breakpoint
CREATE TABLE "sprint_ceremonies" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"team_id" text NOT NULL,
	"iteration_id" text NOT NULL,
	"is_recurring_daily" boolean DEFAULT false NOT NULL,
	"date" text,
	"name" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	CONSTRAINT "sprint_ceremonies_date_valid" CHECK (("sprint_ceremonies"."is_recurring_daily" and "sprint_ceremonies"."date" is null)
        or (not "sprint_ceremonies"."is_recurring_daily" and "sprint_ceremonies"."date" is not null and "sprint_ceremonies"."date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')),
	CONSTRAINT "sprint_ceremonies_name_nonempty" CHECK (length(trim("sprint_ceremonies"."name")) > 0),
	CONSTRAINT "sprint_ceremonies_duration_valid" CHECK ("sprint_ceremonies"."duration_minutes" > 0 and "sprint_ceremonies"."duration_minutes" <= 1440 and "sprint_ceremonies"."duration_minutes" % 15 = 0)
);
--> statement-breakpoint
ALTER TABLE "holidays" ADD COLUMN "overrides_library_key" text;--> statement-breakpoint
ALTER TABLE "holiday_suppressions" ADD CONSTRAINT "holiday_suppressions_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_attendees" ADD CONSTRAINT "meeting_attendees_meeting_id_meetings_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meetings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_attendees" ADD CONSTRAINT "meeting_attendees_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_overtime" ADD CONSTRAINT "planned_overtime_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprint_ceremonies" ADD CONSTRAINT "sprint_ceremonies_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprint_ceremonies" ADD CONSTRAINT "sprint_ceremonies_iteration_id_iterations_id_fk" FOREIGN KEY ("iteration_id") REFERENCES "public"."iterations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "holiday_suppressions_location_key_unique" ON "holiday_suppressions" USING btree ("location_id","library_source_key");--> statement-breakpoint
CREATE INDEX "holiday_suppressions_location_date_idx" ON "holiday_suppressions" USING btree ("location_id","original_date");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_attendees_unique" ON "meeting_attendees" USING btree ("meeting_id","member_id");--> statement-breakpoint
CREATE INDEX "meeting_attendees_member_idx" ON "meeting_attendees" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "meetings_team_date_idx" ON "meetings" USING btree ("team_id","date");--> statement-breakpoint
CREATE INDEX "milestones_team_date_idx" ON "milestones" USING btree ("team_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "planned_overtime_member_date_unique" ON "planned_overtime" USING btree ("member_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "sprint_ceremonies_daily_unique" ON "sprint_ceremonies" USING btree ("team_id","iteration_id") WHERE "sprint_ceremonies"."is_recurring_daily" = true;--> statement-breakpoint
CREATE INDEX "sprint_ceremonies_team_iter_idx" ON "sprint_ceremonies" USING btree ("team_id","iteration_id","date");--> statement-breakpoint
CREATE INDEX "sprint_ceremonies_iteration_idx" ON "sprint_ceremonies" USING btree ("iteration_id");--> statement-breakpoint
CREATE UNIQUE INDEX "holidays_manual_override_key_unique" ON "holidays" USING btree ("location_id","overrides_library_key") WHERE "holidays"."overrides_library_key" is not null;--> statement-breakpoint
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_override_key_valid" CHECK ("holidays"."overrides_library_key" is null or ("holidays"."source" = 'manual' and length(trim("holidays"."overrides_library_key")) > 0));