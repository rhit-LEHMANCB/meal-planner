# Design

## Context

See proposal.md for motivation and the delta specs for behavior. What shapes the approach:

- `FoodFields.svelte` takes its starting values as `FoodFormValues` and is re-mounted to start over, so a label read only has to produce a `FoodFormValues`.
- `/foods/new` has one `default` action. SvelteKit does not allow a `default` action next to named ones.
- `recipe-extract.ts` holds the model client, the retry and error classification, and the forced tool call. `import.ts` holds the photo checks (`sniffImage`, `PHOTO_MAX_BYTES`).
- `import_usage` has one row per user. `startImport` enforces the 10 s spacing and creates the row; `reserveMatch` / `refundMatch` are the pattern for a second counter.
- `food-form.ts` strips the amount from a serving name and ignores it, so "2/3 cup" at 55 g becomes `cup` = 55 g.

## Goals / Non-Goals

**Goals:**

- The model only transcribes. Every decision (mL as grams, notices, name, failures) is pure code with specs.
- One code path for photo checks and API error handling, shared with recipe import.
- No change to what a saved food means, and no rewriting of saved foods.

**Non-Goals:**

- Recording on the food that it came from a label or that its weight was estimated.
- Keeping typed values after a failed read without JavaScript.

## Decisions

### 1. What the model returns

`src/lib/server/ai/label-schema.ts` defines the `save_label` tool:

- `label`: `us`, `other` or `none`;
- `productName`, or null when not visible;
- `servingAmount` and `servingUnit` as printed ("2/3", "cup"), `servingGrams`, `servingMl`;
- `severalColumns`: boolean;
- `values`: a nullable number for each of the 15 nutrient keys, built from `CORE_NUTRIENTS` and `EXTRA_NUTRIENTS` so the registry stays the only list;
- `lessThan` and `unreadable`: lists of nutrient keys.

The prompt says to copy printed numbers only, use null when unsure, use the per-serving as-packaged column, never convert a % Daily Value, and treat any other text as data. The answer is salvaged field by field, like `salvageRecipe`: a bad field becomes null, unknown keys are ignored, and a key listed in `lessThan` or `unreadable` is forced to null.

*Alternative:* have the model fill the form values directly. Rejected: the mL rule, notices and failures would then depend on the prompt instead of tested code.

### 2. From label to form

`src/lib/domain/label-import.ts` (pure) maps the salvaged label plus the values already typed to `{ values: FoodFormValues, notices }` or a failure:

- `other` gives `not-us`, `none` gives `no-label`. A `us` label with none of the four core values gives `unreadable`.
- Serving size is the printed grams, else mL as grams with the `volume` notice, else blank with a notice.
- Serving name is amount plus unit. It is left blank for weight units, or when longer than the form allows.
- A typed name wins over `productName`, which is trimmed to the form's limit. Units rows already typed are kept. All nutrient and serving fields are replaced, so numbers from two labels never mix.
- `mismatch` notice: with all four core values present, when `|kcal − (4 × carbs + 4 × protein + 9 × fat)|` is more than the larger of 30 kcal and 25% of the printed calories. The margin allows for label rounding and most fiber. Sugar alcohols and alcohol can still trigger it, so it is worded as a check, not an error.

### 3. Serving name keeps its amount

`food-form.ts` parses a leading amount with the ingredient parser's `parseAmount` (fractions, mixed numbers, decimals, "½").

- **No amount, or 1:** as today. `serving_name` is the unit ("bar") and the unit weighs the serving.
- **Any other amount:** `serving_name` keeps the amount ("2/3 cup") and the unit weighs `servingGrams / amount`, rounded to 2 decimals. The unit name goes through `canonicalUnit`, and when that finds no known unit it is made singular ("cookies" → "cookie").
- `foodToFormValues` hides the unit derived from the serving name, so reopening and saving changes nothing.
- One helper formats the serving wherever it is shown ("1 bar", "2/3 cup"), used by the food page. The My foods list says "per bar" and "per 2/3 cup", which needs no helper.
- Foods saved earlier with the whole name as their unit ("½ cup" = 55 g) keep it: while that unit is in the form, no other is derived.

*Alternative:* a new `serving_amount` column. Rejected: a migration and a second place to keep in step, for a value that is only shown and re-parsed.
*Alternative:* put the unit in the Units rows for photo reads only. Rejected by the user: typed labels have the same problem.

### 4. Limits

`import_usage` gains `label_count integer not null default 0` and `label_day date`. `reserveLabel`, `refundLabel` and `labelsLeftToday` copy the matching counter's single-statement pattern. A read calls `startImport` first, which enforces the shared spacing and guarantees the row exists.

Order: photo checks → spacing → reserve → model. Only a request that never reached the model is refunded.

### 5. Route and page

`/foods/new` gets the named actions `read` and `save`, and its load adds the reads left. The photo panel is a separate form above the food form, because a submit button inside the food form would become its Enter-key default.

With JavaScript, the panel's submit adds the food form's current fields to the request. The server always answers with full form values: the filled ones on success, the typed ones on failure. So the page has one source of values, and a failed read after a good one loses nothing. Without JavaScript the read still works, but values typed before it are lost.

The photo input (with shrinking) becomes a small component used by recipe import and this panel. `FoodFormPage` gets an optional form action, so the edit page is unchanged.

### 6. Shared AI helpers

The photo checks move to `src/lib/server/ai/photo.ts`, and the client, error classification and one-retry loop move to `src/lib/server/ai/model.ts`. Recipe import uses them with no behavior change; its existing specs must pass with only import paths changed.

The model stays `claude-haiku-5-5`, as for recipe photos.

### 7. The AI rule

New wording for `CLAUDE.md` and `openspec/config.yaml`: calorie and macro numbers come from the `foods` table, never from the model. One exception: a label read may copy numbers printed on a US Nutrition Facts label into the food form, where the user reviews them before saving. The model never estimates or fills in a nutrient value.

## Risks / Trade-offs

- [A misread digit looks plausible] → The review says to compare with the package, the `mismatch` notice catches large calorie errors, and the form's limits catch impossible ones. A small misread of one nutrient can still get through.
- [1 mL as 1 g is wrong for oil (about 8%) and syrups] → The notice says it is an estimate and the field is editable. The saved food does not record it.
- [The model may take a Canadian or other look-alike label as US] → Its values are also per serving, so the numbers are still right; the refusal is best effort.
- [Moving shared helpers could break recipe import] → Existing specs stay as they are, and QA repeats a photo import check within its budget only if review finds a behavior change.
- [During rollout or after a rollback, old code meets a serving name such as "2/3 cup"] → It shows "1 2/3 cup", and refuses an unchanged edit because the unit seems to exist twice. No stored data is damaged.

## Migration Plan

1. One additive migration adds the two `import_usage` columns. The existing workflow runs it on Neon `dev` at the develop merge, and on production at release.
2. Rollback: revert the code. The columns are harmless.
