# Lifecycle: saved-meals

- Branch: `feat/saved-meals`
- Stage: 7 Production PR, waiting for the human at Gate B (PR 94)
- Review round: 2 of 3
- QA cycle: 4 (3 allowed by default, a fourth approved by the owner on 2026-12-31)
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

## Fix after QA cycle 1

The owner saw in a QA screenshot that options ran past the right edge of the plan's Add dialog. A fieldset never gets narrower than its longest unbroken word, so one long name widened every row. QA had reported the same overflow only for the list pages, and the agent missed it in the dialog. Long names now wrap in all four tabs of the dialog and on My meals, My foods, the food page and the meal page.

Review of the fix (PR 95, counted on its own):

- Round 1: 0 blockers, 5 majors, 2 minors, 1 nit. All fixed: the rest of the dialog still overflowed (picked food summary, creating a food, edit heading, refused meal, no matches), and the test did not check it. Long words then broke everywhere by one rule in `layout.css`.
- Round 2: 0 blockers, 1 major, 3 nits. All fixed. The app-wide rule split ordinary names such as "Strawberries" in the week grid on a laptop (measured), so the rule now applies only to the dialog and the food and meal pages.

- Round 3: 0 blockers, 0 majors, 1 minor, 2 nits, deferred. Review passed. The minor (no automated test for a long name in the delete confirmations) is now covered by the QA suite.

## QA cycle 2

A new independent agent, 2026-12-31, dev site at merge commit `7896bc2` (PR 95). **Result: PASS.** 58 passed, 0 failed, 2 skipped (cleanup, passed when run afterwards): the whole earlier suite plus `long-names.spec.ts`. Every state of the Add dialog, the food and meal pages, their delete confirmations and the saved notice were measured at 1440 and 375 px and fit. "Strawberries", "Cauliflower", "Blueberries", "Pomegranates" and "Quesadillas" stay whole in the week grid at 1280 px.

The agent changed the older phone test to hide the plan's fridge list, because long names there still overflow (below).

**Still open, only with a very long unbroken word:**

- The plan page: fridge list (the name covers the free count), day list and recipe shelf.
- Nutrition: the items line under a picked meal in the quick log.
- The recipe delete confirmation, the recipe page and list, leftovers, and the "for" line on the grocery list.

**Also seen:** at a 1280 px window the week grid is wider than its card, so Sunday is partly cut off until you scroll. This happens with any names. The grid's minimum width is older than this change.

## Second long-name fix, after QA cycle 2

The owner asked for every screen listed above to be fixed before the release: plan page, Nutrition, recipe list, page and delete confirmation, leftovers and grocery list. The recipe add, edit and import forms had the same problem and are included. Layout only, no migration. The cut-off Sunday at 1280 px is not a long-name problem and is unchanged.

- Round 1: 0 blockers, 3 majors (no tests for food search results, the remove-cook confirmation and the import page), 5 minors. Fixed, except one deferred: in the week grid at 1280 px, words of about 10 to 14 letters can reach under the remove button, as they did before this change.
- Round 2: 0 blockers, 2 majors (the "Save as meal" error could name a food without wrapping; the desktop tests did not turn on the widest layout), 1 minor, 1 nit. All fixed.
- Round 3: 0 blockers, 0 majors, 3 minors, 2 nits. Review passed. Afterwards only two tests and a comment changed. Deferred: on a phone, a very long amount on the grocery list can still split a short item name beside it; an unneeded `shrink-0` in the fridge list.

## QA cycle 3

A new independent agent, 2026-12-31, dev site at merge commit `b2fa8cb` (PR 97). **Result: FAIL.** 70 tests: 64 passed, 4 failed, 2 skipped (cleanup, passed when run afterwards). All 45 saved-meals scenarios and the 7 UX and regression tests passed. Every screen of the second long-name fix fits at 1440, 1280 and 375 px, except the grocery row in item 2.

App bugs, all confirmed by the implementer in the screenshots:

1. **High:** in the Add dialog, once a list is taller than its box, its rows shrink instead of the list scrolling, so names print over the next row. Recipe, Food and Meal tabs; on a phone with ordinary names too. Cause: options with a fixed minimum height in a scrolling flex column may shrink below their content. The Recipe and Food lists are built the same way in production; the Meal tab is new and shows it most, because its options have two lines or more. Likely fix: `shrink-0` and vertical padding on the options.
2. **High:** on the grocery list at 375 px, a 20-character unit leaves the name 39 px. Known from review round 3, but worse than judged there. Likely fix: a lower cap on the amount, or the amount under the name.
3. **Medium:** in the week grid, a long first word runs under the remove button: "Pomegranates, raw" at 1440 and 1280 px, "Strawberries, raw" at 1280 px. The same in production. Likely fix: start the title below the button, or widen the columns.

The run halted here. The owner then approved fixing all three, a merge into `develop` after review, and a fourth QA cycle.

## Fix after QA cycle 3 (PR 99)

