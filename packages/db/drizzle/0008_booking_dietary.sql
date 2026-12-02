ALTER TABLE "bookings" ADD COLUMN "dietary" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "dietary_other" text DEFAULT '' NOT NULL;