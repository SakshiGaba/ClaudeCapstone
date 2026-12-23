# Verification Report: ITEMS-101 — Categorize and Filter Items

**Status:** Verified and agreed with human on 2026-12-23 (re-run on `rerun/items-101-e2e`; overwrites the first-run report of 2026-09-12, which remains in git history)

**Scope:** verifies the code at HEAD `9d7ca72` (including the three Stage 7 gap-test commits) and the five SDLC documents. The document fixes are in commit `ac72edf`.

## 1. Test Suite Results

### 1.1 Full Playwright suite

Command: `DANGEROUSLY_DISABLE_HOST_CHECK=true npx playwright test`, from a fresh start (no node processes, ports 3000 and 5000 free before each run).

| Run | Date | Tests | Result | Flaky / retried |
|---|---|---|---|---|
| Run A (`9d7ca72`) | 2026-12-23 | 30 | 30 passed, exit 0 | none |
| Run B (`9d7ca72`) | 2026-12-23 | 30 | 30 passed, exit 0 | none |

The coordinator expected 29 passed and 1 flaky. Neither re-run reproduced the flake. The flake did appear once in the earlier 27-test run on the pre-gap code (see 1.2).

Test count by file: `app.spec.js` 25, `validation.spec.js` 2 (gap-1, gap-2), `startup.spec.js` 3 (R15(g), R15(h), gap-3).

Earlier pre-gap runs of the 27-test suite, for the flake record: run 1 27/27 passed; run 2 26 passed plus 1 flaky (R15(g), recovered on retry).

### 1.2 R15(g) flake characterization

R15(g) is the lock-based listen-gate test (`startup.spec.js`, MF-2 `f060262`). It is a known limitation (see §5, item 7). Failures are on the `accepted` assertion (`startup.spec.js` line 70). Each row below counts R15(g) executions only.

| Set of runs | Conditions | Executions | Failures |
|---|---|---|---|
| Stage 6, lens review (MF-2 record) | default workers, `--repeat-each=10` | 20 | 2 |
| Stage 6, developer reproduction | default workers | 40 | 0 |
| Stage 7, pre-gap runs (run 1 and run 2 of 27-test suite) | full suite, retries on | 3 | 1 |
| Stage 7, startup-only batches (pre-gap) | `startup.spec.js --repeat-each=10 --retries=0`, two batches | 20 | 0 |
| Stage 7, re-run full suite (Runs A and B) | full suite | 2 | 0 |
| Stage 7, re-run startup-only batch | `startup.spec.js --repeat-each=10 --retries=0` | 10 | 0 |
| **Total across all records** | | **95** | **3 (about 3%)** |

Split by condition: failures appeared only in full-suite runs (the R15(g) executions in full-suite runs: 5 in Stage 7, 1 failed; in Stage 6, 2 of 20 in a default-worker run). Startup-only batches: 0 failures in 30 executions. The ungated mutant still fails R15(g) 10 of 10 (Stage 6), so the test still detects gate removal. Single-worker runs passed 10 of 10 (Stage 6). Root cause is not identified. Candidate: a port reused across parallel `freePort()` calls in `tests/support/temp-server.js` (unconfirmed). Retries (`retries: 1`) hide the failure in full-suite runs.

### 1.3 NFR-1 load test (Test Evidence for the PR)

Script: `my-app/server/scripts/load-test.js`. Run against a fresh scratch DB (never `app.db`). Server started with `DB_PATH=<scratch>/load.db PORT=5910`; script run with `DB_PATH=<scratch>/load.db LOAD_TEST_BASE_URL=http://localhost:5910`. 10,000 items seeded, 5 timed requests per endpoint after a discarded warm-up.

**Approved numbers for the PR (run dated 2026-12-23, local time about 17:59):**

