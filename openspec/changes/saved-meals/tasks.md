# Tasks

## 1. Schema and pure logic

- [ ] 1.1 Add `saved_meals` and `saved_meal_items` to `schema.ts` with the cascades, indexes and CHECK, and run `npm run db:generate`. Verify `npm run check:migrations` passes and the migration applies to the Neon `dev` branch.
- [ ] 1.2 `src/lib/domain/meals.ts`: `resolveMeal`, `mealNutrition` and the slot-to-items mapping. Verify specs for every leftovers scenario, two items of one recipe sharing a batch, totals and partial.
- [ ] 1.3 `src/lib/domain/meal-form.ts`: parse a meal form with errors per item, and the save-from-slot, add-meal and log-meal forms. Verify specs for each validation scenario and limit.

## 2. Server

- [ ] 2.1 `src/lib/server/meals.ts`: `list`, `get`, `create`, `update`, `remove`. Verify `meals.integration.spec.ts`: create, edit, order, delete, the 100-meal cap, foreign foods and recipes refused, another user's meal not found.
- [ ] 2.2 `PlanStore.addMeal` with the guarded batch and retry. Verify `plan.integration.spec.ts`: foods, leftover draw, cook fallback, missing unit adds nothing, two concurrent adds for the last serving never over-draw, a failed draw rolls back the foods.
- [ ] 2.3 `NutritionStore.logMeal` with the shared row helper. Verify `nutrition.integration.spec.ts`: one entry per item in order, all or nothing, batches untouched, existing log tests still pass.
- [ ] 2.4 Count saved meals in food usage and on the recipe, and show both in the delete confirmations. Verify integration tests that deleting removes only that item, and page specs for the wording.

## 3. My meals pages

- [ ] 3.1 `MealForm.svelte`: add, change, reorder and remove items, food search, new food, recipe pick. Verify a component spec, including keyboard use and values kept after an error.
- [ ] 3.2 Routes `/meals`, `/meals/new` and `/meals/[id]` with delete confirmation, and the menu link. Verify route and page specs: list, empty state, 404 for another user's meal, signed-out redirect; and the `MainNav` spec.

## 4. Plan and log

- [ ] 4.1 Meal tab in `AddDialog` and the `addMeal` action. Verify component and route specs: pick, preview, empty state, empty meal disabled, refusal naming the item, four tabs by arrow keys and at 375 px.
- [ ] 4.2 "Save as meal" in `SlotCell` with `SaveMealDialog` and the `saveMeal` action. Verify specs: shown only with entries, name error, saved confirmation, plan unchanged.
- [ ] 4.3 Meal choice in the quick log. Verify route and page specs: one entry per item, week kept in the address, empty state, refusal shown.

## 5. Integration checks and project notes

- [ ] 5.1 Add a Saved meals section to `CLAUDE.md`. Verify each statement against the code.
- [ ] 5.2 Run `npm run lint`, `npm run check`, `npm test` with `TEST_DATABASE_URL` on dev, `npm run build`, `npm run check:server` and `npm run check:migrations`. Verify all pass.
