## Context

See proposal.md and the delta specs. Current state on `develop`:

- **Foods:**
  - `foods` has four per-100 g numeric columns. Custom foods are created only by the plan's `addFood` with `newFood`, using `customFoodRow`.
  - `food_units` holds USDA portions, and custom foods have no units.
  - `FoodStore` searches, gets, `getMany` and `nutritionFor` (four numbers plus unit grams), and creates foods.
- **Nutrition math:** pure, over `Macros { kcal, proteinG, carbsG, fatG }`. Recipe, entry and day totals carry a `partial` flag for missing foods or weights, not for missing nutrients.
- **Food log:** `food_log` snapshots the four numbers.
- **USDA seed:** `scripts/usda/build-seed.ts` and `src/lib/domain/usda-seed.ts` generate migration 0006, which has the four nutrients and the portions.

## Goals / Non-Goals

**Goals:**
- one nutrient registry that drives the columns, the form, the math, the panel and the seed;
- unknown is always distinct from 0;
- a delete is one atomic batch;
- no change to how the four core numbers behave.

**Non-Goals:** % Daily Value; goals for the extras; per-user nutrient preferences; editing shared foods.

## Decisions

### 1. Nutrient registry

`src/lib/domain/nutrients.ts` exports `EXTRA_NUTRIENTS`, an ordered list in panel order. Each entry has:
- `key`, `label`, and `unit` (`g`, `mg` or `µg`);
- `column`, the snake_case column name;
- `usdaId`: 1258, 1257, 1253, 1093, 1079, 2000, 1235, 1114, 1087, 1089, 1092;
- `max100`, the per-100 g bound;
- `parent`: saturated and trans fat → fat, sugars and fiber → carbs, added sugars → sugars.

`ExtraKey` is the union of the keys, and `Extras` is `Partial<Record<ExtraKey, number | null>>`, where null or missing means unknown.

- **Schema:** the eleven columns and the matching `food_log` columns are written out in `schema.ts` by hand, because Drizzle needs static columns. A spec asserts that the schema has a column for every registry entry, so the two cannot drift.

### 2. Math with unknowns

- **Types:** `FoodNutrition` gains `extras: Extras` (per 100 g). `Macros` gains an optional `extras?: ExtraTotals`, where `ExtraTotals = Partial<Record<ExtraKey, { value: number; partial: boolean }>>`.
  - A key is missing from `ExtraTotals` when no contributor knew it.
  - `partial` is true when at least one contributor lacked it while another had it. If none knew it, the key is simply absent.
- **Functions:** `macrosForGrams`, `sumMacros`, `scaleMacros`, `recipeNutrition`, `entryNutrition`, `dayTotals` and `weekAverage` carry extras through. Each contributor that counts (it has a food and grams) adds a known value or marks the key partial.
- **Compatibility:** existing callers that ignore `extras` keep working. The core four are unchanged, and so are the existing specs.

### 3. Storage

- **Schema migration:**
  - `foods`: the 11 nullable `numeric(10,3)` extras, `serving_grams numeric(9,2)` and `serving_name text`;
  - `food_log`: the 11 nullable `numeric(10,3)` extras;
  - all additive.
- **Units:**
  - `FoodStore` replaces a custom food's units in the same batch as its update: delete its rows, then insert the new ones.
  - The serving name, when given, is saved as a unit with `serving_grams`. Typing a unit of the same name conflicts and is refused by the form.
  - Unit names are stored normalised: `normalizeUnit(name) ?? name.toLowerCase()`, so "Tablespoon" saves as `tbsp` and converts like ingredient units.
- **USDA extras:**
  - `build-seed.ts --extras <csv-dir> [file]` writes `drizzle/<n>_usda_sr_legacy_extras.sql`. The file is a series of chunked statements of the form `UPDATE foods SET … FROM (VALUES …) AS v(source_id, …) WHERE foods.source = 'usda' AND foods.source_id = v.source_id`, 500 rows each.
  - Missing values become NULL. Added sugars is never present in SR Legacy, so it stays NULL.
  - The file is deterministic and safe to re-run.
  - `check:migrations` allows UPDATE. This migration must come after the schema one.

### 4. Food form: one parser, one fields component

