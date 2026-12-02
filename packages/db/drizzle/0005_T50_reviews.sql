CREATE TYPE "public"."review_status" AS ENUM('pending', 'approved', 'hidden');--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tour_id" uuid,
	"name" text NOT NULL,
	"country_code" char(2),
	"rating" integer NOT NULL,
	"text" text NOT NULL,
	"trip_month" text,
	"email" text,
	"status" "review_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"moderated_at" timestamp with time zone,
	"moderated_by" text,
	CONSTRAINT "reviews_rating_check" CHECK ("reviews"."rating" between 1 and 5),
	CONSTRAINT "reviews_name_check" CHECK (char_length("reviews"."name") between 1 and 80),
	CONSTRAINT "reviews_text_check" CHECK (char_length("reviews"."text") between 20 and 2000),
	CONSTRAINT "reviews_country_code_check" CHECK ("reviews"."country_code" is null or "reviews"."country_code" ~ '^[A-Z]{2}$'),
	CONSTRAINT "reviews_trip_month_check" CHECK ("reviews"."trip_month" is null or "reviews"."trip_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_tour_id_tours_id_fk" FOREIGN KEY ("tour_id") REFERENCES "public"."tours"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reviews_tour_status_created_idx" ON "reviews" USING btree ("tour_id","status","created_at" DESC NULLS LAST);