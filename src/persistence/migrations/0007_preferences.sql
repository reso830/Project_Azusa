CREATE TABLE "member_preferences" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text DEFAULT 'local:sm' NOT NULL,
	"updated_by" text DEFAULT 'local:sm' NOT NULL,
	"member_id" text NOT NULL,
	"home_time_zone" text NOT NULL,
	"additional_time_zones" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"week_starts_on" text DEFAULT 'monday' NOT NULL,
	"startup_screen" text DEFAULT 'capacity' NOT NULL,
	"default_team_id" text,
	CONSTRAINT "member_preferences_home_time_zone_valid" CHECK (length(trim("member_preferences"."home_time_zone")) > 0),
	CONSTRAINT "member_preferences_additional_time_zones_valid" CHECK (case when jsonb_typeof("member_preferences"."additional_time_zones") = 'array' then jsonb_array_length("member_preferences"."additional_time_zones") <= 2 else false end),
	CONSTRAINT "member_preferences_week_starts_on_valid" CHECK ("member_preferences"."week_starts_on" in ('monday', 'sunday')),
	CONSTRAINT "member_preferences_startup_screen_valid" CHECK (length(trim("member_preferences"."startup_screen")) > 0)
);
--> statement-breakpoint
ALTER TABLE "member_preferences" ADD CONSTRAINT "member_preferences_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_preferences" ADD CONSTRAINT "member_preferences_default_team_id_teams_id_fk" FOREIGN KEY ("default_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_preferences_member_id_unique" ON "member_preferences" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "member_preferences_default_team_id_idx" ON "member_preferences" USING btree ("default_team_id");