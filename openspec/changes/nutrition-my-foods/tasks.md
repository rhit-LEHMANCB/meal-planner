# Tasks

Ships in the same production release as `nutrition` and `nutrition-import-matching` (PR #47). The name sorts last, so the archive workflow archives this change last.

## 1. Registry, schema and USDA extras

- [x] 1.1 `src/lib/domain/nutrients.ts`: `EXTRA_NUTRIENTS` (key, label, unit, column, usdaId, max100, parent), `ExtraKey`, `Extras`. Verify a spec for order, units and parents.
- [x] 1.2 `schema.ts`: 11 nullable extras plus `serving_grams` and `serving_name` on `foods`; 11 nullable extras on `food_log`. Run `npm run db:generate`. Verify `check:migrations` and a spec that every registry column exists on both tables.
- [x] 1.3 Extend `usda-seed.ts` and `build-seed.ts` with an `--extras` mode that writes chunked `UPDATE … FROM (VALUES …)` statements into a custom migration `usda_sr_legacy_extras`. Verify a spec for the SQL (NULLs, escaping, chunking, determinism) and a second run giving an identical file.
- [x] 1.4 Apply both migrations to the Neon `dev` branch. Verify "Broccoli, raw" has fiber, sodium and potassium values and null added sugars.

## 2. Pure logic

- [ ] 2.1 `nutrition.ts`: carry extras through `macrosForGrams`, `sumMacros`, `scaleMacros`, `perServing`, `recipeNutrition`, `entryNutrition`, `dayTotals` and `weekAverage`, with per-nutrient partial (absent when nobody knows it). Verify specs for the sodium-partly-known, all-known and unknown-everywhere scenarios, and that the existing core specs are unchanged.
- [ ] 2.2 `src/lib/domain/food-form.ts`: `parseFoodForm` (serving and per-100 modes, conversion, required four, optional extras with blank as null, `max100` ranges, part ≤ parent, units unique and not "g" and normalised, serving name as a unit) and `foodToFormValues`. Verify specs for every foods scenario on creating and units (protein bar conversion, invalid number, part > whole, unknown not zero, duplicate unit).
- [ ] 2.3 Label rounding helpers in `format.ts` for the panel. Verify specs.

## 3. Server

- [ ] 3.1 `FoodStore`: `nutritionFor` returns extras; `listOwn`, `getFull`, `createFull` (food plus units in one batch), `update` (fields plus units replaced in one batch), `usage`, `remove` (one batch, as in the design), `copy`. Every method takes the owner id. Verify `foods.integration.spec.ts` on dev: CRUD, units, another user's food and shared foods give not found on update, remove and copy-source visibility, delete unlinks recipe rows, removes planned entries and keeps log rows, copy is independent.
- [ ] 3.2 Plan `addFood` with `newFood` uses the full parsed food (with units). Verify `plan.integration.spec.ts` still passes and a created food keeps its serving unit.
- [ ] 3.3 `NutritionStore.log` snapshots extras; `logsForWeek` returns them. Verify `nutrition.integration.spec.ts`: extras snapshotted, unchanged after the food is deleted.
- [ ] 3.4 `POST /foods/quick` (signed in, `parseFoodForm`, returns a search result with nutrition). Verify a route spec (signed out, invalid, created).

## 4. UI

- [ ] 4.1 `FoodFields.svelte` and `NutritionFactsPanel.svelte`. Verify component specs (mode switch and live per-100 g line, unit add and remove, panel rounding, partial markers, hidden unknown nutrients).
- [ ] 4.2 Routes `/foods`, `/foods/new`, `/foods/[id]` (panel, units, usage, copy, delete confirmation) and `/foods/[id]/edit`, plus a "My foods" nav entry. Verify route and page specs, including not found for another user's food and read-only shared foods.
- [ ] 4.3 The plan Add dialog's create section uses `FoodFields`; `NewFoodDialog.svelte` in the recipe food search and the quick log. Verify `AddDialog` specs and a component spec for `NewFoodDialog` linking the created food.
- [ ] 4.4 Recipe page: `NutritionFactsPanel` per serving. Verify `pages.spec.ts` (sodium shown, partial, unknown hidden).
- [ ] 4.5 Nutrition page: today's nutrients and weekly average extras. Verify `page.spec.ts`.

## 5. Docs and checks

- [ ] 5.1 `CLAUDE.md`: a My foods section (registry, unknown is not zero, units, delete batch, USDA extras migration). Verify it matches the code.
- [ ] 5.2 Run `npm run lint`, `npm run check`, `npm test` (with `TEST_DATABASE_URL` on dev), `npm run build`, `npm run check:server` and `npm run check:migrations`. Verify all pass.
