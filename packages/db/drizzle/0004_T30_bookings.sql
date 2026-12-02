CREATE TYPE "public"."booking_status" AS ENUM('new', 'contacted', 'confirmed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."contact_channel" AS ENUM('email', 'whatsapp', 'phone');--> statement-breakpoint
CREATE TYPE "public"."trip_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"status" "booking_status" DEFAULT 'new' NOT NULL,
	"direction" "trip_direction" NOT NULL,
	"tour_id" uuid,
	"tour_name" text,
	"departure_id" uuid,
	"destination" text,
	"date_from" date,
	"date_to" date,
	"dates_flexible" boolean NOT NULL,
	"adults" integer NOT NULL,
	"children" integer DEFAULT 0 NOT NULL,
	"interests" text[] DEFAULT '{}' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"gift" boolean DEFAULT false NOT NULL,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"contact_phone" text,
	"preferred_channel" "contact_channel" DEFAULT 'email' NOT NULL,
	"gear" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"staff_notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status_changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status_changed_by" text,
	CONSTRAINT "bookings_code_unique" UNIQUE("code"),
	CONSTRAINT "bookings_adults_check" CHECK ("bookings"."adults" between 1 and 50),
	CONSTRAINT "bookings_children_check" CHECK ("bookings"."children" between 0 and 50),
	CONSTRAINT "bookings_outbound_destination_check" CHECK ("bookings"."direction" <> 'outbound' or "bookings"."destination" is not null),
	CONSTRAINT "bookings_dates_order_check" CHECK ("bookings"."date_to" >= "bookings"."date_from"),
	CONSTRAINT "bookings_dates_required_check" CHECK ("bookings"."dates_flexible" or "bookings"."date_from" is not null)
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tour_id_tours_id_fk" FOREIGN KEY ("tour_id") REFERENCES "public"."tours"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_departure_id_departures_id_fk" FOREIGN KEY ("departure_id") REFERENCES "public"."departures"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_status_created_at_idx" ON "bookings" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "bookings_tour_id_idx" ON "bookings" USING btree ("tour_id");--> statement-breakpoint
CREATE INDEX "bookings_departure_id_idx" ON "bookings" USING btree ("departure_id");