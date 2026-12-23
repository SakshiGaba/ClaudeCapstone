# Pipeline State

> Read this file first in any session. Update it immediately after finishing
> a stage. This is the single source of truth for "where are we."

**Active story:** ITEMS-101 — Categorize and Filter Items
**Current stage:** 7 — Verification (next; not started). Re-run on `rerun/items-101-e2e`: Stage 6 complete, MF-4 deferred to Stage 8.
**Last completed stage:** 6 — Code Review (re-run; MF-2 closed as documented limitation, MF-3 closed, MF-4 open until Stage 8). The first-run status below is kept for history.

## Stage log

| Stage | Artifact | Status | Commit |
|---|---|---|---|
| 1. Requirements | `docs/plans/requirements.md` | ✅ Complete — clarified & committed | `1e87fcb` |
| 2. Architecture | `docs/plans/architecture.md` | ✅ Complete — confirmed, committed, revised per Design Review | `f13efd2`, revised `52b152d` |
| 3. Design Review | `docs/plans/design-review.md` | ✅ Complete — reviewed & agreed & committed | `52b152d` |
| 4. Implementation Planning | `docs/plans/impl-plan.md` | ✅ Complete — confirmed & committed | `ada9a6d` |
| 5. Implementation | (source diffs) | ✅ Complete — T1-T12 all done | `48108be` (T1), `37a9b0d` (T2), `0227677` (T3), `064dac1` (T4), `4aa9362` (T5), `bbcf503` (T6), `3280893` (T7), `7a8a500` (T8), `c2a1cb7` (T9), `e5253d8` (T10), `e85a4f2` (T11), `9565b9c` (T12) |
| 6. Code Review | `docs/plans/code-review.md` | ✅ Complete — reviewed, 2 must-fix items agreed & fixed, committed | `64e4948` (fix), `764bc4d` (code-review.md) |
| 7. Verification | `docs/plans/verification-report.md` | ✅ Complete — 13 full-suite runs total across 2 passes, 3 traceability-gap tests added, flake mitigated, README.md gap found+fixed+independently reverified | `e2bd89a` (tests+config), `5facad8` (report v1 + DoD), `7936392`/`1bbef7d` (out-of-band README.md fix + `/verify` command update — confirmed authorized by human), `2bfad80` (fresh re-run, report v2) |
| 8. PR | [PR #1](https://github.com/SakshiGaba/ClaudeCapstone/pull/1) | ✅ Complete — open, mergeable_state: clean | `1da0c72` (feature branch), retroactive reset `7be2d4f` (main) |

## Open items carried forward

- **Stale `server/db/app.db` from T12's load-test — resolved at Stage 7
  (2026-09-12):** confirmed at Stage 6 that a leftover load-test DB
  (10k+ items) causes real (non-flaky) Playwright failures via slow/timed-out
  `<li>` locator waits, not the contention flake below. Stage 7 started every
  run from a freshly reset DB per this note; no longer an open item, but
  worth remembering for any future full-suite run made shortly after
  `load-test.js` has been run.

- **Pre-existing Playwright worker/DB-contention flake — characterized and
  mitigated at Stage 7 (2026-09-12):** the original `can delete an item`
  test (predates this story, unmodified by any T1-T12 commit) failed
  intermittently across repeated full-suite runs (~1-in-8 observed rate
  across 8 runs total this stage, consistent with Stage 5's ~1-in-3
  observation) — `fullyParallel: true` workers contending on the single
  shared SQLite file, not a defect in any T1-T12/verification code. Agreed
  with human: added `retries: 1` to `playwright.config.js` (commit
  `e2bd89a`) as a low-risk mitigation. 3 clean 16/16 runs confirmed since.
  No longer open — see `docs/plans/verification-report.md` §1 for full detail.

- **T5 filter-dropdown option-list quirk — resolved at T6 (2026-09-12):**
  T5's `filterOptions` was derived only from currently-loaded `items`. When
  T6 (empty state) was implemented and tested, this surfaced as a real
  FR-5 violation, not just a cosmetic quirk: filtering to a category and
  then emptying it made the `<select>` visually snap back to "All" (no
  matching `<option>` left in the DOM), even though the underlying `filter`
  state and fetched data were still correct for the selected category.
  Fixed as part of T6's commit (`bbcf503`) per human decision: `filterOptions`
  now always unions in the current `filter` value, so the dropdown stays
  visibly on the selected category even with zero matching items. No
  longer an open item — noted here for traceability only.

- **Whitespace-only category conflict (found on Stage 1 re-run, 2026-09-12):**
  the source story's AC #7 says a whitespace-only category should be
  **rejected** with a validation message (same treatment as >50 chars), but
  the committed `docs/plans/requirements.md` FR-7 says whitespace-only is treated
  as "no category provided" and silently **defaults to `Uncategorized`**
  (per FR-1). These are contradictory for the same input
  (`category: "   "`). Requirements were left as committed (FR-1/FR-7 stand:
  default-to-Uncategorized wins) rather than re-opening Stage 1, per human
  confirmation ("you are right" — acknowledging the conflict without
  requesting a rewrite). **Architecture/Implementation should build to FR-7
  as written**, but flag this discrepancy again before Stage 6 (Code Review)
  so it doesn't surprise verification against the story's literal AC text.
  **Update:** carried into `architecture.md` §8 as an explicit Design
  Review risk, so it's now tracked in two places by design — not lost.
  **Resolved at Stage 3 (2026-09-12):** re-confirmed with human as a
  binding decision, not just a note for later — FR-7 stands
  (whitespace-only → `Uncategorized`). See `docs/plans/design-review.md` §2/§3.
  Implementation and Code Review should treat this as settled.

- **Design Review must-address items resolved into `architecture.md`
  (2026-09-12):** input type-checking added — non-string `name`/`category`
  (body) and non-string `category` (query param) must be rejected with
  `400` before any `.trim()`/comparison, to avoid uncaught-exception `500`s
  on malformed input (ties to NFR-4). See `architecture.md` §3/§4/§6 and
  `docs/plans/design-review.md` §2 finding.

- **Design Review should-note items — planned into `impl-plan.md` at Stage 4
  (2026-09-12), no longer just carried notes:**
  1. Migration-startup failure behavior (fail-fast) — folded into **T1** as
     an explicit implementation requirement.
  2. NFR-1 (200ms/10k items) load-test — **T12**, its own task
     (`server/scripts/load-test.js`). Per human decision, **T12 blocks
     Stage 8 (PR)** — its measured numbers are required Test Evidence, not
     a post-merge fast-follow.
  3. The "All" filter sentinel is client-only — folded into **T3** (server:
     never special-case any literal string) and **T5** (client: omit the
     param for "All") as explicit acceptance criteria.

- **Stage 4 task list for Stage 5 to pick up, in dependency order:** T1
  (schema/migration) → T2, T3 (server endpoints, can proceed in either
  order once T1 is done) → T4 → T5 → T6 → T7 (client, strictly sequential)
  → T8, T9, T10, T11 (Playwright specs, each gated on its feature task) →
  T12 (load-test, gated on T1+T3, blocks Stage 8). Full detail, file
  paths, and acceptance criteria in `docs/plans/impl-plan.md` §2-3.

## Approvals

Human approval is required before any scope-defining artifact is written (requirements, architecture, design review, plan, code review, verification report). There is no approval hook in this repo; approval is enforced by the agent procedure and by human review before commit.

| Stage | Artifact | Approved by | Confirmation (quoted) |
|---|---|---|---|
| 1 | docs/plans/requirements.md (ITEMS-101 revision, 2026-12-23) | Human, answered in the orchestrator's question dialog (Q1-Q4) | "1. Action for docs/plans/requirements.md: REVISE ITEMS-101. Replace the file on this branch (rerun/items-101-e2e). The human has accepted that this overwrites the merged version on this branch." / "2. Whitespace-only category: DEFAULT to Uncategorized (FR-7 as written). Do not switch to reject." / "3. Filter dropdown with case variants: ONE option per category, ignoring case, using the first-seen spelling." / "4. 50-character limit: count AFTER trimming (FR-7 as written)." |
| 2 | docs/plans/architecture.md (ITEMS-101 re-run, revision 2, 2026-12-23) | Human, answered Stage 2 questions Q0-Q7 via the orchestrator (all recommended options chosen) | "Q0: REVISE. Rewrite docs/plans/architecture.md in place as a revision that describes the as-built system plus the gap fixes. Git keeps the first-run version." / "Q1: Add GET /api/categories returning distinct categories across all items, deduplicated case-insensitively. Client dropdown uses it." / "Q2: Label each case-insensitive group with the spelling from the lowest-id item (oldest) with that category." / "Q3: ASCII-only case folding on server (SQLite LOWER) and client. Document as a known limitation. No category_key column." / "Q4: The client 'All' option uses an EMPTY value (client-only sentinel). Any category string, including 'All', can be selected. Server does not reject it." / "Q5: GET /api/items trims the category query value after the type check." / "Q6: The 50-character limit counts Unicode code points (e.g. [...s].length), not UTF-16 units." / "Q7: Gate app.listen() on migration completion. Keep fail-fast exit on migration error." |
| 3 | docs/plans/design-review.md (ITEMS-101 re-run, overwrite of first-run file, 2026-12-23) | Human, answered Stage 3 findings via the coordinator (Q1-Q11) | "Q1: OVERWRITE docs/plans/design-review.md (first-run version stays in git history)." / "Q2: AGREE: add the empty-state and dropdown 'All' check change to architecture §3 (App.js) and §4 Flow B." / "Q3: AGREE: define one migration completion point both branches reach; app.listen() only there; keep fail-fast." / "Q4: REOPENS Q2. The label for a case-insensitive group is the spelling from the NEWEST item (highest id) in that group. Update architecture §4/§6 and the Q2 row to say so, note the decision reopened Q2, clarify FR-2 wording in requirements.md to say newest, and note the label can change as items are added." / "Q5: YES: FR-2 note in requirements.md pointing to the ASCII-only known limitation." / "Q6: YES: SQLite LOWER() check as a verification step before the PR Known Limitation; record result in architecture §8.1." / "Q7: YES: Stage 4 must add a measurement task for GET /api/categories." / "Q8: YES: stale-response guard for loadItems and fallback when the categories fetch fails." / "Q9: Union option is SORTED with the other options, by the same key." / "Q10: YES: tests for listen gating, fail-fast on migration error, and blank-query mapping to Uncategorized, added to architecture §7." / "Q11: Stage 2 commit hash is d658def (already corrected in the state log)." |
| 3a | docs/plans/architecture.md (design-review amendments, rev 2 per Stage 3) | Human, via the same Stage 3 answers (Q2-Q4, Q6-Q10) | "Update architecture §4/§6 and the Q2 row to say newest (reopens Q2)." / "Add the empty-state and dropdown 'All' check change to architecture §3 (App.js) and §4 Flow B." / "Define one migration completion point both branches reach; app.listen() only there." / "Record the LOWER() result in architecture §8.1 when known." / "Stage 4 must add a measurement task for GET /api/categories." / "Stale-response guard for loadItems and fallback when the categories fetch fails." / "Union option is sorted with the other options, by the same key." / "Add listen-gating, fail-fast and blank-query tests to architecture §7." |
| 3b | docs/plans/requirements.md (FR-2 clarification, design-review amendment) | Human, Stage 3 answers Q4-Q5 | "Clarify FR-2 wording in requirements.md to say newest." / "FR-2 note in requirements.md pointing to the ASCII-only known limitation: YES." |
| 4 | docs/plans/impl-plan.md (ITEMS-101 re-run, rev 2 delta R1-R16, 2026-12-23); doc-only correction to docs/plans/architecture.md §2 (line 32) and §7 NFR-4(b) | Human, confirmed the R1-R16 task list and answered Stage 4 questions 1-8 via the coordinator | "Human confirmed the R1-R16 task list (rev 2 delta)." / "1. Overwrite docs/plans/impl-plan.md (first-run version stays in git history)." / "2. Ordering: LAYER-COMPLETE (server, then client, then tests, then load test)." / "3. DB_PATH env override in server/index.js, used only by tests. Default path unchanged." / "4. Startup tests in a NEW file tests/startup.spec.js that spawns its own server on another port. Shared webServer on port 5000 untouched." / "5. Listen-gating assertion: ACCEPT the weaker deterministic check (first response from a server on a pre-migration DB already includes the category column)." / "6. R15 (startup tests) BLOCKS Stage 8." / "7. Doc-only correction: YES. Change architecture.md §2 (line 32) and §7 NFR-4(b) from oldest to newest before the Stage 4 commit." / "8. Load-test seed: YES, include case-variant categories so GET /api/categories timing exercises the dedupe path." |
| 6 (re-run) | docs/plans/code-review.md (ITEMS-101 re-run, overwrite of first-run file, 2026-12-23, reviewed at 285256f) | Human, answered Stage 6 questions via the coordinator | "1. Overwrite docs/plans/code-review.md (first-run version stays in git history)." / "2. MF-1 (App.js loadItems status check and explicit error message, with a 500-stub Playwright test): AGREE." / "3. MF-2 (R15 g listen-gating test): MAKE IT DETERMINISTIC (hold an exclusive lock on the pre-migration DB during spawn, so a gated server exits Fatal and an ungated one answers). Needs its own verification." / "4. MF-3 (non-breaking npm audit fix in my-app/server, 9 runtime bumps, re-run suite, defer sqlite3 6.0.1): AGREE." / "5. MF-4 (correct the impl-plan and PR evidence: filtered timing not unchanged, 1,667 rows, record current numbers): AGREE." / "6. Test isolation on the real app.db: SHOULD-NOTE (Known Limitation)." / "7. Client react-scripts dev-toolchain audit: SHOULD-NOTE." / "8. DRY duplicated type checks and Uncategorized literal: SHOULD-NOTE." |
| 6b (re-run, re-verification) | docs/plans/code-review.md (Stage 6 re-verification of MF-1 to MF-4 at HEAD e9f9eeb, 2026-12-23) | Human, via the coordinator; re-verification done by the Stage 6 agent | "The developer has committed all four must-fix items on rerun/items-101-e2e: MF-3 58173a7 (npm bumps; qs deferred and documented, human chose 'commit partial and document', package.json unchanged); MF-1 54c88f2 (loadItems r.ok check, role=alert error, two page.route 500 specs); MF-2 f060262 (deterministic listen-gate test: exclusive lock, TCP accept probe; mutant fails 10/10, gated passes 10/10); MF-4 e9f9eeb (impl-plan R16 row corrected, fresh load-test numbers...)." / "Re-verify each fix against its acceptance criteria ... Mark each MF as Closed only if all its criteria pass. Mark Stage 6 complete only if all four are closed." / Outcome recorded by Stage 6 re-verification: MF-1 CLOSED; MF-2 OPEN (criterion 1 failed: 2 of 10 default-config runs, single-worker 10 of 10); MF-3 OPEN pending human acceptance of the documented qs deviation; MF-4 OPEN until Stage 8 PR Test Evidence. Stage 6 NOT complete. |
| 6c (re-run, decision) | docs/plans/code-review.md (MF-1 and MF-3 closed; MF-2 reopened; MF-4 open, 2026-12-23) | Human, via the coordinator | "MF-3: ACCEPT the documented qs limitation. Close MF-3 with qs recorded as a known limitation (express@4.22.2 pins qs ~6.15.1; override declined)." / "MF-2: INVESTIGATE THE ROOT CAUSE. Not serial mode. The developer is now investigating the port/temp interference. Keep MF-2 OPEN until the developer commits the fix and you re-verify it." / "MF-4: keep OPEN until Stage 8 (PR Test Evidence)." Status: MF-1 CLOSED, MF-3 CLOSED, MF-2 OPEN (flake evidence: 2 of 20 default-config test runs failed, both R15(g) at the accepted-connection assertion; 10 of 10 with one worker), MF-4 OPEN. Stage 6 remains open. |
| 6d (re-run, closing decision) | docs/plans/code-review.md (MF-2 closed as documented limitation; MF-4 deferred to Stage 8; Stage 6 complete, 2026-12-23) | Human, via the coordinator | "MF-2: KNOWN LIMITATION. Close MF-2 as a documented limitation (not a fix)." / "Keep MF-4 OPEN until Stage 8." / "Stage 6 can close once MF-2 is documented and MF-4 is recorded as deferred to Stage 8 with a clear reason." Evidence recorded in code-review.md section 5/7: lens default-worker 2 of 20 failed, one worker 10 of 10 passed; developer reproduction 0 of 40 failed; ruled out port reuse, shared temp paths, early lock release, TCP self-connect; concurrent Playwright runs an unverified candidate only; mutant still fails 10 of 10. Risk: false alarm about the gate under parallel load, not a product defect. MF-4 reason: PR Test Evidence does not exist until Stage 8. |

## Stage 5 task checklist (implementation, one task per /implement run)

| Task | Status | Commit |
|---|---|---|
| T1 — schema migration + index | ✅ Done | `48108be` |
| T2 — POST validation/defaulting | ✅ Done | `37a9b0d` |
| T3 — GET filter support | ✅ Done | `0227677` |
| T4 — client category input | ✅ Done | `064dac1` |
| T5 — client filter dropdown | ✅ Done | `4aa9362` |
| T6 — client empty state | ✅ Done | `bbcf503` |
| T7 — client delete-under-filter | ✅ Done (no code change needed — already satisfied by T5's loadItems default param) | `3280893` |
| T8 — Playwright add-with/without-category | ✅ Done | `7a8a500` |
| T9 — Playwright filter/empty-state | ✅ Done | `c2a1cb7` |
| T10 — Playwright delete-under-filter | ✅ Done | `e5253d8` |
| T11 — Playwright invalid-input coverage | ✅ Done | `e85a4f2` |
| T12 — load-test script (blocks Stage 8 PR) | ✅ Done — measured avg 142-146ms unfiltered / 26-28ms filtered at 10k items, both under the 200ms NFR-1 threshold | `9565b9c` |

## Known Limitations (from Stage 7, carry directly into Stage 8's PR)

- `server` npm audit: 1 critical + 4 high vulns, all in `sqlite3`'s
  build-time native-addon compile chain (`tar`/`node-gyp`/
  `make-fetch-happen`), not runtime; fix requires breaking `sqlite3` bump.
  Plus 1 moderate `qs`/`express` runtime vuln with a non-breaking
  `npm audit fix` available, not applied in this story's scope.
- `client` npm audit: 30 vulns, all in `react-scripts` build/dev tooling;
  shipped `react`/`react-dom` runtime deps have 0 findings. Standard CRA
  ecosystem debt, not addressed.
- DRY duplication (non-blocking): `category` type-check duplicated between
  `GET`/`POST` handlers in `server/index.js`; schema-migration logic
  duplicated (deliberately) between `server/index.js` and
  `server/scripts/load-test.js`.
- No Playwright spec for `DELETE` of a non-existent item ID (behavior is
  graceful, just untested; not required by NFR-4's enumerated list).
- Concurrent-boot migration safety: startup `ALTER TABLE` check assumes
  single-instance deployment; accepted architectural risk, not fixed
  (see `architecture.md` §8, `design-review.md` §3).
- Playwright worker/DB-contention flake on `can delete an item`: mitigated
  with `retries: 1`, not eliminated at the root (shared SQLite file across
  parallel workers).

Full detail and rationale for each: `docs/plans/verification-report.md` §5.

## Stage 8 retroactive branch surgery (2026-09-12)

All Stage 1-7 commits went directly to `main` (no feature branch existed
before Stage 1, as it should have). To open a genuine PR:

1. Created `feature/items-101-categorize-filter` at the tip of all
   existing work.
2. Added a commit on `main` (`7be2d4f`) resetting its tree content back to
   the original pre-Stage-1 baseline — verified zero-diff against
   `fa8b572 Initial commit` before committing. **Not a history rewrite** —
   a normal additive commit, safe to pull normally.
3. **First attempt was wrong:** opened PR #1 with the feature branch still
   based on `411f247` (before the reset commit). GitHub PRs use a
   three-dot diff (against the merge-base), so the PR only showed the one
   commit added after the branch point — not the full work. Caught this
   via the GitHub API (`mergeable_state: dirty`, `changed_files: 3`), not
   assumed success.
4. **Fixed:** rebased the feature branch (`git rebase --onto 7be2d4f
   fa8b572 feature/items-101-categorize-filter`) — replayed all 55
   commits onto the reset `main`, so the branch's merge-base with `main`
   is now `main`'s own tip. Force-pushed (safe — a branch we created, not
   shared `main`). Re-verified via the API: `mergeable_state: clean`,
   `mergeable: true`, 34 files / 23,333 insertions — the full real diff.

**Lesson for future stories:** branch *before* Stage 1, not after Stage 7.
`/open-pr`'s prerequisite check should catch this earlier next time.

## Notes for whoever/whatever picks this up next

- Requirements are locked (FR-1..FR-8, NFR-1..NFR-4). Architecture stage
  should design against those, not re-litigate scope.
- Repo push access: local commits succeed; pushing to
  `origin` (`https://github.com/SakshiGaba/ClaudeCapstone.git`) requires
  credentials not currently available in this environment — flag this to
  the human each time a stage commits, so they can push manually if needed.

## Re-run log (branch rerun/items-101-e2e)

| Stage | Artifact | Status | Commit |
|---|---|---|---|
| 1. Requirements (revision 2) | `docs/plans/requirements.md` | ✅ Complete — 4 human answers recorded, artifact rewritten | `e462cf3` |
| 2. Architecture (revision 2) | `docs/plans/architecture.md` | ✅ Complete — Q0-Q7 answered, both extra decisions accepted by human | `d658def` |
| 3. Design Review (re-run, incl. amendments 3a/3b) | `docs/plans/design-review.md` + architecture §§3-9 + requirements FR-2 | ✅ Complete — 2 must-fix + 8 should-note agreed; Q2 label reopened to newest | `2f75064` |
| 4. Implementation Planning (revision 2 delta, R1-R16) | `docs/plans/impl-plan.md` | ✅ Complete — R1-R16 confirmed, 8 questions answered | `76985f6` |
| 6. Code Review (re-run) | `docs/plans/code-review.md` | ✅ Complete (MF-4 deferred to Stage 8 by human decision) — MF-1 CLOSED; MF-2 CLOSED as documented limitation (not a fix); MF-3 CLOSED (qs known limitation); MF-4 OPEN until Stage 8 PR Test Evidence | `344abb1` (findings), `54c88f2` (MF-1), `f060262` (MF-2), `58173a7` (MF-3), `e9f9eeb` (MF-4), `25ab528` (status), closing commit `docs(stage-6): close MF-2 as documented limitation` |

## Stage 5 task checklist (re-run, layer-complete order R1-R16)

| Task | Status | Commit | Notes |
|---|---|---|---|
| R1 migration completion point + open callback | ✅ Done | `84b1fb0` | Playwright 16/16; open-error and fail-fast verified |
| R2 DB_PATH override | ✅ Done | `43aaab9` | Default path unchanged; temp DB verified; Playwright 16/16 |
| R3 code-point length | ✅ Done | `14e1fe4` | 50 emoji 201 / 51 emoji 400; Playwright 16/16 |
| R4 GET trim and blank mapping | ✅ Done | `258c674` | padded and blank queries verified; array 400 kept; Playwright 16/16 |
| R5 GET /api/categories | ✅ Done | `8130c0f` | newest spelling per group; ASCII-only split kept; sorted by LOWER; Playwright 16/16 |
| R6 empty-value All sentinel | ✅ Done | `bcaa003` | no literal All in logic; Stage 3 must-fix applied; Playwright 16/16 (dev server reused, see R7) |
| R7 dropdown from /api/categories, ASCII key, union entry | ✅ Done | `54e95b6` | fresh-start Playwright 16/16; R9 spec update folded in |
| R8 stale guard and categories fallback | ✅ Done | `df506a7` | browser-verified stale and fallback; not verified pre-R8 code; Playwright 16/16 fresh |
| R9 spec key assertions (pulled into R7) | ✅ Done | `54e95b6` | app.spec.js lines 144, 228 |
| R10 case-variant dropdown spec | ✅ Done | `590ce3c` | 17/17 |
| R14 temp-DB spec (moved off app.db) | ✅ Done | `edf22d2` | 23/23 |
| R15 startup gating and fail-fast spec (blocks Stage 8) | ✅ Done | `1b9cd02` | weaker Q5 gate check; 25/25 |
| R16 categories load test (blocks Stage 8) | ✅ Done | `6b0deba` | DB_PATH added to load-test.js; categories avg 16.13 ms, NFR-1 PASSED; 25/25 |
| R11 All sentinel and union specs | ✅ Done | `177d639` | 20/20 |
| R12 categories API spec | ✅ Done | `61fdc19`, fix `c123554` | narrowed to own groups to remove a race; 23/23 |
| R13 trim and blank mapping spec | ✅ Done | `b55462e` | 22/22 |
| R14 code-point length spec | ✅ Done | `54c76bc` | 23/23 |

**Stage 5 status:** complete for R1-R16. Open for Stage 8: the R12 check was narrowed to remove a race (weakened); the stale-response guard was not checked against pre-R8 code; the FR-8 spec and R10-R13 still write to the real app.db; the R15 listen-gate test is the accepted weaker Q5 form.

## Stage 7 re-run (verification) — complete

| Stage | Artifact | Status | Commit |
|---|---|---|---|
| 7. Verification (re-run) | `docs/plans/verification-report.md` | ✅ Complete — 30/30 suite (2 runs), 3 gap tests added, I-1 to I-4 fixed, approved PR inputs | `0dab1b8` |

## Stage 8 (PR) — complete

| Stage | Artifact | Status | Commit |
|---|---|---|---|
| 8. PR (re-run) | [PR #3](https://github.com/SakshiGaba/ClaudeCapstone/pull/3) from `feature/items-101-rerun-fixes` (app-code delta, commit 67d271e) | ✅ Opened by the human | — |
