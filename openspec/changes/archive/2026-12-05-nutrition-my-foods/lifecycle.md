# Lifecycle: nutrition-my-foods

- Branch: `feature/my-foods`
- Stage: **complete (archived automatically on 2026-12-05 after the production release `e722437`)**
- Review round: 5 (3 plus 2 approved extra)
- QA cycle: 2 of 3
- Started: 2026-12-01

Request (user, 2026-12-01): "can we also add in the ability to add your own foods and such with nutrition facts". Builds on `nutrition` and `nutrition-import-matching` (both on `develop`, unreleased in PR #47). Named to sort after them so the alphabetical archive workflow archives it last.

## Interview summary

Approved: yes (user confirmed 2026-12-01)

**Goal.** Let a user keep their own foods with full Nutrition Facts, entered like a package label, with their own units. Show the full label for foods and recipes, and the totals on the Nutrition page. Also fixes issue #32 (custom foods can't be edited or deleted).

**Scope.**
- *My foods page (`/foods`, new nav entry):*
  - lists and searches your own foods;
  - add, edit and delete;
  - each food has a page with its Nutrition Facts panel.
  - Shared USDA foods open read-only with a "Copy to my foods" button, which makes an editable copy with the same numbers and units.
  - The plan's Food tab, the recipe food search and the quick log get a "New food" option that opens the same form; it replaces the plan's current small create form.
- *Entry like a label:*
  - a serving size in grams, with an optional serving name ("1 bar");
  - the label's values per serving, converted to and stored per 100 g;
  - a per-100 g mode is also available.
  - Calories, protein, carbs and fat are required. All others are optional, and blank means unknown, not 0.
- *Nutrients:*
  - the existing four;
  - fats and cholesterol: saturated fat (g), trans fat (g), cholesterol (mg);
  - sodium (mg);
  - fiber (g), total sugars (g), added sugars (g);
  - vitamin D (µg), calcium (mg), iron (mg), potassium (mg).
- *Units:* any number of units per food ("1 bar = 40 g", "1 cup = 240 g"), added, edited and removed with the food. They work in the plan, in recipe conversions (no grams needed) and in the log. The label's serving name becomes a unit automatically.
- *USDA extras:* a new generated data migration fills the extras for the 7,793 USDA foods from the SR Legacy file where USDA publishes them. SR Legacy has no added sugars, so that stays empty.
- *Where extras show:*
  - Food pages and the recipe page show a per-serving Nutrition Facts panel.
  - The Nutrition page shows today's and the week's totals for every nutrient.
  - A total is marked partial when any counted food lacks that nutrient.
  - Goals stay for calories and macros only.
  - Log entries snapshot all nutrients when logged.
- *Delete:* the confirmation says where the food is used (recipe rows, planned food entries, log entries). Deleting unlinks recipe rows (grams kept, row shown without a food), removes its planned food entries, and keeps log entries with their snapshotted numbers. All of this happens in one batch.

**Out of scope.**
- Goals for the extra nutrients, and % Daily Value.
- Barcode scanning, and importing a label from a photo.
- Sharing foods between users.
- Editing USDA foods.
- Extra nutrients on the grocery list.

**Roles and access.**
- Your own foods are visible and editable only by you; another user's food behaves as missing.
- USDA foods are read-only for everyone.
- Every write is filtered by the owner.

**Data (additive).**
- New nullable numeric per-100 g columns on `foods` for the 11 extras. `foods` also gets `serving_grams` and `serving_name`, so the label can be shown as entered.
- New nullable columns on `food_log` for the 11 extras.
- `food_units` rows for your own units; edited through the food store only.
- A data migration with UPDATE statements for the USDA extras, which is allowed by `check:migrations`.

**Edge cases.**
- A serving size of 0 or a missing one is refused. Unit grams must be above 0.
- Limits: per-100 g values must stay within sane ranges, for example kcal ≤ 900 and macros ≤ 100 g. Each sub-value can't exceed its parent per serving (saturated fat ≤ total fat, sugars ≤ carbs), and this is checked.
- Duplicate unit names on one food, and a unit named "g", are refused.
- Deleting a food that a leftover cook's recipe uses only unlinks the recipe row.
- A copy of a USDA food is independent of the original.
- Extras are recomputed live for planned meals, like the four macros.

**Acceptance (examples).**
- WHEN a user adds "Protein bar" with serving 1 bar = 60 g, 230 kcal, 20 g protein, 25 g carbs, 8 g fat, 300 mg sodium THEN it is saved per 100 g (383 kcal, 500 mg sodium), "bar" is a unit, and logging 1 bar adds 230 kcal and 300 mg sodium.
- WHEN a recipe uses 2 bar of it THEN the recipe page's panel shows its per-serving values, including sodium.
- WHEN a user deletes a food used in 2 recipes and 1 planned entry THEN the dialog says so, the recipe rows lose the link, the planned entry is gone, and the log keeps its numbers.
- WHEN a user copies "Broccoli, raw" THEN an editable "Broccoli, raw (copy)" with the same values and units appears in My foods.
- WHEN a second user opens the first user's food address THEN they see not found.

**Rollout.** Ships in the same production release as PR #47 (the user's decision). Two additive migrations: schema, then the USDA extras data. No new secrets.

**Assumptions.**
- Nutrient units follow the US label: g, mg, or µg for vitamin D.
- Panels show values rounded the way labels round them (whole kcal, 1 decimal for small gram values).
- The quick log and plan entries use the same units list.

## Archive
Archived automatically on 2026-12-05 after the production release `e722437` ([workflow run](https://github.com/rhit-LEHMANCB/meal-planner/actions/runs/47470826812)). That marks this lifecycle complete.
