# Project notes

Meal planning app: AI recipe import, a weekly plan with leftovers, grocery lists and calorie tracking. Hobby project.

## Stack

- SvelteKit 2 (Svelte 5 runes) with `adapter-node`, Tailwind 4. `adapter-node` 6 needs SvelteKit 3, so upgrade both together; App Hosting runs a plain Node server, so there is no hosting-wrapper constraint any more. Path alias is `$lib`. Public config uses `$env/static/public`. Secrets use `$env/dynamic/private` and are read lazily (`getDb()`, `getAdminAuth()`), because they only exist at runtime on App Hosting.
- Firebase App Hosting (Cloud Run, built from GitHub on push to `production`) for SSR, and Firebase Auth for sign-in only. Config is in `apphosting.yaml` and `firebase.json`.
- Neon Postgres through Drizzle. Schema in `src/lib/server/db/schema.ts`. Every user-data row has a `user_id` (the Firebase uid) and every query must filter by it. There are no database security rules.
- Anthropic API for recipe parsing, food matching and reading food labels (`src/lib/server/ai`). The model parses, chooses among candidate foods the server offers, and estimates weights in grams (always marked as estimates). Calorie and macro numbers come from the `foods` table, never from the model. One exception: a label read may copy numbers printed on a US Nutrition Facts label into the food form, where the user reviews them before saving. The model never estimates or fills in a nutrient value.

## Rules

- Packages the server imports belong in `dependencies`, not `devDependencies`. App Hosting prunes `devDependencies` from the runtime image. `npm run check:server` (run after `npm run build`) catches misses.
- Keep unit conversion, grocery aggregation and nutrition math as pure functions in `src/lib/domain` with Vitest specs. Leftover meals must never add to the grocery list.
- Snapshot macros onto `food_log` rows at log time.
- Use the Neon pooled connection string.

## Design

Mockups: https://claude.ai/artifact/LZ2eJMT726E4PtF5XzNMd5 (weekly plan, import review, nutrition, phone grocery list). Palette tokens are in `src/routes/layout.css`.

## Branches

`develop` deploys to the dev site, `production` to prod. Work on feature branches and merge to `develop` first.

## Auth and recipes

- Access is gated twice: `/api/session` refuses to start a session unless the email is allowlisted and verified, and `hooks.server.ts` re-checks both on every request (so removing an email takes effect immediately). Public routes are `/signin`, `/signup`, `/reset` and `/api/*` (`src/lib/domain/paths.ts`).
- Accounts are created only by the sign-up server action after the allowlist check. Keep "Enable create (sign-up)" off in the Firebase console.
- Routes get the user from `requireUserId(locals)` and talk to recipes only through `getRecipeStore()` (`src/lib/server/recipes.ts`), whose methods all take the owner id. Someone else's recipe must look exactly like a missing one (404). Never query the recipe tables from a route directly.
- Ingredients are structured rows (amount, unit, name, note) edited with `IngredientRows.svelte` on the add, edit and import review forms; steps are free text, one per line. `raw_text` is the display line: kept as written while a row is untouched, rebuilt from the fields once edited. `match_status` is `parsed`, `check` or `skipped`, always computed on the server (`ingredientStatus` in `src/lib/domain/ingredient-line.ts`). Rows saved before structured rows are `unparsed` with a null `name`; the edit form pre-fills them with the line parser and they convert when saved.

## Plan and leftovers

