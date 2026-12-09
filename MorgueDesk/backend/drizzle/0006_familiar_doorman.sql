ALTER TABLE "release_request" ALTER COLUMN "identification" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "storage_assignment" ALTER COLUMN "space_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "storage_assignment" ADD COLUMN "category" text;--> statement-breakpoint
UPDATE "storage_assignment" AS sa
SET "category" = CASE
  WHEN upper(space."category") = 'VIP' THEN 'VIP'
  ELSE 'Standard'
END
FROM "storage_space" AS space
WHERE sa."space_id" = space."id";--> statement-breakpoint
UPDATE "storage_assignment" SET "category" = 'Standard' WHERE "category" IS NULL;--> statement-breakpoint
ALTER TABLE "storage_assignment" ALTER COLUMN "category" SET NOT NULL;