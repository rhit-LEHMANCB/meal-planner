## Why

Plain ingredients often get no food, or the wrong one, so recipe calories stay partial (issue #57). Food search requires every typed word in the food's name and ranks names that start with the first word typed, but USDA names start with the food, not the descriptor: "kosher salt" cannot find "Salt, table", "ground coriander" cannot find "Spices, coriander seed", "whole milk" ranks yogurts first, "medium ripe avocados" finds nothing and "200 g spaghetti" matches "Spaghetti, spinach, dry". Manual food search, recipe form suggestions and AI matching at import all share this search.

## What Changes

- Search words are split into core words and descriptors ("kosher", "ground", "fresh", "boneless", "ripe", …). A food must contain every core word; descriptors are optional but rank a food higher when it has them. A query of descriptors only treats them as core words.
- Results are ranked in code (pure, `src/lib/domain/food-search.ts`): own foods first, then a common ingredient's known USDA food, then foods by how much of the name's leading part ("Milk" in "Milk, whole"; "coriander seed" in "Spices, coriander seed") the query covers, typed descriptors, fewer extra leading words, fewer processed or branded forms, plain forms ("raw", "plain", "fresh"), whole-word matches and shorter names.
- A short table of common ingredients names the plain USDA food for each ("kosher salt" → "Salt, table", "spaghetti" → "Pasta, dry, enriched", "rice" → uncooked long-grain white rice), checked against the seed by a spec. Own foods never match through it.
- Recipe suggestions and AI candidates (not manual search) fall back to foods with only some of the core words when fewer than three foods have them all ("greek kale" → "Kale, raw"). A suggestion from such a partial match is made only when its leading part is the query's last word and it has at least half the words.
- One database query per search still reads the candidates (at most 150) before ranking, so the number of searches per request does not grow.
- `searchStem` also stems "berry" to "berr", so "blueberry" finds "Blueberries, raw". "ripe" joins the words removed from ingredient names.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `foods`: search matches core words, treats descriptors as optional, and ranks by the food's leading name part and common ingredients.
- `recipes`: suggestions use the improved search, with a partial-match fallback and a confidence rule.
- `recipe-import`: AI candidates come from the same search, with the partial-match fallback.

## Impact

- New: `src/lib/domain/food-search.ts` and its spec (with a table of about 80 common ingredients and their expected USDA foods, read from `drizzle/0006_usda_sr_legacy.sql`).
- Changed: `FoodStore.search` (new `rankedSearch`, `partial` option), `FoodStore.suggest`, the AI matcher's candidate search, `searchStem` and `singular` in `src/lib/domain/food-match.ts`, `CLAUDE.md`.
- No schema change, no new dependencies. Each search reads up to 150 names instead of 20 (issue #59 tracks search cost).
- Calories and macros still come only from the `foods` table.
