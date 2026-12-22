# Lifecycle: food-search-plain-foods

- Branch: `fix/food-search-plain-foods` (PR #66)
- Stage: **complete (archived automatically on 2026-12-05 after the production release `2617502`)**
- Review round: 2 of 3
- QA cycle: 1 of 3
- Started: 2026-12-04

Lighter run requested by the user (2026-12-04): "do a lighter version of /dev-lifecycle just without the spec stuff". No interview or Gate A; the change was implemented from GitHub issue #57 in its own session, and the user's request authorizes stages 4 to 7 (review, merge PR #66 into `develop`, QA on the dev site, production PR).

## Interview summary

Skipped (lighter run). Source: issue #57.

## Gate A

Skipped by the user's request. The request is the authorization for stages 4 to 7.

## Preflight

| Check | Result |
| --- | --- |
| GitHub backend | `gh`, logged in, scopes `repo` and `workflow` |
| Push to origin | ok (branch pushed, PR #66 open) |
| CI on PR #66 | green (user) |
| Playwright `qa` project and browsers | ok |
| QA credentials | `.env.qa` copied from the main checkout (gitignored) |
| Dev site `/api/health` | `{"db":"ok"}` |
| Local checks | lint, check, check:migrations, tests (886, integration on Neon dev), build, check:server pass |

## Review rounds

- Round 1: 0 blockers, 1 major, 2 minors, 1 nit. Major fixed: an own food matching only some words ranked above shared full matches and the alias, so `suggest` could return nothing for "olive oil" when the user owns "Olive tapenade"; partial matches now rank after every full match, own first only on a tie (spec and integration tests added). Minor fixed: integration tests now cover suggestions for avocados, spaghetti and italian parsley and AI candidates. Nit fixed: local `count` renamed `matchCount`. Minor deferred: the SQL pool and the ranker match words by separate rules (guarded by the pool simulation and the seed table).
- Round 2: 0 blockers, 0 majors, 5 minors, 1 nit. Review loop exits. Fixed: dead alias key "confectioners sugar" (plus a spec that every key is singular), a misleading integration test title, an explicit "rice before Crackers, rice" ordering test, and the SQL pool now orders full matches before own partial ones. Checked and kept: "curry" and "pastry" top hits are unchanged by the new "y" stem. Deferred: a pure test that applies the SQL pool cap to the seed; `rankedSearch` and `kind` are public mostly for tests.

## Deferred findings

- One-word category searches ("chicken", "cheese", "pepper") lead with an arbitrary variant.
- "frozen peas" prefers edible-podded peas; "chicken noodle soup" leads with ramen.
- Search reads up to 150 rows per query (issue #59).

## QA report

- Deployed commit: `9b9cbf1` on `develop` (PR #66 merged after review round 2), dev site.
- QA cycle 1 of 3, 2026-12-04, independent agent. Result: **PASS**, 26 of 26 Playwright tests (`tests/qa/food-search-plain-foods`, run with `--workers=1`).
- Evidence: branch `qa-evidence/food-search-plain-foods` ([screenshots](https://github.com/rhit-LEHMANCB/meal-planner/tree/qa-evidence/food-search-plain-foods/openspec/changes/food-search-plain-foods/qa/screenshots)). Do not merge it.

| Capability | Scenario | Result |
| --- | --- | --- |
| foods | Search finds a custom food | pass |
| foods | No match (still offers Create) | pass |
| foods | Plural matches singular ("eggs") | pass |
| foods | Name starting with the word ranks first ("rice") | pass |
| foods | Descriptor not required ("kosher salt", "ground coriander") | pass |
| foods | The food's own name ranks above foods made with it ("whole milk") | pass |
| foods | Common ingredient ("spaghetti") | pass |
| foods | Own food still first ("Salt flakes" + "kosher salt") | pass |
| foods | Another user's custom food not in search | pass |
| recipes | Plain food suggested (avocados, spaghetti, kosher salt) | pass |
| recipes | Fewer words ("italian parsley") | pass |
| recipes | Weak partial match not suggested ("vanilla bean paste") | pass |
| recipes | No suggestion found | pass |
| recipes | Accept a suggestion, ignored suggestion not saved | pass |
| regression | Sign in; every top-level page and the new-recipe and new-food forms load without page errors | pass |
| recipe-import | Plain foods offered, rows matched (AI) | not covered: paid AI calls |

Failures: none. The agent fixed two test bugs while writing the specs. Observations: the tail after the top hit is loose for "kosher salt" (salt pork, salted snacks) and "ground coriander" (seasoning mix), which is low severity.

## Verification checklist for the human

1. **AI import with plain foods** (high). Dev site, /recipes/import, paste text: "1 cup whole milk", "1 tsp kosher salt", "1 lb ground turkey", "1 yellow onion", "2 medium ripe avocados". Expect milk linked to "Milk, whole, 3.25% milkfat, with added vitamin D" and salt to "Salt, table", both marked "AI match", and the others linked sensibly. This costs one AI import and one match run.
2. **Match with AI on the edit form** (high). Rows "200 g spaghetti", "1 tsp ground coriander", "italian parsley", "vanilla bean paste". Expect "Pasta, dry, enriched", "Spices, coriander seed" and "Parsley, fresh", and the vanilla paste row left alone or linked sensibly.
3. **Everyday search relevance** (medium). In the plan's Food tab and on recipe rows, try about 15 pantry items you use. Expect the plain food first or near the top.
4. **Calories of a familiar recipe** (medium). Accept the suggestions on a recipe you know and compare the calories per serving with what you expect.
5. **Production-only check** (medium). After the release, search "kosher salt" and "whole milk" on production and check that the plain foods lead. Same data and code; no new environment variables or migrations.
6. **Suggestion row on a phone** (low). /recipes/new with "medium ripe avocados": the suggestion chip and its Use, Dismiss and Other food buttons wrap and are tappable.

## Archive
Archived automatically on 2026-12-05 after the production release `2617502` ([workflow run](https://github.com/rhit-LEHMANCB/meal-planner/actions/runs/47478753919)). That marks this lifecycle complete.
