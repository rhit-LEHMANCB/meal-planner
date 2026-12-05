# Tasks

Fixes issue #57. No schema change.

## 1. Pure logic

- [x] 1.1 `src/lib/domain/food-search.ts`: `planSearch` (core words and descriptors, common-ingredient alias) and `rankFoods` (own first, alias, full then optional partial matches, leading name part, descriptors, processed and branded forms, length; `confident` for suggestions). Verify `food-search.spec.ts`: a table of about 80 common ingredients against the USDA seed names, every alias exists in the seed, own foods first, partial fallback only when asked, weak partial matches not suggested.
- [x] 1.2 `food-match.ts`: `searchStem` stems "berry" to "berr"; `singular`; "ripe" is a size or preparation word. Verify `food-match.spec.ts`.

## 2. Server

- [x] 2.1 `FoodStore.rankedSearch`: one query for a pool of at most 150 candidates (alias, all core words, word starts for partial), ranked by `rankFoods`; `search` wraps it with a `partial` option. Verify `foods.integration.spec.ts` on the Neon `dev` branch: issue #57 foods, own foods first, other users' foods hidden, wildcards literal, limits.
- [x] 2.2 `suggest` uses partial matches and only confident top hits; the AI matcher asks for partial candidates. Verify `foods.integration.spec.ts` (suggestions) and `ai/food-match.spec.ts`.

## 3. Docs and checks

- [x] 3.1 `CLAUDE.md`: the food search description. Verify it matches the code.
- [x] 3.2 Run `npm run lint`, `npm run check`, `npm test` (with `TEST_DATABASE_URL` on dev), `npm run build`, `npm run check:server` and `npm run check:migrations`. Verify all pass.
