# Lifecycle: saved-meals

- Branch: `feat/saved-meals`
- Stage: 5 Ship to develop
- Review round: 2 of 3
- QA cycle: 0 of 3
- Started: 2026-12-31

## Interview summary

Approved: yes (2026-12-31)

**Goal.** Save a set of foods and recipes that are often eaten together (a usual breakfast) under a name, and add them all to the plan or the food log in one step.

**In scope**

- A "My meals" page (`/meals`, menu link next to My foods): list with items and calories, create, edit, delete.
- A saved meal has a name and an ordered list of items. An item is a food (USDA or own) with an amount and unit, or one of the user's recipes with a whole number of servings.
- "Save as meal" on a plan slot that has entries. It asks for a name and copies the slot's entries: foods with their amount and unit, cooks with the servings eaten, leftovers as servings of their recipe.
- A "Meal" tab in the plan's Add dialog: pick a meal, see its items and calories, add it.
- A "Meal" choice in the quick log on the Nutrition page.

**Out of scope**

- Changing or unticking items while adding; adding to several days at once; meals inside meals; sharing meals; AI; dragging a meal onto a slot.

**Behavior and edge cases**

- On the plan a meal becomes ordinary separate entries. Nothing links them to the meal, so editing or deleting it later never changes planned days.
- Recipe items: use the batch with the soonest eat-by that was cooked before the slot, is not thrown out, is not past its eat-by on that day, and has enough free servings for the whole item. Otherwise plan a cook of exactly the servings eaten, with no spare.
- Adding is all or nothing, on the plan and in the log. If a food no longer has the saved unit, nothing is added and the message names the item to fix.
- In the log, each item is its own line with numbers fixed at log time. Logging never uses up leftovers, as with recipes today.
- Deleting a food or recipe removes it from saved meals, and the delete confirmation says so. A meal left with no items stays listed but cannot be added.
- Calories are always computed from current foods and marked partial when something is unknown.
- Limits: 30 items per meal, 100 meals per user.

**Data.** Two new tables, meals (owned by `user_id`) and their items. Additive migration, no changes to existing rows.

**Security.** Every query filters by owner. Another user's meal looks like a missing one (404). Items may only use foods the user can see and their own recipes, checked on every save and use.

**Acceptance**

- WHEN a slot holds 2 eggs and 1 slice of toast and the user saves it as "Usual breakfast" THEN My meals lists it with both items and their calories.
- WHEN the user adds it to Thursday breakfast THEN two food entries appear there, Thursday's calories go up by the meal's total, and the grocery list includes both.
- WHEN the meal has 1 serving of granola and Sunday's batch has 3 free THEN adding it to Monday plans a leftover, 2 are free, and the grocery list does not grow for granola.
- WHEN no batch can cover it THEN a cook of 1 serving is planned.
- WHEN the user logs the meal THEN each item is its own log line.

**Rollout.** No new secrets, variables or console changes. One additive migration, run by the existing workflow.

**Assumptions.** Meal names need not be unique. A batch must cover the whole item; servings are not split across batches.

## Gate A

Approved: yes (2026-12-31, by the user in chat)
Accepted preflight gaps: Node 22 locally instead of 24

## Preflight

GitHub backend: `gh`. Checked 2026-12-31.

| Check | Result |
| --- | --- |
| Commit and push | OK, `feat/saved-meals` pushed |
| `gh` login | OK, `repo` and `workflow` scopes |
| Playwright `qa` project and Chromium | OK |
| QA credentials, both accounts | Set in `.env.qa`, gitignored and untracked (sign-in not tried) |
| Dev site health | OK, `{"db":"ok"}` |
| Neon `dev` branch | OK |
| lint, check, check:migrations, build, check:server | Pass |
| Tests, with integration tests on `dev` | 1073 passed |
| New secrets or variables | None needed |
| Node version | Gap: 22 here, repo wants 24. CI runs 24. |

## Review rounds

- Round 1: 0 blockers, 1 major, 3 minors, 1 nit. All fixed: tests for three spec scenarios, the 100-meal cap under concurrent creates, calories on the meal page, a plan page test for the saved notice, and a message for a refusal with no named row.
- Round 2: 0 blockers, 0 majors, 2 minors, 2 nits, all deferred. Review passed.

## Deferred findings

From review round 2:

- Minor: the rollback and retry in `PlanStore.addMeal` is tested only by a real race, so the test does not always reach it. Add a deterministic test.
- Minor: in `MealForm`, a row whose food or recipe is gone shows its error but is not marked invalid or focused for assistive technology.
- Nit: `logMeal` answers 500 if a food or recipe is deleted in the moment between reading and logging. Nothing is written. The single-item log has the same gap.
- Nit: "Save as meal" blames the unit even when the item itself was just deleted.

## QA report

(filled in stage 6)

## Verification checklist for the human

(filled in stage 7)
