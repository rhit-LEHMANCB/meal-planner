# Proposal

## Why

Adding a packaged food means typing up to 15 numbers from its Nutrition Facts label. The app already reads recipes from photos, so it can read the label too and leave the user only to check the numbers and name the food.

## What Changes

- **My foods > Add food** gets a "Fill from a label photo" panel. The app reads a photo of a US Nutrition Facts label and fills the food form: serving size, serving name, calories, macros and the 11 extra nutrients. The user reviews it, types the name and saves. Nothing is saved before that.
- The model **copies printed numbers only**. Anything missing or unreadable stays blank, and notices point out what to check.
- A serving given only in mL counts **1 mL as 1 g**, with a notice.
- Label reads have their **own limit of 20 per user per UTC day**. They share the 10 second spacing with recipe imports.
- The shared food form **divides a serving by its amount**: "2/3 cup" at 55 g makes "cup" 82.5 g (today it makes "cup" 55 g). This applies to typed labels too, everywhere the form appears. Saved foods are not changed.
- The project's AI rule is reworded to allow this one case, in `CLAUDE.md` and `openspec/config.yaml`.

Not included: the plan, recipe and quick log dialogs; the edit page; non-US labels; front-of-package photos; barcodes; ingredient lists.

## Capabilities

### New Capabilities

- `label-import`: filling a new food's form from a photo of its US Nutrition Facts label, with a review before saving, visible gaps, and limits on AI use.

### Modified Capabilities

- `foods`: a serving name may carry an amount ("2/3 cup"), and the unit it creates weighs one of that unit.
- `recipe-import`: the 10 second spacing between imports also counts label reads.

## Impact

- **Schema (additive):** `label_count` (integer, default 0) and `label_day` (nullable date) on `import_usage`. `foods.serving_name` may now hold an amount; its type does not change.
- **New code:** a label reader in `src/lib/server/ai`, pure label-to-form mapping in `src/lib/domain`, and a photo panel component.
- **Changed code:** `/foods/new` (named actions), `food-form.ts`, the places that show a serving name, `import-usage.ts`, and the photo and model-call helpers now shared with recipe import.
- **Cost:** one `claude-haiku-5-5` call per read, or two when a temporary API error is retried.
- No new dependencies, secrets or environment variables.
