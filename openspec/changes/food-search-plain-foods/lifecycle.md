# Lifecycle: food-search-plain-foods

- Branch: `fix/food-search-plain-foods` (PR #66)
- Stage: 5 Ship to develop
- Review round: 2 of 3
- QA cycle: 0 of 3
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

(filled in stage 6)

## Verification checklist for the human

(filled in stage 7)
