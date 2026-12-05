---
name: solve-story
description: Run a small fix or story (usually a GitHub issue) from code to a production PR without the OpenSpec interview and proposal - implement on a branch from develop, open a PR, independent code review (max 3 rounds), merge to develop, independent agent-run Playwright QA on the dev site, and a production PR with a QA report for a human to verify and merge. Use when the user says "solve story", "solve-story", "solve issue N end to end", or asks for a lighter dev lifecycle for a small change. For new features that need an interview and a spec proposal, use dev-lifecycle instead.
allowed-tools: Bash(gh:*), Bash(git:*), Bash(npm:*), Bash(npx:*), Bash(neon:*)
metadata:
  version: '1.0'
---

A lighter `dev-lifecycle` for small fixes and stories: no interview, no OpenSpec proposal and no Gate A. The user's request to solve the story is the authorization for every stage up to the production PR. The source of truth for what "done" means is the story itself (the GitHub issue, or the user's words), not a spec proposal.

Read `.claude/skills/dev-lifecycle/SKILL.md` once for the shared rules, the GitHub backend table and the halt procedure; everything there applies unless this file says otherwise. Its references (`reviewer-prompt.md`, `qa-guide.md`, `qa-report-template.md`) are reused as described below.

## Shape of a run

```
1 Understand ─► 2 Implement ─► 3 PR + review (≤3) ─► 4 Merge to develop ─► 5 QA on dev (independent)
                                                                                     │
                                              6 Production PR + QA report ──► GATE (human merges)
```

Stages 1 to 6 run without stopping for questions. Ask only in stage 1, and only when the story leaves a decision that is genuinely the user's (two reasonable behaviors, a cost such as paid AI imports). Otherwise pick the sensible default and write it down.

## Rules that hold in every stage

- **Never merge to `production` and never deploy to it.** A human does that.
- The request authorizes: a branch and PR for this story, merging that PR into `develop` once review and CI pass, QA against the dev site, and the production PR. Nothing else: no unrelated merges, no force-push, no other branches.
- **QA and tests touch the dev environment only** (dev site, dev Firebase project, Neon `dev` branch, all in the Deployment section of `CLAUDE.md`). Never production URLs, database URLs or credentials.
- **Never print or commit secrets.** QA credentials come from the gitignored `.env.qa`; in a fresh worktree, copy it from the main checkout (first entry of `git worktree list`). The integration test database is the Neon `dev` branch: `neon connection-string dev --project-id <id> --pooled` into `TEST_DATABASE_URL`, never printed.
- Ask before spending paid AI imports (`QA_AI_IMPORTS=1`).
- Follow `CLAUDE.md`: pure logic in `src/lib/domain` with Vitest specs, owner id on every store method, additive migrations, update `CLAUDE.md` where behavior it describes changes.
- **State lives in the PR description**, in a `## Lifecycle` section (stage, review round n of 3, QA cycle n of 3, deferred findings), updated with `gh pr edit` at the end of every stage. Before the PR exists, keep it in the session.
- Use the repo's Node (`.nvmrc`); if the machine has another version, run Node 24 from a scratch install rather than relaxing `engine-strict`.

## Stages

### 1. Understand

Read the story (`gh issue view <n>`) and the code it names. `git fetch origin` and branch from the current `origin/develop` (`fix/<slug>` or `feat/<slug>`). Write down the acceptance criteria as a short list of WHEN / THEN checks taken from the story; they replace the delta specs for review and QA. Capture a **before** baseline of the behavior if the story is about results or output (it goes in the PR).

### 2. Implement

Tests are written with the change: a Vitest spec for every new pure function, integration specs against the Neon `dev` branch when stores change. Before leaving this stage, `npm run lint`, `npm run check`, `npm run check:migrations`, `npm test`, `npm run build` and `npm run check:server` must pass locally. Commit in small logical commits.

OpenSpec is optional here. If the change alters behavior that `openspec/specs/` describes, either update the spec through a small change folder (proposal, delta specs, tasks all ticked, so the archive workflow picks it up) or, for tiny fixes, note in the PR that the specs are unaffected. Do not run the interview or wait for proposal approval.

### 3. PR and review loop, max 3 rounds

Push and open a PR into `develop` that links the story (`Fixes #n`), lists the acceptance criteria, shows before and after where it applies, names known gaps, and ends with the generated-by line.

Review rounds follow `dev-lifecycle` stage 4 with `references/reviewer-prompt.md`, except that the reviewer's "intended behavior" material is the story text and the acceptance criteria (plus any OpenSpec change folder, if one was written). A **new** `Explore` agent on `sonnet` each round, never resumed, given only that material and the diff. Fix every blocker and major (or record why not in the PR's Lifecycle section), re-run the local checks, push. Exit when a round has no blockers or majors; still open after round 3: halt.

### 4. Merge to develop

Wait for the PR's required `verify` check (`gh pr checks --watch`). Fix and retry up to 2 times; a behavior-changing fix gets one more review round (counts toward the 3). Merge with a plain merge commit (`gh pr merge --merge`). Never `--admin`. Refused or blocked: halt.

### 5. QA on the dev site, independent

Wait for the `App Hosting - Rollout (lehman-meals/us-east5/meal-planner-dev)` check run on the merge commit and for `<dev URL>/api/health` to return `{"db":"ok"}` (retry the rollout once, as in `dev-lifecycle`, then halt as a deploy problem).

Start a **new** QA agent (`general-purpose`, `sonnet`) with only: the dev URL, the story text and acceptance criteria, and `.claude/skills/dev-lifecycle/references/qa-guide.md`. Not the diff, review notes or your reasoning. Its specs go under `tests/qa/<slug>/` and its screenshots under a scratch folder (not the repo); it returns a report in the format of `qa-report-template.md`, with recommended human tests.

Triage like `dev-lifecycle` stage 6: `app bug` → fix branch, stages 2 to 4 with one review round, fresh QA (cycle +1); `test bug` → fresh QA agent (cycle +1); `environment` → halt. At most 3 QA cycles.

QA specs that pass and are worth keeping are committed to `tests/qa/<slug>/` in a follow-up PR into `develop` (merged under the same authorization once CI passes), so the behavior stays covered.

### 6. Production PR and the human gate

1. Push screenshots (compressed, about 200 KB each at most) to a throwaway branch `qa-evidence/<slug>` and link them from the report. Do not merge it.
2. Open a PR from `develop` into `production` with `--base production --head develop`: the story link, a change summary, review history, the QA report with screenshots, and a **human verification checklist** ranked by risk (from the QA agent's recommended human tests, plus production-only risks). If `develop` holds other unreleased work, say so in the PR and list it.
3. Notify the user (`PushNotification`, if available). End the run.

The human reviews, tests and merges. Do not merge, deploy or delete the evidence branch. When the user returns after the merge: confirm the production rollout, check that any OpenSpec change was archived by `openspec-archive.yml`, file issues for deferred findings, delete `qa-evidence/<slug>`.

## Halt

As in `dev-lifecycle`: stop, push work in progress (no force-push), record HALTED, the stage, the reason, evidence and the next human step in the PR's Lifecycle section (or a draft PR or issue if none exists), notify, and end the run.
