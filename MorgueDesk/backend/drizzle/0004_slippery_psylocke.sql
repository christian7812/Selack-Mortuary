CREATE TABLE "login_slide" (
	"id" serial PRIMARY KEY NOT NULL,
	"image_path" text NOT NULL,
	"alt_text" text NOT NULL,
	"label" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "login_slide_active_order_idx" ON "login_slide" USING btree ("active","sort_order");--> statement-breakpoint
INSERT INTO "login_slide" ("image_path", "alt_text", "label", "title", "description", "sort_order") VALUES
	('/login/covered-care.svg', 'Illustration of a fully covered person on a clean mortuary trolley in a calm care room.', 'CARE WITH DIGNITY', 'Respect at every step', 'A calm, clean environment for careful and dignified care.', 1),
	('/login/remembrance.svg', 'Illustration of flowers and a candle arranged as a quiet memorial.', 'A MOMENT OF REMEMBRANCE', 'A place for reflection', 'Thoughtful spaces that honor each life and support families.', 2),
	('/login/care-suite.svg', 'Illustration of a clean, organized mortuary care suite.', 'OUR FACILITY', 'Carefully maintained', 'A trusted team and well-managed spaces, working together.', 3);