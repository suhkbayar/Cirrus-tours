CREATE TYPE "public"."difficulty" AS ENUM('easy', 'moderate', 'challenging');--> statement-breakpoint
CREATE TYPE "public"."season" AS ENUM('spring', 'summer', 'autumn', 'winter');--> statement-breakpoint
CREATE TYPE "public"."tour_region" AS ENUM('gobi', 'altai', 'khuvsgul', 'central');--> statement-breakpoint
CREATE TYPE "public"."tour_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "departures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tour_id" uuid NOT NULL,
	"start_date" date NOT NULL,
	"capacity" integer NOT NULL,
	"seats_taken" integer DEFAULT 0 NOT NULL,
	"price_cents" integer NOT NULL,
	"note_en" text,
	"note_mn" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "departures_capacity_check" CHECK ("departures"."capacity" > 0),
	CONSTRAINT "departures_seats_taken_check" CHECK ("departures"."seats_taken" between 0 and "departures"."capacity"),
	CONSTRAINT "departures_price_cents_check" CHECK ("departures"."price_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "gear_items" (
	"id" text PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_mn" text,
	"why_en" text NOT NULL,
	"why_mn" text,
	"price_cents" integer NOT NULL,
	"photo_url" text NOT NULL,
	"merch" boolean DEFAULT false NOT NULL,
	"essential" boolean DEFAULT false NOT NULL,
	"regions" "tour_region"[],
	"seasons" "season"[],
	"interests" text[],
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gear_items_price_cents_check" CHECK ("gear_items"."price_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tour_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tour_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"days_label_en" text NOT NULL,
	"days_label_mn" text,
	"title_en" text NOT NULL,
	"title_mn" text,
	"description_en" text NOT NULL,
	"description_mn" text,
	"place_en" text NOT NULL,
	"place_mn" text,
	"overnight_en" text,
	"overnight_mn" text,
	"drive_en" text,
	"drive_mn" text,
	"meals" text[] DEFAULT '{}' NOT NULL,
	"photo_id" uuid,
	CONSTRAINT "tour_days_meals_check" CHECK ("tour_days"."meals" <@ array['breakfast', 'lunch', 'dinner']::text[])
);
--> statement-breakpoint
CREATE TABLE "tour_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tour_id" uuid NOT NULL,
	"url" text NOT NULL,
	"alt_en" text NOT NULL,
	"alt_mn" text,
	"width" integer,
	"height" integer,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tours" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"status" "tour_status" DEFAULT 'draft' NOT NULL,
	"region" "tour_region" NOT NULL,
	"days" integer NOT NULL,
	"seasons" "season"[] NOT NULL,
	"difficulty" "difficulty",
	"max_group" integer,
	"name_en" text NOT NULL,
	"name_mn" text,
	"type_en" text NOT NULL,
	"type_mn" text,
	"timing_en" text NOT NULL,
	"timing_mn" text,
	"introduction_en" text NOT NULL,
	"introduction_mn" text,
	"price_from_cents" integer,
	"inclusions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "tours_slug_unique" UNIQUE("slug"),
	CONSTRAINT "tours_days_check" CHECK ("tours"."days" > 0),
	CONSTRAINT "tours_max_group_check" CHECK ("tours"."max_group" > 0),
	CONSTRAINT "tours_price_from_cents_check" CHECK ("tours"."price_from_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "departures" ADD CONSTRAINT "departures_tour_id_tours_id_fk" FOREIGN KEY ("tour_id") REFERENCES "public"."tours"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_days" ADD CONSTRAINT "tour_days_tour_id_tours_id_fk" FOREIGN KEY ("tour_id") REFERENCES "public"."tours"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_days" ADD CONSTRAINT "tour_days_photo_id_tour_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."tour_photos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_photos" ADD CONSTRAINT "tour_photos_tour_id_tours_id_fk" FOREIGN KEY ("tour_id") REFERENCES "public"."tours"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "departures_tour_id_start_date_idx" ON "departures" USING btree ("tour_id","start_date");--> statement-breakpoint
CREATE INDEX "gear_items_active_sort_order_idx" ON "gear_items" USING btree ("active","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "tour_days_tour_id_position_idx" ON "tour_days" USING btree ("tour_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "tour_photos_tour_id_position_idx" ON "tour_photos" USING btree ("tour_id","position");--> statement-breakpoint
CREATE INDEX "tours_status_sort_order_idx" ON "tours" USING btree ("status","sort_order");