- `/plan?week=<Monday>` is a Mon–Sun week of breakfast, lunch, dinner and snack slots; a slot holds several `planned_meals`. Week math, slot order, eat-by (cook + 4 days) and batch state are pure functions in `src/lib/domain/plan.ts`, and form parsing is in `plan-form.ts`.
- Entry kind comes from the columns, with no enum:
  - **cook:** `recipe_id`, not leftover; its batch has `cook_meal_id` = the meal; `servings` = eaten; the batch's `servings_cooked` = cooked.
  - **leftover:** `is_leftover`, `leftover_batch_id`, `recipe_id` = the batch's recipe; `servings` = drawn.
  - **food:** `food_id`, `quantity`, `unit` (`g` or one of the food's `food_units`).
- `leftover_batches.servings_remaining` is the batch's **free** servings (spare minus drawn). Change it only with a single SQL statement whose WHERE re-checks it (see `src/lib/server/plan.ts`), never read-then-write, so concurrent draws cannot over-plan a batch.
- Routes use `getPlanStore()` and `getFoodStore()` (owner id on every method). `planned_meals` has no `user_id`: filter through `meal_plans.user_id`. Foods are visible when `user_id` is the user's or null (shared).
- Recipe delete (`RecipeStore.remove`) is the one place outside the plan store that writes plan tables: it removes the recipe's planned meals and batches in the same batch, and clears `food_log.recipe_id` on log entries of it (they keep their numbers).
- Names can be one very long word: text that shows a name wraps with `break-words` (plus `min-w-0` on a flex child), checked for each page that shows names in `src/routes/long-names.svelte.spec.ts` (add new ones there). The week grid's columns are too narrow for that, since it would split "Strawberries", so `SlotEntry` breaks only the words `wordParts` (`src/lib/domain/long-words.ts`) marks as too long.
- Food search is `GET /plan/foods?q=`, deliberately not under `/api/*`, which is public.

## Grocery list

- `/grocery?week=<Monday>` is rebuilt from the plan on every load and never stored. Sources: each cook's ingredients scaled by the batch's `servings_cooked / recipes.servings`, and each food entry in its planned amount and unit. Leftovers are never loaded, so they add nothing.
- Items merge by `nameKey` (lowercase, collapsed spaces; no plural matching) and amounts add per normalized unit; different units show side by side. Merging, rounding (count units round up), ticks and aisles are pure: `grocery.ts`, `grocery-view.ts`, `aisles.ts` in `src/lib/domain`. Ingredients can be linked to foods (for nutrition), but the grocery list still merges by name and uses no grams or `foods` macros.
- Stored state only, through `getGroceryStore()` (`src/lib/server/grocery.ts`, owner id on every method; lists are owned through `grocery_lists.plan_id → meal_plans.user_id`):
  - a tick is a `grocery_items` row with `item_key` and `ticked_amount` (the amounts when ticked, computed on the server). An item that needs more than its tick covers shows unticked with "More needed since you ticked it".
  - extra items are `grocery_items` rows with `is_extra` (max 100 per week, checked in the insert statement).
  - `grocery_aisle_choices` remembers a user's aisle per name key across weeks.
- Grocery forms post to `?week=<Monday>&/name` (a bare `?/name` drops the week, so a no-JS submit would reload the wrong week) and also send a hidden `week` field; `tick` and `add`, the actions that write to a week, refuse it unless it is a Monday.
- `pantry_items`, `grocery_items.food_id`, `aisle` and `for_meals` are unused for now.

## Nutrition

- Shared foods are USDA FoodData Central SR Legacy (7,793 foods, `source = 'usda'`, `source_id` = FDC id, unique on `(source, source_id)`), with household portions as `food_units`. They arrive through the generated data migration `drizzle/0006_usda_sr_legacy.sql`; regenerate with `scripts/usda/build-seed.ts` (see `scripts/usda/README.md`), never by hand.
- Food search (`FoodStore.search`, shared by manual search, recipe suggestions and AI candidates) is one query for a pool of at most 150 candidates, ranked in code by the pure `src/lib/domain/food-search.ts`. Descriptor words ("kosher", "ground", "fresh") are optional; every other word must appear (singular or plural). Ranking: own foods first, then a common ingredient's plain USDA food from `COMMON_FOODS`, then by how much of the name's leading part ("Milk" in "Milk, whole"; "coriander seed" in "Spices, coriander seed") the query covers, then fewer extra words, processed or branded forms, and shorter names. Suggestions and AI candidates pass `partial` and may fall back to foods with some of the words, ranked after every full match (own or shared); words such as "blend", "spice" and "seasoning" never make such a match, and a spice blend matches only seasoning mixes; manual search never does, so "No foods match" still offers to create the food. Add a row to the common-ingredients table in `food-search.spec.ts` with any ranking change.
- Ingredient rows link to a food with `recipe_ingredients.food_id` and may carry `grams` for an amount that does not convert. The add and edit forms (`IngredientRows` with `nutrition`) suggest a food per unlinked row via `GET /recipes/food-suggestions` (signed in, max 50 names); nothing is linked until the user accepts and saves. The import review also arrives with AI matches (see Recipe import). `RecipeStore.foodErrors` refuses foods the user cannot see, and saves drop such links anyway.
- All math is pure in `src/lib/domain/nutrition.ts`: weight = weight unit, else a weight written in the note (`written-weight.ts`: "15 oz", per item for cans and other containers), else a named size ("large eggs"), else the food's unit (no unit = `each`, else the one-item unit the name ends with: "6 flour tortillas" → `tortilla`, not for large or measured sizes), else a volume worked out from the food's closest volume (`units.ts`), else the row's grams; grams the user typed beat a written weight, AI estimates do not. `offeredUnits` adds tsp, tbsp, cup and ml to the unit choices of any food with a volume unit; recipe per serving = linked rows / servings, partial when any named row has no food or weight; cook = eaten × per serving, leftover = drawn × per serving, food entry = grams × per 100 g. Planned numbers are always live; only `food_log` rows are snapshotted (with `logged_at` for order).
- `getNutritionStore()` (`src/lib/server/nutrition.ts`, owner id on every method) computes planned nutrition for entries from the plan store, and reads and writes the log and `nutrition_goals` (defaults 2000 / 140 / 230 / 70 when no row). `/nutrition?week=<Monday>` and the plan's day totals use it; nutrition forms post to `?week=<Monday>&/name` like the grocery page.

## My foods

- `/foods` lists the user's own foods; `/foods/[id]` shows any visible food with a Nutrition Facts panel (shared USDA foods read-only with "Copy to my foods"); `/foods/new` and `/foods/[id]/edit` use `FoodFields.svelte`, which also appears in the plan Add dialog's create section and in `NewFoodDialog.svelte` (recipe food search, quick log; posts to `POST /foods/quick`, under `/foods`, not `/api/*`). The dialog is moved to `<body>` because it opens inside the recipe form.
- One registry drives the extra label nutrients: `src/lib/domain/nutrients.ts` (`EXTRA_NUTRIENTS`: saturated and trans fat, cholesterol, sodium, fiber, sugars, added sugars, vitamin D, calcium, iron, potassium). The columns on `foods` (per 100 g) and `food_log` (per entry) are written out by hand in `schema.ts`, and `schema.spec.ts` checks they match. Null means unknown, never 0.
- `food-form.ts` parses the form: per serving (like a label) or per 100 g, stored per 100 g; the four core values are required, extras optional; parts may not exceed their totals; units are normalised (`canonicalUnit`), unique, not a weight unit, and the serving name becomes a unit weighing one of it: "1 bar" → `bar`; "2/3 cup" at 55 g → `cup` at 82.5 g; "2 cookies" → `cookie`. `serving_name` keeps an amount other than 1 ("2/3 cup"); show it with `servingLabel`. Foods saved before this keep the unit weight they had; an older unit named after the whole serving ("½ cup") always weighs the serving size (`isWholeNameUnit`).
- Math carries extras in `Macros.extras` (`ExtraTotals`): a nutrient is absent when no counted food knows it and `partial` when some do not. Log entries snapshot every extra. The Nutrition page shows today's and the weekly average extras; goals stay calories and macros.
- `FoodStore` (owner id on every method): `listOwn`, `getFull`, `create` (food plus units in one batch), `update` (fields plus units replaced in one batch), `usage`, `remove` and `copy`. `remove` is one batch: recipe rows lose the link (amounts and grams kept), planned food entries go, log entries keep their numbers, pantry rows, units and the food go. Shared foods and other users' foods are not found for update, remove and the edit page.
- USDA extras come from `drizzle/0010_usda_sr_legacy_extras.sql` (UPDATEs by FDC id), generated with `scripts/usda/build-seed.ts --extras`. SR Legacy has no added sugars.

## Saved meals

- `/meals` (list), `/meals/new` and `/meals/[id]` (edit and delete) manage named sets of foods (amount and unit) and own recipes (whole servings), called "My meals" in the UI. Tables `saved_meals` (owner) and `saved_meal_items`; an item's food or recipe takes the item with it when deleted (`ON DELETE CASCADE`). Limits are in `MEAL_LIMITS` (30 items, 100 meals).
- A saved meal is a template: using it copies its items into ordinary `planned_meals` or `food_log` rows, and nothing points back to it. The grocery list, nutrition and leftovers need no knowledge of meals.
- `getMealStore()` (`src/lib/server/meals.ts`, owner id on every method) is the only code that writes the tables. Every save checks that foods are visible, units are offered and recipes are the user's. Calories come from `NutritionStore.mealOptions`, never stored.
- `PlanStore.addMeal` writes every item in one `db.batch`, or none. `resolveMeal` (`src/lib/domain/meals.ts`, pure) picks leftovers: one batch cooked before the slot, not past its eat-by that day, with enough free servings for the whole item, soonest eat-by first, else a cook with nothing spare. Each draw is followed by `requireEntry`, which divides by zero when the draw found too few servings, so the batch rolls back and the choice is made again.
- `NutritionStore.logMeal` logs one entry per item in one insert and never touches leftovers. A refusal names the item (`src/lib/server/meal-refusals.ts`).
- "Save as meal" on a plan slot posts only the date, slot and name; the server reads the slot's entries (a cook counts as servings eaten).

## Label photos

- `/foods/new` (only there) has "Fill from a label photo": the `read` action returns food form values and notices, and saves nothing; `save` validates like any typed food. The panel (`LabelPhotoPanel.svelte`) sends the food form's typed values along, so a failed read returns them and a typed name is kept.
- `src/lib/server/ai/label-reader.ts` runs the read: photo checks, spacing, daily limit, model, refund. The model (`label-extract.ts`) only transcribes, and `salvageLabel` drops any number it marked as unsure. Every rule is pure code in `src/lib/domain/label-import.ts`: US labels only, 1 mL counts as 1 g when no grams are printed (with a notice), "less than", %DV-only and unreadable values stay blank, and a notice when calories do not fit the macros.
- Limit: 20 reads per user per UTC day (`import_usage.label_count` / `label_day`, `reserveLabel`), apart from AI imports and matching. The 10 s spacing is shared with recipe import.
- Photo checks (`ai/photo.ts`), the model client, retry and error handling (`ai/model.ts`) and `PhotoInput.svelte` are shared with recipe import. Label photos are never stored or logged.

## Recipe import

- `/recipes/import` imports from a link, pasted text or a photo and ends on a review form; nothing is saved until "Save to recipe shelf" (the `save` action, which validates like any recipe form). The draft is not stored anywhere.
- Links: `src/lib/server/ai/safe-fetch.ts` reaches only public addresses (checked on every redirect, max 3, and the socket connects to the vetted address), ports 80/443, 10 s, 2 MB, HTML only. A page with schema.org Recipe data is mapped in code with no model call; otherwise its text (max 30,000 chars) goes to the model. Unreadable pages fall back to pasted text with the link kept.
- Limits (`src/lib/server/import-usage.ts`, table `import_usage`, one row per user): 20 AI imports per user per UTC day, 10 s between imports, pasted text max 20,000 chars, photos max 5 MB together (shrunk to 1600 px in the browser; `BODY_SIZE_LIMIT=6M` in `apphosting.yaml`). A reserved AI import is refunded only if the request never reached the model.
- Photos are sniffed by their bytes (JPEG, PNG, WebP), sent to the model and never stored or logged. A recipe photo import takes 1 to 4 photos of one recipe (`RecipePhotosInput.svelte`, 5 MB together) in one model request (asked again only when just a title comes back), counted as one AI import.
- The review warns when most ingredients have no amount (`amountsMissing`). Nutrition printed in the source is copied by the model only to compare with the preview; it is never saved or used in math.
- The model (`claude-haiku-5-5`) tools for recipes and food matching are strict (`strictTool` in `ai/model.ts`: no number limits, at most 16 nullable fields, so the label tool is not), because without it the model sometimes left out the ingredient list. Its output is salvaged field by field (`salvageRecipe`); a title with neither ingredients nor steps is asked for once more; missing servings stay blank, never guessed.
- AI food matching (`src/lib/server/ai/food-match.ts`) runs after every successful import, structured links included, and on the edit form's "Match with AI" (`POST /recipes/food-match`, not under `/api/*`). The server searches up to 8 candidates per row (first 100 rows) and the model answers with per-request keys (`r3c1`), so only offered foods can be linked. When a row is a bare count, its name is exactly a `COMMON_FOODS` key and that plain food can weigh it, shared foods that cannot are not offered (`offerForRow`), unless the row has any word outside `HARMLESS_WORDS` (cuts and uses), since it may ask for a form, part or variety. `applyMatches` (`src/lib/domain/food-match.ts`) sets a food only on unlinked, uncleared rows and keeps a weight estimate (0 < g ≤ 5000) only where the amount does not convert; oil, salt and pepper with no amount and no estimate get a small default (`stapleGrams`). Estimates are stored as `recipe_ingredients.grams_source = 'ai'` and shown as "AI estimate" until the user edits them; the recipe page counts them. The review is `RecipeForm` with `nutrition` and `preview` (per-serving preview in the browser from `foodNutrition`).
- Matching has its own cap: 50 runs per user per UTC day (`import_usage.match_count` / `match_day`, `reserveMatch`), separate from the 20 AI imports, and shares the 10 s spacing. Over the cap or on any AI failure the import still reaches the review without matches.
- Integration tests (`recipes.integration.spec.ts`) run when `TEST_DATABASE_URL` points at the Neon `dev` branch and are skipped otherwise. They clean up their own rows.
- Drizzle prints a bare column name in single-table queries, so a correlated subquery must write the outer table's name out by hand.

## Database notes

- The Neon HTTP driver (`drizzle-orm/neon-http`) has no interactive transactions. Use `db.batch([...])` for multi-step writes, or switch to the WebSocket `Pool` driver if a flow needs real transactions (for example drawing down leftover servings while inserting a planned meal).

## Deployment

Two deployed sites in one Firebase project: production (`meal-planner`, branch `production`) and dev (`meal-planner-dev`, branch `develop`). Both are Firebase App Hosting backends built from this repo.

- Firebase project id: `lehman-meals`
- Neon: project `plain-wind-36684347` (org `org-green-unit-56216445`), branch `production`. `neon.ts` is the Neon config; `neon env pull` refreshes `.env`.
- `DATABASE_URL` is the pooled string the app uses; `DATABASE_URL_UNPOOLED` is the direct one drizzle-kit uses for migrations.
- Neon branches: `production` (default, the real database) and `dev` (a child of production with no expiry, for rehearsing migrations and running integration tests). Reset `dev` from production with `neon branches reset dev --parent --project-id plain-wind-36684347` when it drifts. `neon.ts` gives other new branches a 7 day TTL.
- `npm run db:smoke` proves the connection with a write, read and delete.
- `ALLOWED_EMAILS` is a comma-separated list of the emails allowed to sign up and sign in (case-insensitive). Only people on it get an account or a session; edit it with `firebase apphosting:secrets:set ALLOWED_EMAILS` and roll out again.
- `/api/health` returns `{"db":"ok"}` when the database is reachable.
- Dev site: App Hosting backend `meal-planner-dev` (live branch `develop`, environment name `dev`, config in `apphosting.dev.yaml`) at https://meal-planner-dev--lehman-meals.us-east5.hosted.app. It uses the Neon `dev` branch (secret `DATABASE_URL_DEV`) and its own allowlist (secret `ALLOWED_EMAILS_DEV`: the owner plus the two QA accounts). The QA accounts are not on the production allowlist. Firebase Auth is one project for both sites. Never point QA or tests at production.
- App Hosting backend id: `meal-planner`, live branch `production`. Secrets (`DATABASE_URL`, `ANTHROPIC_API_KEY`, `FB_CLIENT_EMAIL`, `FB_PRIVATE_KEY`, `ALLOWED_EMAILS`) live in Cloud Secret Manager (`firebase apphosting:secrets:set <NAME>`), not in GitHub. There is no deploy GitHub Action: App Hosting builds and rolls out itself. GitHub Actions only runs `CI` and the OpenSpec archive.
- QA: `npm run test:qa` runs `tests/qa` (Playwright, project `qa`) against the dev site, or any URL in `QA_BASE_URL`. Credentials come from the gitignored `.env.qa`; recreate or reset the two verified QA accounts with `node scripts/create-qa-users.mjs you@example.com` (needs Node 24 and the Admin credentials in `.env`). QA recipes are named `qa-*` and the suite cleans them up. Every page sets `data-hydrated` on `<html>`; tests wait for it before typing, because typing into a server-rendered form before hydration is overwritten. `tests/qa/ai-recipe-import/recipe-import.spec.ts` spends paid AI imports (about seven per run) and only runs with `QA_AI_IMPORTS=1`; set `QA_SCREENSHOTS` to save its screenshots somewhere other than `test-results/`.

## Migrations

Schema changes: edit `schema.ts`, run `npm run db:generate`, commit the new files under `drizzle/`. Never edit an applied migration.

- Merging to `develop` runs `.github/workflows/migrate.yml` against the Neon `dev` branch. Merging to `production` runs it against production. Each GitHub environment (`develop`, `production`) holds its own `DATABASE_URL_UNPOOLED` secret (the direct connection).
- Migrations must be additive. App Hosting starts rolling out new code on the same push, so for a few minutes old code runs on the new schema. `npm run check:migrations` (also in CI) rejects drops, renames, type changes, `SET NOT NULL`, and `NOT NULL` columns without a default. To remove something, stop using it in one change and drop it in a later one, with `-- allow-destructive: <reason>` as the first line of that migration file.
- Because changes flow develop then production, every migration has already run on `dev` before it reaches production.
- Run one locally against dev: `DATABASE_URL_UNPOOLED=$(neon connection-string dev --project-id plain-wind-36684347) npx drizzle-kit migrate`.

## Process

OpenSpec and the `dev-lifecycle` skill are set up as in the property app: `openspec/` holds specs and changes, `.claude/skills` the workflows, `.claude/commands/opsx` the slash commands. `dev-lifecycle` needs a Playwright `qa` project and dev QA accounts (`.env.qa`, gitignored) before its QA stage can run.
