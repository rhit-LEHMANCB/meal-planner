# Lifecycle: nutrition-label-photo

- Branch: `feature/nutrition-label-photo`
- Stage: **complete (archived automatically on 2026-12-22 after the production release `2e6d736`)**
- Review round: 3 of 3 (passed)
- QA cycle: 2 of 3 (passed)
- Started: 2026-12-22

Request (user, 2026-12-22): "importing an ingredient from the nutrition facts label picture".

## Interview summary

Approved: yes (user confirmed 2026-12-22)

**Goal.** Fill in a new food from a photo of its US Nutrition Facts label instead of typing it. The user checks the filled form and saves it to My foods, where recipes, the plan and the log can use it.

**Decided by the user (2026-12-22).**
- The photo option is on My foods > Add food (`/foods/new`) only.
- The user types the name. It is pre-filled only when it is visible in the photo, and a name already typed is kept.
- US labels only. Any other label gets a message asking to type the values in.
- Label reads have their own limit: 20 per user per UTC day, separate from recipe imports.
- A serving given only in mL counts 1 mL as 1 g, with a notice saying so.
- The serving fix goes into the shared food form: "2/3 cup" at 55 g makes "cup" 82.5 g, for photos and typed labels, everywhere the form appears. Saved foods are not changed.
- The AI rule is reworded: the model may copy numbers printed on a label into the food form for the user to review, and may never estimate or fill in a missing one. All other numbers still come only from the `foods` table.
- QA may make at most 8 paid label reads per run (at most 3 runs).

**Scope.**
- A "Fill from a label photo" panel above the Add food form: take or choose a photo, see how many reads are left today, read it.
- The result fills the existing form (per serving, serving size, serving name, calories, macros and the 11 extra nutrients). Nothing is saved until "Save food", which validates as it does today.
- Photos are handled as in recipe import: shrunk in the browser, JPEG, PNG or WebP by their bytes, at most 5 MB, never stored or logged.

**Out of scope.** The plan, recipe and quick log dialogs; the edit page; non-US labels; a front-of-package photo; barcodes; ingredient lists and allergens; correcting saved foods.

**Roles and access.** Signed-in users only. The food is saved as the user's own and stays private to them.

**Data (additive).** Two columns on `import_usage` for the label-read count and its day. No change to `foods`: `serving_name` may now hold an amount ("2/3 cup").

**Edge cases.**
- Two columns: the per-serving, as-packaged column is used, and a notice says so.
- A value that is unreadable, missing, printed as "less than 1 g" or given only as % Daily Value stays blank and is never guessed. Unreadable and "less than" values are named in a notice.
- Calories far from what the fat, carbs and protein add up to: a notice asks the user to check the numbers. It does not block saving.
- Not a label, a non-US label or an unreadable photo: a message, and the form keeps what was typed. These reads count, because the model was asked.
- A successful read replaces the numbers in the form but keeps a typed name.
- The 10 s spacing is shared with recipe import. A read that never reached the model is given back.
- Text in the photo is treated as data, never as instructions.

**Acceptance (examples).**
- WHEN a user reads a label with serving "2/3 cup (55g)", 230 calories, 8 g fat, 37 g carbs, 3 g protein and 160 mg sodium THEN the form shows those numbers per serving, nothing is saved yet, and after typing a name and saving, "cup" is a unit of 82.5 g.
- WHEN the label says "1 bottle (355 mL)" THEN the serving size is 355 with a notice that it was estimated from mL.
- WHEN the photo is not a label, or is a non-US one THEN a message says so and the typed values are still there.
- WHEN sodium cannot be read THEN it is blank and named in a notice.
- WHEN a user has made 20 reads today THEN the next is refused with a message, and typing a food and recipe imports still work.

**Rollout.** One additive migration, applied by the existing workflow. No new secrets or variables (`ANTHROPIC_API_KEY` exists on both sites).

**Assumptions.**
- The same model as recipe import (`claude-haiku-5-5`).
- The mL estimate is a notice on the form only; it is not recorded on the saved food.
- QA uses label images it renders itself. Real package photos are on the human checklist.

## Gate A

Approved: yes (user, 2026-12-22T14:33Z)
Accepted preflight gaps: local Node 22 instead of 24 (CI `verify` on Node 24 stays the gate)

## Preflight

GitHub backend: `gh`. Run on 2026-12-22.

