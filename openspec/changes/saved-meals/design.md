# Design

## Context

See proposal.md for motivation and the delta specs for behavior. What shapes the approach:

- `planned_meals` tells entry kinds apart by its columns, and every reader (plan, grocery, nutrition, leftovers) works from those rows.
- `leftover_batches.servings_remaining` may only change in single statements that re-check it. The Neon HTTP driver has no interactive transactions, but `db.batch` runs as one transaction and rolls back when any statement errors.
- `addCook`, `addFood` and `addLeftover` each write on their own, so calling them in a loop could leave half a meal behind.
- During a rollout, old code runs against the new schema for a few minutes.

## Goals / Non-Goals

**Goals:** planned entries indistinguishable from ones added by hand; atomic adds; the existing batch rule kept.

**Non-Goals:** a link from entries back to their meal; editing meals without JavaScript (the same gap as food matching, issue 61); fixing issue 58 (partly known nutrients in log snapshots), which meal logs inherit.

## Decisions

### 1. A meal is a template, expanded when used

Adding copies items into `planned_meals` or `food_log`. Grocery, nutrition, leftovers and entry editing work unchanged. Alternatives: a grouped entry kind would touch every reader, and storing meals as recipes brings servings, batches and a cook to every breakfast.

### 2. Two tables

- `saved_meals`: `id`, `user_id`, `name`, `created_at`; index on `user_id`.
- `saved_meal_items`: `id`, `meal_id` (cascade), `position`, `food_id`, `quantity numeric(9,3)`, `unit`, `recipe_id`, `servings integer`; index on `meal_id`. A CHECK allows exactly a food with quantity and unit, or a recipe with servings.

`food_id` and `recipe_id` use `ON DELETE CASCADE`. Items then disappear with their food or recipe without another statement in either delete batch, and old code can still delete a food during the rollout. Names start with `saved_` because `planned_meals` and `meal_plans` already exist.

### 3. Meal store

`getMealStore()` in `src/lib/server/meals.ts`, owner id on every method: `list`, `get`, `create`, `update`, `remove`. It is the only code that writes these tables. Foods are checked with `FoodStore.getMany` and recipes by `recipes.user_id` on every save, and again on every use.

- The 100-meal cap is checked inside the insert statement, as for grocery extras.
- `update` is one batch that updates the `saved_meals` row first. That locks the row, so two saves of the same meal cannot mix their items.

### 4. Choosing leftovers is pure

`src/lib/domain/meals.ts` has `resolveMeal(items, batches, target)`. It returns the entries to write and tracks free servings as it goes, so two items of one recipe cannot both claim the same servings. It uses the existing `isAfterCook` and `isPastEatBy`. Ties on eat-by go to the earlier cook. A batch without an eat-by comes last.

### 5. Atomic add with a guard

`PlanStore.addMeal(userId, { mealId, date, slot })` loads the meal, checks units, loads candidate batches, resolves, then writes everything in one `db.batch`:

- foods and cooks are the same inserts as today;
- each draw is the existing guarded update-and-insert, followed by a statement that raises a database error when that draw inserted no row, which rolls the whole batch back.

On that error it reloads and resolves again, at most 3 times, then refuses with "changed". A foreign key error (a food or recipe deleted meanwhile) is handled the same way. Other errors are thrown. Alternatives: undoing by hand after a partial write can itself fail, and the WebSocket driver adds a second connection path for one flow.

Positions are taken in order from the slot's next position.

### 6. Logging

The row building in `NutritionStore.log` moves into a helper shared with `logMeal`, which builds every row first and inserts them in one statement. A refusal names the item. Entries logged together get increasing `logged_at` values so they keep the meal's order.

### 7. Saving from a slot

The dialog posts only the date, slot and name. The server reads the slot's entries through the plan store and maps them, so the browser cannot send stale or foreign items. The mapping (cook to eaten servings, leftover to drawn servings) is pure and lives in `meals.ts`.

### 8. UI

- `/meals` (list), `/meals/new` and `/meals/[id]` (edit form with delete). `MealForm.svelte` searches foods through the existing `GET /plan/foods`, can create a food with `NewFoodDialog`, and picks recipes from the user's list.
- Items post as repeated indexed fields, and `meal-form.ts` parses them with errors per item.
- `AddDialog` gets a Meal tab. `SlotCell` shows "Save as meal" under its entries, on both the week grid and the phone day list, and opens `SaveMealDialog.svelte`.
- The quick log gets a third choice, Meal. It keeps the `?week=<Monday>&/log` action.
- Calories come from one pure `mealNutrition`, built on `entryNutrition` and `sumMacros`.

## Risks / Trade-offs

- [The error-raising guard is unusual SQL] → One helper with a comment, and an integration test for concurrent adds and for rollback of the foods in the same meal.
- [The plan page loads meals on every visit] → A fixed number of extra queries, whatever the number of meals, capped at 100 meals of 30 items.
- [Cooking 1 serving puts odd fractions on the grocery list] → This is how a cook of 1 serving behaves today.
- [A fourth tab is tight on a phone] → Short label, checked at 375 px in tests.

## Migration Plan

One additive migration creates both tables. It runs on `dev` when merged to `develop`, and on production when the human merges there. Rolling back the code leaves two unused tables.
