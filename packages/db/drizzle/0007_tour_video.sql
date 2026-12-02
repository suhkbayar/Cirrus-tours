ALTER TABLE "tours" ADD COLUMN "featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tours" ADD COLUMN "video" jsonb;--> statement-breakpoint
-- The four tours the home page carousel showed before this column existed, with the clips in apps/web/public/tour-videos.
UPDATE "tours" SET "featured" = true, "video" = jsonb_build_object('url', '/tour-videos/' || v.name || '.mp4', 'smallUrl', '/tour-videos/' || v.name || '-small.mp4', 'posterUrl', '/tour-videos/' || v.name || '.jpg', 'posterSmallUrl', '/tour-videos/' || v.name || '-small.jpg') FROM (VALUES ('gobi-desert-odyssey', 'gobi'), ('altai-eagle-country', 'altai'), ('khuvsgul-lake-escape', 'khuvsgul'), ('khuvsgul-ice-caves', 'ice')) AS v(slug, name) WHERE "tours"."slug" = v.slug AND "tours"."video" IS NULL;