| Check | Result |
| --- | --- |
| Git commit and push to `origin` | OK, change branch pushed |
| `gh auth status` | OK, `repo` and `workflow` scopes |
| Playwright `qa` project and Chromium | OK |
| QA credentials (`.env.qa`, both accounts) | OK, all four set; copied from the main checkout, ignored and untracked |
| Dev site `/api/health` | OK, `{"db":"ok"}` |
| `npm run lint`, `check`, `check:migrations` | OK |
| `npm test` | OK, 812 passed, 77 skipped (integration, no test database set) |
| `npm run build`, `check:server` | OK |
| Integration tests on the Neon `dev` branch | OK, import-usage and my-foods specs, 13 passed (connection from the `neon` CLI, not stored) |
| New secrets or variables | None needed |
| Node version | **Gap:** Node 22.23.2 here; `.nvmrc` and `engines` say 24 and there is no version manager. `npm ci` needed `--engine-strict=false`. CI `verify` runs on Node 24 and stays the gate |

## Review rounds

- Round 1: 0 blockers, 1 major, 4 minors, 1 nit. All fixed: foods saved earlier with a whole-name unit ("½ cup") now reopen and save unchanged (major); notices survive a failed save; a dropped request no longer replaces the page; serving size rounded as stored; unusable amounts named as unreadable; design and task text for the My foods list corrected with a spec. None rejected.
- Round 2: 0 blockers, 0 majors, 4 minors, 2 nits, so the loop ends. Fixed: a name filled by one label no longer sticks to the next, the reads-left count after a failed save, "1,5 cups" on the food page, an always-present status region, and a clear message for a photo over 5 MB. One minor deferred.
- Round 3 (the QA fix, PR #73): 0 blockers, 0 majors, 1 minor, 1 nit, both fixed.

## Deferred findings

- Fixed after QA, at the user's request (2026-12-22): the gap between "Per serving" and "Per 100 g" at phone width, and older whole-name units ("½ cup") now follow a changed serving size.
- Open: an older "1 1/2 cups" was stored as "1/2 cups" and is shown that way; the lost "1" cannot be recovered from the data.

## QA report

**Cycle 1** (2026-12-22, `e3ce86b`): FAIL, 1 app bug, 8 of 8 paid reads used. "1 bottle (355 mL)" filled the serving name "1 bottle bottle" on both reads. Every other tested scenario passed, and every number on five readable labels matched what was printed. Fixed on `fix/label-serving-name`, together with one observation: the things to check now stay visible when a later read is refused.

**Cycle 2** (2026-12-22, `886f003`): PASS, no app bugs, 8 of 8 paid reads used (16 in total). Screenshots: branch `qa-evidence/nutrition-label-photo` (do not merge).

| Capability | Checked | Result |
| --- | --- | --- |
| label-import | Clear label with every nutrient; correct and save; a misread value that breaks a rule; name rules; leaving without saving | pass |
| label-import | "1 bottle (355 mL)" (the cycle 1 failure), "1 can (12 fl oz / 355 mL)", "8 fl oz (240 mL)" | pass |
| label-import | Two columns with glare and "less than 1g"; as packaged and as prepared; no weight at all; calorie mismatch notice | pass |
| label-import | Not a label; European label; instructions in the photo; wrong file types; 9 MB photo shrunk; over 5 MB refused | pass |
| label-import | Counter; spacing; separate from recipe imports; signed out; not offered in the other food forms | pass |
| foods | Serving units (cup 82.5 g, cookie 15 g, bar 60 g); reopened unchanged; validation; unknown is not zero | pass |
| recipe-import | Import refused right after a label read, and not counted | pass |
| regression | Private to its owner; phone width; every top-level page loads | pass |

Every number on the readable labels matched what was printed. All were clean images made by the QA agent, so accuracy on real packages is not known yet.

Not covered on the dev site: the 20-a-day limit, AI outage and refund, "photo is not kept", a food saved before this change, and two recipe imports in a row. Unit or integration specs cover these, except "photo is not kept", which was checked by code review only.

## Verification checklist for the human

1. **Real packages on your phone** (high): dev site, My foods > Add food. Photograph 3 or 4 labels, including a curved bottle and a shiny bag. Every filled number should match the package; anything unclear should be blank and named.
2. **Phone camera** (high): take the picture from the photo field on an iPhone or Android phone. It should be shrunk and read, or refused with a clear message.
3. **Odd servings** (medium): read "about 15 chips (28g)" and a drink in fluid ounces, save, and plan each by its unit. The unit's name and weight should make sense.
4. **A food you saved before this change** (medium): open one with a serving name and save it unchanged. Its units should keep their weights.
5. **After the production merge** (medium): check that "Run database migrations" is green, then read one label and import one recipe on the live site.
6. **Daily limit** (low): covered by specs; trying it by hand costs 20 paid reads.

## Halted

(only if the run halted: stage, reason, evidence, next step for a human)

## Archive
Archived automatically on 2026-12-22 after the production release `2e6d736` ([workflow run](https://github.com/rhit-LEHMANCB/meal-planner/actions/runs/51106947698)). That marks this lifecycle complete.
