# Proposal

## Why

Eating the same breakfast most days means adding the same foods, amounts and units to the plan or the food log every time. The only way to package them today is a full recipe, which brings servings, cooking and leftovers that a few foods on a plate do not need.

## What Changes

- **Saved meals**: a named, ordered list of foods (amount and unit) and of the user's recipes (whole servings).
- New **My meals** page (`/meals`, in the menu next to My foods) to list, create, edit and delete them, with calories computed from current foods.
- **Save as meal** on any plan slot that has entries: name it and the slot's entries become a saved meal.
- A **Meal** tab in the plan's Add dialog. Adding a meal creates ordinary separate entries, all or none.
- Recipe servings in a meal use free leftovers when one batch covers them, otherwise they plan a cook of exactly those servings.
- A **Meal** choice in the Nutrition page's quick log. Each item becomes its own log entry.
- Deleting a food or recipe also removes it from saved meals, and the confirmation says how many meals use it.

Not included: adding to several days at once, changing items while adding, sharing meals, meals inside meals, dragging a meal onto a slot.

## Capabilities

### New Capabilities

- `saved-meals`: creating, managing, planning and logging named sets of foods and recipes.

### Modified Capabilities

- `meal-plan`: the Add dialog gains a fourth tab, Meal.
- `recipes`: deleting a recipe also removes it from saved meals, and the confirmation says so.
- `foods`: deleting a food also removes it from saved meals, and the confirmation says so.

## Impact

- Schema (additive): new tables `saved_meals` and `saved_meal_items`. No existing table changes and no data migration.
- New: `/meals` routes, a meal store (`src/lib/server/meals.ts`), pure form parsing and leftover choice in `src/lib/domain`, a meal form component, and a save dialog on the plan.
- Changed: plan store (add several entries in one transaction), plan Add dialog and slot cells, nutrition store (log several entries), quick log, food and recipe usage counts, main menu.
- The grocery list needs no change: it already reads the entries a meal creates.
- No new dependencies, secrets, variables or console changes. No AI calls.
