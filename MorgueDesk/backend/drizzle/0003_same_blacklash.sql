ALTER TABLE "release_request" ADD COLUMN "days_in_care" integer;--> statement-breakpoint
UPDATE "release_request" AS rr
SET "days_in_care" = GREATEST(1, (rr."completed_at"::date - d."admission_at"::date) + 1)
FROM "deceased" AS d
WHERE rr."deceased_id" = d."id"
  AND rr."status" = 'Completed'
  AND rr."completed_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "deceased" DROP COLUMN "date_of_birth";