- **Parser:** `src/lib/domain/food-form.ts` (zod) is pure and has specs.
  - `parseFoodForm(data)` reads the name, `mode` (`serving` or `per100`), `servingGrams`, `servingName`, the four required values, each extra (blank means null), and parallel `unitName` / `unitGrams` lists.
  - It validates ranges per 100 g after conversion against `max100`, checks each part against its parent (on the entered basis), and rejects duplicate units and the unit name "g".
  - It returns `{ name, servingGrams, servingName, per100: Macros & Extras, units }` with field errors.
  - `foodToFormValues(food)` goes the other way and rounds sensibly for editing.
- **Component:** `FoodFields.svelte` renders the fields only:
  - a mode switch;
  - the serving row;
  - the required four;
  - the extras, grouped and collapsible ("More nutrients"), in registry order;
  - the units list with add and remove.
  - With JavaScript it shows a live "per 100 g" line.
  - It is used by `/foods/new`, `/foods/[id]/edit`, the plan Add dialog's create section, and a `NewFoodDialog.svelte` for the recipe food search and the quick log.
- **Endpoint:** `NewFoodDialog` posts JSON to `POST /foods/quick`. The route is signed-in only and under `/foods`, not `/api`. It returns the created food as a search result, with units and nutrition, so the caller links or picks it immediately.
- **Plan create flow:** the plan's `addFood` keeps creating and adding in one batch. Its `newFood` input now comes from `parseFoodForm`.

### 5. Food pages and store

- **Routes:**
  - `/foods?q=`: the user's own foods only, sorted by name, with a search.
  - `/foods/[id]`: any visible food. Shared foods are read-only and have "Copy to my foods", which is the `copy` action.
  - `/foods/[id]/edit`: own foods only. Its `update` action replaces the units.
  - `/foods/[id]`'s `delete` action. The page load includes `usage` counts for the confirmation.
- **`FoodStore` methods** (all take the owner id):
  - `listOwn`, `getFull` (all nutrients, serving and units), `createFull`, `update`, `usage`, `remove`, `copy`.
  - Another user's food or a shared one returns not found from `update`, `remove` and the edit load.
- **`remove` is one `db.batch`:**
  1. clear the food link on the user's recipe rows: `recipe_ingredients.food_id` and `grams_source` become null, and grams are kept;
  2. delete planned meals with this food in the user's plans;
  3. clear `food_log.food_id` on the user's log entries, keeping the snapshot;
  4. delete the user's `pantry_items` rows for the food (the table is unused but has a foreign key);
  5. delete its units;
  6. delete the food.
- **Why the link-clearing steps are safe:** only the owner can link their own food, but every update filters by the owner anyway.

### 6. Panels and pages

- **`NutritionFactsPanel.svelte`:**
  - It takes `Macros` with extras, a basis label ("per serving (60 g)", "per 100 g" or "per recipe serving") and a per-nutrient partial marker.
  - It shows the four core values and every extra present, rounding the way labels do: kcal to whole numbers, grams to one decimal under 10 and whole above, mg to whole numbers.
  - It is used on `/foods/[id]` and the recipe page, where it replaces the four-figure row and keeps the partial and estimated notes.
- **Nutrition page:**
  - A "Today's nutrients" list shows every extra present today, with a partial marker.
  - The weekly average card lists the extras present in the week.
  - Goals are unchanged.
  - `NutritionStore.log` snapshots the extras, and `logsForWeek` reads them back.

## Risks / Trade-offs

- **Partial markers everywhere,** since many foods lack some extras. The marker applies per nutrient, and nutrients no food knows are hidden.
- **Editing units can strand planned entries** that use a removed unit: the entry then has no weight and counts as partial, which the plan already shows. The edit page notes this when a removed unit is in use.
- **The registry and the hand-written columns can drift.** A spec checks every registry `column` exists on both tables.
- **The USDA extras UPDATE runs over 7,793 rows,** about 1 MB of SQL. It runs inside drizzle's migration transaction, chunked, and is rehearsed on Neon `dev` at the develop merge.
- **The release grows (PR #47 again).** That was the user's decision; QA runs the nutrition suites again as regression.

## Migration Plan

1. Schema migration: the extras columns, serving columns and log columns.
2. Data migration: the USDA extras UPDATE, generated.
3. Merging to `develop` runs both on the Neon `dev` branch, and #47 runs them on production. Old code ignores the new columns.
4. Rollback: revert the code. The columns and data are harmless.