| Endpoint | Rows | avg | max | Threshold |
|---|---|---|---|---|
| `GET /api/items` (unfiltered) | 10,000 | 72.76 ms | 99.91 ms | < 200 ms |
| `GET /api/items?category=Fruit` (filtered) | 1,667 | 27.49 ms | 32.02 ms | < 200 ms |
| `GET /api/categories` (dropdown) | 10 groups | 15.68 ms | 17.13 ms | < 200 ms |

**NFR-1 PASSED.**

**Re-run (same date, fresh scratch DB, second run):** unfiltered 38.48 ms avg (46.97 ms max); filtered 13.88 ms avg (24.11 ms max); categories 12.59 ms avg (16.58 ms max). **NFR-1 PASSED.** The spread between the two runs (about 2x on the same code) is machine-load variance. Both sets are under threshold. The PR uses the approved set.

Earlier records, not comparable (different data and run conditions): e9f9eeb (109.81 / 23.75 / 11.27 ms, 1,667-row filtered set); T12 (142-146 ms unfiltered, 26-28 ms filtered, on a different data set).

## 2. Dependency Audit (final check)

Re-run at HEAD `9d7ca72` with `npm audit` (full) and `npm audit --omit=dev` (prod).

| Tree | Full | Prod (`--omit=dev`) | Notes |
|---|---|---|---|
| `my-app` (root) | 1 critical (`shell-quote`, devDependency tooling) | 0 | unchanged from Stage 6 |
| `my-app/server` | 11 (1 critical, 4 high, 4 moderate, 2 low) | 9 (1 critical, 4 high, 2 moderate, 2 low) | matches code-review §7 after MF-3 |
| `my-app/client` | 55 (4 critical, 28 high, 14 moderate, 9 low) | 55 (same) | unchanged; all in `react-scripts` dev toolchain |

Server prod findings, all accepted and recorded in §5:
- `tar` (critical), `cacache`, `make-fetch-happen`, `node-gyp`, `sqlite3` (high): install-time `sqlite3` build chain; the breaking bump to `sqlite3` 6.0.1 is deferred.
- `qs` (moderate) via `express@4.22.2`: human-accepted limitation (MF-3).

Server full adds `nodemon`/`minimatch` (moderate, devDependency only).

`proxy-addr` and `body-parser` (from MF-3) are cleared.

## 3. FR/NFR Traceability Matrix

Spec names are as they appear in `my-app/tests/`. Result key: **PASS** means at least one named passing spec asserts the requirement. **GAP** means the behavior is correct but no spec asserts it. No requirement is FAIL. Gap tests added in this stage are marked **(gap-N)**.

