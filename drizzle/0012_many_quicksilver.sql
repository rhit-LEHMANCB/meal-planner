CREATE TABLE "saved_meal_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meal_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"food_id" uuid,
	"quantity" numeric(9, 3),
	"unit" text,
	"recipe_id" uuid,
	"servings" integer,
	CONSTRAINT "saved_meal_items_kind" CHECK (("saved_meal_items"."food_id" is not null and "saved_meal_items"."quantity" is not null and "saved_meal_items"."unit" is not null and "saved_meal_items"."recipe_id" is null and "saved_meal_items"."servings" is null) or ("saved_meal_items"."food_id" is null and "saved_meal_items"."quantity" is null and "saved_meal_items"."unit" is null and "saved_meal_items"."recipe_id" is not null and "saved_meal_items"."servings" is not null))
);
--> statement-breakpoint
CREATE TABLE "saved_meals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "saved_meal_items" ADD CONSTRAINT "saved_meal_items_meal_id_saved_meals_id_fk" FOREIGN KEY ("meal_id") REFERENCES "public"."saved_meals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_meal_items" ADD CONSTRAINT "saved_meal_items_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_meal_items" ADD CONSTRAINT "saved_meal_items_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "saved_meal_items_meal_idx" ON "saved_meal_items" USING btree ("meal_id");--> statement-breakpoint
CREATE INDEX "saved_meal_items_food_idx" ON "saved_meal_items" USING btree ("food_id");--> statement-breakpoint
CREATE INDEX "saved_meal_items_recipe_idx" ON "saved_meal_items" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "saved_meals_user_idx" ON "saved_meals" USING btree ("user_id");