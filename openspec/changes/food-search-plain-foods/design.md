## Context

`FoodStore.search` filtered with one `ILIKE '%stem%'` per typed word and ordered in SQL. USDA SR Legacy names put the food first and descriptors after ("Milk, whole, 3.25% milkfat, …"), and the database has no notion of which words describe the food. Three callers share the search: manual search (`/plan/foods`), recipe suggestions (`suggest`, top hit only) and AI candidates (8 per row).

## Goals / Non-Goals

**Goals:** plain foods come first for common ingredients; nothing that worked gets worse; own foods first; visibility unchanged; ranking testable without a database; no more searches per request.

**Non-Goals:** full-text search, trigram indexes or a migration; synonyms beyond a short table; changing how the AI chooses among candidates; reducing search cost (issue #59).

## Decisions

- **Rank in code, narrow in SQL.** SQL returns a pool (alias foods, foods with every core word and, for fallback, foods with a word starting with a core word), ordered coarsely (own, alias, full match, word-start count, name-start count, length) and limited to 150. `rankFoods` (pure) orders the pool. A simulation over all 7,793 USDA names showed no top hit among the spec's ingredients changes between a 150-row pool and ranking every food. Alternative considered: an in-memory cache of shared foods. Rejected: it adds invalidation and process memory for little gain at this size.
- **Descriptors are soft, not removed.** "ground beef" still prefers "Beef, ground, …" and "canned tomatoes" prefers canned ones, while "ground coriander" and "kosher salt" no longer require the descriptor.
- **Leading name part.** The first comma-separated part, or the first two when the first is a category ("Spices", "Cheese", "Nuts", "Fish", "Cereals", "Leavening agents", …). Parenthesised asides do not count. "Oil", "Soup" and "Sauce" are not categories, so "avocado" does not prefer "Oil, avocado".
- **Common ingredients table.** Some plain foods cannot be found by words at all ("spaghetti" is "Pasta, dry, enriched") or are one of many equal matches ("rice", "flour", "sugar"). A table keyed by the typed words (singular), then the words without size and preparation words, names one shared food. Own foods never match through it. A spec checks every name exists in the seed.
- **Partial matches only for suggestions and AI.** Manual search keeps "No foods match" and "Create …" for a new food's name; QA relies on it. Suggestions and AI benefit from "italian parsley" → "Parsley, fresh". Partial matches need a core word of at least three letters, and a suggestion from a partial match needs the last core word as a whole word in the leading part and at least half the core words.

## Risks / Trade-offs

- [Pool of 150 rows per search instead of 20] → more bytes per search; the recipe form runs up to 50. Tracked in #59; the pool keeps the count of queries unchanged.
- [The table picks one variant, e.g. salted butter, 80/20 beef] → it is a starting suggestion the user can change; the AI still sees eight candidates.
- [Heuristic word lists] → covered by the spec table of common ingredients; additions go with a spec row.