| ID | Satisfied by (code path) | Verified by (spec or check) | Result |
|---|---|---|---|
| FR-1 add category, default Uncategorized, trim | `server/index.js` POST (lines 109-137); `client/src/App.js` add form and `addItem` | `adding an item with an explicit category stores it as-is` (app.spec :35); `adding an item with category omitted, blank, or whitespace-only defaults to Uncategorized` (:51); `a whitespace-only category succeeds and defaults to Uncategorized` (:159); **gap-1**: `a padded non-blank category is stored trimmed and filters by the trimmed value` (validation.spec.js, commit `2469445`) | PASS |
| FR-2 case-insensitive identity, one option, newest label | `index.js` line 78 (`LOWER`), lines 93-106 (categories SQL, `MAX(id)`); `App.js` `asciiKey`, `filterOptions` | `filtering by category matches case-insensitively` (:192); R10 `case-variant categories show one dropdown option labeled with the newest spelling` (:257); R12 `GET /api/categories returns one newest-spelling entry per group` (:355) | PASS (ASCII scope; see §5 item 1) |
| FR-3 filter by category, All omits param | `index.js` lines 67-88; `App.js` `loadItems` (omit param when empty) | `filtering by category shows only matching items` (:86); R11(e) `the All option has value "" and shows all items` (:338); R13 `GET /api/items trims the category query and maps blank to Uncategorized` (:392, asserts every returned row matches) | PASS |
| FR-4 live-updating filtered view | `App.js` `addItem` calls `loadItems()` and `loadCategories()` | `adding an item that matches the active filter appears without a manual reload` (:209) | PASS |
| FR-5 empty state, filter kept | `App.js` union option (lines 65-66) and empty-state check (lines 146-151, `filter !== ''`) | `filtering to a category with zero matching items shows the empty-state message` (:108); `deleting the last item in an active filtered view keeps the filter and shows the empty state` (:127); R11(c) `a zero-item selected category stays in the dropdown` (:297) | PASS |
| FR-6 delete respects active filter | `index.js` DELETE (lines 140-148); `App.js` `deleteItem` | `can delete an item` (:18); (:127); (:297); (:108) | PASS |
| FR-7 trim, code-point limit, whitespace to Uncategorized | `index.js` lines 117-125 (trim at 120, code-point count at 122, default at 125) | `a category over 50 characters is rejected with 400` (:149); `a whitespace-only category ...` (:159); R14 `a 50-emoji category is accepted (201) and a 51-emoji category is rejected (400)` (:419); **gap-2**: `50 code points with padding is accepted and stored trimmed; 51 is rejected` (validation.spec.js, commit `3b43abe`) | PASS |
| FR-8 column DEFAULT, backfill of existing rows | `index.js` migration (lines 36-59, `ALTER ... DEFAULT 'Uncategorized'`) and index (lines 26-34) | **gap-3**: `a pre-migration row is returned with category Uncategorized on the first successful response` (startup.spec.js, commit `9d7ca72`); `a pre-existing row without an explicit category is backfilled to Uncategorized` (:237, tests the column DEFAULT on insert) | PASS |
| NFR-1 under 200 ms at 10k items (`GET /api/items` filtered and unfiltered; categories measured as well) | `index.js` lines 67-106; index `idx_items_category_lower` (line 28) | `server/scripts/load-test.js` run 2026-12-23 on a scratch DB: NFR-1 PASSED (see §1.3). Script only, not a Playwright test. | PASS (script-measured) |
| NFR-2 server-side enforcement | `index.js` lines 67-88 (filter in SQL, not client) | R13 (:392) asserts API-filtered rows and trimming; `filtering by category matches case-insensitively` (:192) and R12 (:355) call the API directly | PASS |
| NFR-3 backward compatibility | migration (lines 36-59); categories and items endpoints unchanged | **gap-3** (startup.spec.js, `9d7ca72`) asserts the migrated pre-existing row is served with `Uncategorized` through the running server | PASS |
| NFR-4 enumerated cases (add with, add without, whitespace-only, filter, case-variant one option, no matches, over-50 rejected, delete under filter) | see FR rows above | `adding an item with an explicit category stores it as-is` (:35); `... omitted, blank, or whitespace-only ...` (:51); `... whitespace-only category succeeds ...` (:159); `filtering by category shows only matching items` (:86); R10 (:257); `filtering to a category with zero matching items ...` (:108); `a category over 50 characters is rejected with 400` (:149); `deleting the last item in an active filtered view ...` (:127) and R11(c) (:297) | PASS |
| NFR-4 (a)-(i) from architecture §7 | (a) R13 (:392); (b) R12 (:355); (c) R11(c) (:297), :209, R10 (:257); (d) R11(d) (:319); (e) R11(e) (:338); (f) R14 (:419); (i) R13 (:392) | (g) listen gate: R15(g) (startup.spec.js:48); (h) fail-fast: R15(h) (startup.spec.js:83) | PASS, with (g) flake (§1.2, §5 item 7) |

Also passing: MF-1 `a 500 from GET /api/items on initial load shows an error, not the empty state` (:455) and `a 500 after a filter change clears the earlier filter rows ...` (:467).

**Traceability gaps remaining:** none. The three gaps from the first Stage 7 pass (FR-1 trim, FR-7 trim-then-count, FR-8/NFR-3 migration backfill) are closed by gap-1, gap-2, and gap-3. The R15(g) flake is an accepted limitation, not a traceability gap.