- Add dialog lists scroll and their rows keep their height; a grocery amount that does not fit beside the name's longest word goes below it; text in a week grid entry stays clear of the remove button. Layout only.
- Round 1: 0 blockers, 2 majors (a medium amount could still split a long word such as "Worcestershire", and no test for it), 1 minor, 2 nits. Fixed.
- Round 2: 0 blockers, 0 majors, 2 minors, 3 nits. Review passed. Afterwards only tests and an equal spacer width in another unit changed.

## QA cycle 4

A new independent agent, 2026-12-31, dev site after the rollout of merge commit `0c26727` (PR 99). **Result: PASS.** The last full run had 73 tests passed, 0 failed and 3 skipped (cleanup, passed when run afterwards). After it, only the way two tests take screenshots changed, and those two passed again. Earlier runs in this cycle had failures (5, then 2), all mistakes in the tests.

- **Add dialog:** lists of about 10 to 20 results scroll in the Recipe, Food and Meal tabs at 1440, 1280 and 375 px, with ordinary and unbroken names. No row was squashed or overlapped, and the last row could be picked.
- **Grocery list:** no ordinary word is split, also in ticked and "More needed" rows.
- **Week grid:** nothing sits under the remove button for food, cook, leftover, past eat-by and thrown-out entries. "Worcestershire", "Cheeseburgers" and "Quesadillas" were put in on screen only.
- Every page with a very long name still fits, and the whole earlier suite passes.

The agent asked for a judgement: at 1280 px three wide amounts sit beside the name instead of below it. Accepted by the implementer: the amount moves down only when the name's longest word would not fit, which is the intended rule, and the QA brief was worded too strictly.

**Observations, not fixed:**

1. Low to medium: a recipe dropped from the shelf is selected in the Add dialog, but a long list does not scroll to it.
2. Low: on the grocery list, text typed while the previous item is still saving may be erased. Inferred from one run, not reproduced.
3. Low: with many batches the Leftover tab scrolls the whole dialog, so its title and tabs scroll away.
4. Cosmetic: no space before the dot in "1 serving· Breakfast" in the week's log; the "More needed" label can wrap.

**Not covered:** real phones and touch scrolling, Safari, Firefox, screen readers, a drag that scrolls partway, and AI import and matching with long names.

## Deferred findings

From review round 2:

- Minor: the rollback and retry in `PlanStore.addMeal` is tested only by a real race, so the test does not always reach it. Add a deterministic test.
- Minor: in `MealForm`, a row whose food or recipe is gone shows its error but is not marked invalid or focused for assistive technology.
- Nit: `logMeal` answers 500 if a food or recipe is deleted in the moment between reading and logging. Nothing is written. The single-item log has the same gap.
- Nit: "Save as meal" blames the unit even when the item itself was just deleted.

## QA report

Independent QA agent, cycle 1 of 3, 2026-12-31, dev site at merge commit `75e7639` (PR 92). **Result: PASS.** All 46 spec scenarios passed and no app bugs were found. The last full run had 51 tests passed, 0 failed and 2 skipped; the 2 skipped are the cleanup tests, which passed when run afterwards.

| Capability | Scenarios | Result |
| --- | --- | --- |
| saved-meals | 37: create, limits, save a slot, list and totals, edit, reorder, delete, add to the plan, leftovers, log, privacy | pass |
| meal-plan | 2: Add dialog with the Meal tab, cancel | pass |
| recipes | 4: delete, cancel, on the plan, in a saved meal | pass |
| foods | 3: delete a used food, in a saved meal, cancel | pass |
| Extra | Serving, name and item limits, item order, regression of every page, phone width, keyboard only | pass |

One screenshot per scenario is on the throwaway branch `qa-evidence/saved-meals`, under `openspec/changes/saved-meals/qa/screenshots/`. The tests are in `tests/qa/saved-meals/`; run `zz-cleanup.spec.ts` with `QA_CLEANUP=1` after each run.

**Checked by direct request, not through the UI:** another user's food, recipe or meal, the length and item limits, and the last serving taken twice.

**Observations, none fixed (all low):**

1. A very long name with no spaces runs off the card on `/meals` at 375 px. `/foods` does the same. (Fixed in PR 95.)
2. After adding from the plan's Add dialog by keyboard, focus goes to the page instead of the slot. The Food tab does the same.
3. My meals shows no warning when a food no longer has the saved unit; adding or logging the meal explains it.
4. A meal with nothing known shows "0 kcal · partial", which can read as zero calories.
5. The "Meal not found" page links back to recipes, not to My meals.

**Not covered:** proof that the two requests for a last serving really overlapped on the server (the result was right in all 3 rounds), a database failure partway through an add, real phones, iOS Safari, screen readers, no JavaScript, double taps, and how usable the lists are with 100 meals.

## Verification checklist for the human

On the dev site, before merging to production:

1. Medium: build your real usual breakfast from USDA foods and your own, add it to tomorrow, and check the calories and the grocery list.
2. Medium: add a meal containing a recipe when leftovers are free, and again after their eat-by date. Expect a leftover, then a small cook.
3. Medium: use My meals, the Meal tab and "Save as meal" on a real phone.
4. Low: tap "Add meal" twice quickly on a slow connection. Expect the items once.
5. Low: try New meal and the Add dialog with a screen reader.

After merging:

6. Medium: check that the "Run database migrations" workflow and the rollout succeed, then open My meals.
