ALTER TABLE "import_usage" ADD COLUMN "label_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "import_usage" ADD COLUMN "label_day" date;