Not covered by any spec (noted, not required by FR/NFR): stale-response guard (R8), categories fallback when `GET /api/categories` fails, `addItem` network failure, `DELETE` of a non-existent ID.

## 4. Document Consistency Check

Checked: `requirements.md`, `architecture.md`, `impl-plan.md`, `design-review.md`, `code-review.md`, `my-app/README.md`, and the code (`server/index.js`, `client/src/App.js`, all test files).

**Label rule (newest) and All sentinel (empty value):** the code, the categories SQL (`MAX(id)`), the tests, and architecture §2, §4, §6, §7 agree. The stale "oldest" wording is gone from active sections. The remaining mentions are historical quotes in the approvals log and the design review, plus one explicit supersession note in architecture §6.

### Fixed in this stage (commit `ac72edf`)

| ID | Issue | Fix |
|---|---|---|
| I-1 (High) | `my-app/README.md` API table omitted `GET /api/categories` | Row added |
| I-2 (High) | R15(g) spec drift: `impl-plan.md` R15 row and §1, `code-review.md` §2 and §3 described a response-level check removed in `f060262`; migration backfill was not asserted | Wording corrected to the lock-based check; backfill referenced to gap-3 (`9d7ca72`) |
| I-3 (High) | `requirements.md` §2 Q&A row 6 said "first-seen spelling" while FR-2 says newest | Wording corrected to newest |
| I-4 (High) | `architecture.md` §7 NFR-1 and §8 item 5 said `GET /api/categories` "not measured" and "open" | Wording corrected to record R16 measurement (15.68 ms) |

### Open (reasons given)

| ID | Severity | Issue | Reason open |
|---|---|---|---|
| I-5 | Medium | `requirements.md` FR-3 says the UI sends "an 'All' sentinel", while architecture §3/§4, impl-plan R6, and Q4 say the sentinel is an empty value | Not in the four high-severity fixes approved for this stage; wording fix needs human agreement |
| I-6 | Medium | `requirements.md` FR-7 and Q&A say "characters"; architecture §6, Q6, and the code count Unicode code points | Not in the four fixes; clarifying the unit in requirements is a human decision |
| I-7 | Medium | `README.md` load-test section says "a filtered and unfiltered" request and "either" fails, while the script times three endpoints; it does not mention `DB_PATH` or `LOAD_TEST_BASE_URL`; the default path seeds 10k rows into `app.db` | Not in the four fixes |
| I-8 | Medium | `README.md` project structure omits `tests/startup.spec.js`, `tests/validation.spec.js`, and `tests/support/`; "case-insensitive" lacks the ASCII-only qualifier; 201 response and 400 cases undocumented | Not in the four fixes |
| I-9 | Medium | `code-review.md` §4 table is the pre-MF-3 snapshot (server 16 full, 14 prod) without a label; §7 has the current counts | Not in the four fixes; §7 is correct |
| I-10 | Medium | `impl-plan.md` R16 carries e9f9eeb numbers as "current" | PR Test Evidence uses the 2026-12-23 numbers in §1.3; the impl-plan label is left for Stage 8 |
| I-11 | Medium | `requirements.md` §6 DoD: Stage 2-6 boxes unchecked; Stage 7 item says "Unit ... coverage" but the repo has Playwright tests only | Not in the four fixes; needs a decision whether to reword |
| I-12 | Medium | `workflow-state.md` stage log rows 7 and 8 and its "Known Limitations" section are first-run text | Stage 7 state is recorded by the orchestrator after this commit, per instruction |
| I-13 | Low | `CLAUDE.md` lists artifact paths as `my-app/*.md`; actual files are under `docs/plans/` | Repo-level file outside the five SDLC docs; human decision |
| I-14 | Action | `docs/plans/verification-report.md` existed from the first run | Resolved by this overwrite, per human decision |
| I-15 | Low | Line references in `impl-plan.md` (R1, R6-R8) and `code-review.md` §2 and §5 point to pre-change files | Historical references; no behavior impact |
| I-16 | Action | `architecture.md` §8 item 1 asks for a repeat of the `LOWER()` check before the PR | Done today: `SELECT LOWER('Ä')` returns `Ä` on SQLite 3.44.2, so folding is still ASCII-only. Result recorded here; `architecture.md` §8.1 text not edited (outside the four fixes) |

## 5. Known Limitations (carries into Stage 8's PR description)

1. **ASCII-only case folding.** Server uses SQLite `LOWER()` and the client uses `asciiKey`. `"Ärger"` and `"ärger"` are two categories and two dropdown options (FR-2). Verified 2026-12-23 on SQLite 3.44.2.
2. **Code points, not graphemes.** The 50-character limit counts Unicode code points. Combining marks and ZWJ emoji sequences count as more than one.
3. **Label churn.** The dropdown label follows the newest item's spelling. Adding a differently cased item relabels the option. Option values (lowercase keys) stay stable, so the selection holds.
4. **`qs` moderate in the server runtime tree** (GHSA-x5fp-wj9c-mxmx, GHSA-6pq8-jhm2-2vcw, GHSA-4mjr-xmp4-gh2g). `express@4.22.2` pins `qs` to `~6.15.1`. The human declined the override. The affected path is the query-string parser; arrays are rejected with 400.
5. **`sqlite3` 5.1.7 build chain.** `tar` (critical) and `node-gyp`, `make-fetch-happen`, `cacache` (high) are install-time only. Clearing them needs the breaking `sqlite3` 6.0.1 bump, deferred. `nodemon`/`minimatch` (moderate) are devDependencies.
6. **Client dev toolchain.** 55 findings, all in `react-scripts` 5.0.1 dev tooling. The production build compiles and the shipped bundle does not include them. Root `shell-quote` (critical) is devDependency tooling.
7. **MF-2 flake, R15(g).** The lock-based listen-gate test can fail on its `accepted` assertion under full-suite parallel load. Rate across all records: 3 of 95 executions (about 3%); 0 of 30 in startup-only batches this stage. Root cause not identified. The ungated mutant still fails 10 of 10, so gate removal is still detected. `retries: 1` can hide it.
8. **R12 narrowed.** The categories API test compares only its own groups when `?category=` is passed. The full-list comparison was removed because other specs write to the shared DB concurrently.
9. **Shared `app.db` writes.** The FR-8 spec (:237) and the R10, R11, R12, R13 specs write fixtures to the shared `app.db` through the shared webServer. `app.db` accumulates fixtures across runs. `load-test.js` defaults to `app.db`, which would seed 10k rows there and slow the suite. Use `DB_PATH` for load tests.
10. **Stale-response guard (R8) and categories fallback are untested.** The R8 guard was reviewed by reading, not re-run against pre-R8 code. The categories fallback when `GET /api/categories` fails has no spec.
11. **Untested edge paths.** `DELETE` of a non-existent or non-numeric ID returns `200 {deleted: 0}` and has no spec. `addItem` has no handling for a network failure.
12. **Single-instance migration.** The startup `ALTER TABLE` assumes one server instance. Two instances starting together: the second fails with "duplicate column" and exits 1 (a visible crash, not silent corruption).
13. **Dropdown staleness across sessions.** Categories refresh on page load and after this client's own add or delete. A category added in another session appears on the next page load. Accepted for the single-user scope.
14. **Playwright retry masks flakes.** `retries: 1` in `playwright.config.js` recovers timing-sensitive failures, including the R15(g) flake in item 7.
15. **Minor, non-blocking.** `DB_PATH` is honored in every environment (S-4). `name` has no length cap (outside the requirements). Category type check and the `'Uncategorized'` literal are duplicated (S-7).

**Carried for the PR:** the NFR-1 numbers in §1.3 (approved set dated 2026-12-23). Do not use the e9f9eeb or T12 numbers as current.
