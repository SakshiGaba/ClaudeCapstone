# Implementation Plan: ITEMS-101 — Categorize and Filter Items

**Status:** Confirmed with human on 2026-12-23 (re-run, rev 2 delta R1-R16). Overwrites the 2026-09-12 first-run plan, which remains in git history.
**Builds on:** `docs/plans/architecture.md` (revision 2 plus Stage 3 amendments, including the doc-only label correction to "newest"), `docs/plans/design-review.md` (re-run, 2026-12-23), `docs/plans/requirements.md` (revision 2, FR-1..FR-8, NFR-1..NFR-4).

**Scope of this plan:** the revision delta only. T1-T12 from the first run are largely built and are ancestors of `HEAD`. Section 2 maps each first-run task to Done, Revise, or New. Nothing here changes the schema, adds a dependency, or adds a second endpoint beyond `GET /api/categories`.

## 1. Ordering Principle

**Layer-complete**, as confirmed by the human: all server work first, then all client work, then all tests, then the load test. The server waves are:

- **Wave 1 (server):** R1 (migration completion point, first, because R5 and R15 depend on it), then R2, R3, R4, R5 in any order.
- **Wave 2 (client):** R6, then R7, then R8. All three edit `client/src/App.js` and share state, so they are strictly sequential.
- **Wave 3 (tests):** R9 through R15. R9 is an update to existing specs; R10-R15 are new coverage. R15 lives in a new file.
- **Wave 4 (load test):** R16, run after R1, R3, R4, and R5 have landed so it measures final code.

**Confirmed decisions carried into the tasks:**
- Dropdown labels are the newest item's spelling (Q2, reopened at Stage 3). Option values are ASCII-lowercased keys (Q3).
- The `""` sentinel replaces `'All'` on the client. The server never special-cases any string, and a blank query maps to `Uncategorized` (accepted decision).
- Listen-gating is verified with a lock-based check (human answer 5, then MF-2 in `code-review.md`, commit `f060262`): a server on a pre-migration DB, locked during migration, must exit 1 with `Fatal:` and accept no connection. The response-level check from answer 5 was removed in `f060262`; migration backfill through the server is covered by the gap-3 test (`9d7ca72`).
- A test-only `DB_PATH` environment override is added to `server/index.js`. The default path is unchanged (human answer 3).
- Startup tests live in a new file, `my-app/tests/startup.spec.js`, which spawns its own server on another port. The shared `webServer` on port 5000 is untouched (human answer 4).
- R15 and R16 block Stage 8 (human answers 6 and the first-run decision on T12).

## 2. Task List

Status key: **Done** (already in code, no change), **Revise** (change existing code), **New** (add).

| ID | Status | Task | Files touched | Satisfies (FR/NFR) | Depends on | Priority |
|---|---|---|---|---|---|---|
| R1 | Revise (T1) | Replace the migration with one function, `runMigrations(done)`, with a single completion point. The `CREATE TABLE`, the `PRAGMA`-guarded `ALTER`, and the index step all call `done(err)` on error. `done(null)` is the only caller of `app.listen(PORT, ...)`. Remove the module-scope `app.listen` (line 135). Pass an open callback to `new sqlite3.Database(...)` so an open failure also logs `Fatal:` and exits 1. Verify this open-error path in node-sqlite3 when implementing; the existing `Fatal:` handlers only cover the `db.run`/`db.all` callbacks. Keep fail-fast on every error. | `my-app/server/index.js` (lines 10-56, 134-135) | FR-8, NFR-3; architecture §5, Q7 | none | P0 |
| R2 | New | Test-only DB path override: `const DB_PATH = process.env.DB_PATH \|\| path.join(__dirname, 'db', 'app.db');`. The default is unchanged, and the shared Playwright `webServer` does not set `DB_PATH`. Human answer 3. | `my-app/server/index.js` (line 10) | NFR-4 (enables g, h) | none | P0 |
| R3 | Revise (T2) | Code-point length check for POST: replace `trimmedCategory.length > 50` with `[...trimmedCategory].length > 50`. Trim still happens first. | `my-app/server/index.js` (line 95) | FR-7, NFR-4 (f); Q6 | none | P0 |
| R4 | Revise (T3) | `GET /api/items`: after the existing type check, trim `category`. A blank result matches as `Uncategorized`. An absent parameter stays unfiltered. The SQL (`LOWER(category) = LOWER(?)`) is unchanged. | `my-app/server/index.js` (lines 64-80) | FR-3, FR-7, NFR-2, NFR-4 (a, i); Q5; architecture §4 Flow B step 3 | none | P0 |
| R5 | New | `GET /api/categories`: unfiltered, read-only, returns a JSON array of strings. SQL per architecture §4 Flow C: `SELECT i.category FROM items i JOIN (SELECT MAX(id) AS max_id FROM items GROUP BY LOWER(category)) m ON i.id = m.max_id ORDER BY LOWER(i.category)`. Label is the newest item's spelling. Errors return `500 { error }`, following the existing pattern. Register the route with the other `/api` routes. | `my-app/server/index.js` (new route, between `GET /api/items` and `POST /api/items`) | FR-2, FR-3, NFR-2, NFR-3; Q1, Q2 (newest) | R1 (no request is served before migration completes) | P0 |
| R6 | Revise (T5, T6) | Client sentinel `""` for All. Change the initial filter state (line 7), the All option value (line 87), the `loadItems` URL logic (lines 12-15, omit the `category` param when the value is empty), the union check (line 27), and the empty-state check (line 99, now `filter !== ''`). The literal `'All'` is never sent. | `my-app/client/src/App.js` | FR-3, FR-5; Q4; design review must-fix | none (client sequence starts here) | P0 |
| R7 | Revise (T5) | Dropdown options come from `GET /api/categories`, not from the filtered item set (replaces `Set` at lines 25-29). Option value = `asciiKey(category)`, where `asciiKey` is `s.replace(/[A-Z]/g, c => c.toLowerCase())`; never `String.prototype.toLowerCase`. Option label = the returned spelling. Add a `filterLabel` state holding the last-known label for the active filter. If the active filter's key is absent from the list, add a union option. Sort all options, including the union entry, by `asciiKey` with `<` (not `localeCompare`). | `my-app/client/src/App.js` | FR-2, FR-3, FR-5; Q2, Q3, Q9; architecture §4 Flow C | R5, R6 | P0 |
| R8 | New (behavior) / Revise (T7) | Stale-response guard and refresh wiring. `loadItems` takes an increasing sequence number and discards any response that is not the latest. The categories fetch has its own sequence guard. If `GET /api/categories` fails, keep the previous option list. After a successful add (`addItem`, line 54) and after a successful delete (`deleteItem`, line 63), refresh both the categories and the items under the current filter. | `my-app/client/src/App.js` | FR-4, FR-6; Q8; architecture §4 Flow B step 6, Flow C steps 1 and 6, Flow D | R7 | P0 |
| R9 | Revise (T10 spec; FR-4 live-update spec) | Two existing assertions compare the select's value to a label. Under rev 2 the value is a lowercase key. Change `toHaveValue(category)` (line 144, T10 delete-under-filter spec, and line 228, FR-4 live-add spec) to compare against the key (`category.toLowerCase()`, ASCII-safe for these fixtures). `selectOption` by label still works and is unchanged. | `my-app/tests/app.spec.js` (lines 144, 228) | NFR-4 | R7 | P1 |
| R10 | New | Case-variant dropdown spec: add `Work`, then add `work`. The dropdown shows exactly one option for the group. Its label is the newest spelling (`work`). Adding `WORK` afterwards relabels the option to `WORK` and the selection still filters both rows. | `my-app/tests/app.spec.js` | NFR-4 (case-variant filter); FR-2 | R5, R7 | P1 |
| R11 | New | All sentinel and union behavior: (c) after add and after delete while a filter is active, a zero-item selected category stays in the dropdown; (d) a category literally named `All` is selectable and filters correctly; (e) the All option has value `""` and shows all items. | `my-app/tests/app.spec.js` | NFR-4 (c, d, e) | R6, R7, R8 | P1 |
| R12 | New | API spec for `GET /api/categories`: one entry per case-insensitive group, labeled with the newest item's spelling (test follows Q2 as reopened), sorted by `LOWER`, unaffected by a `?category=` on `GET /api/items`. | `my-app/tests/app.spec.js` | NFR-4 (b); FR-2 | R5 | P1 |
| R13 | New | Query trim and blank mapping spec: `GET /api/items?category=%20Work%20` returns the Work rows (trimmed). `GET /api/items?category=` and `?category=%20%20` return the `Uncategorized` rows, not an empty list. | `my-app/tests/app.spec.js` | NFR-4 (a, i); FR-3 | R4 | P1 |
| R14 | New | Code-point length spec: 50 emoji (100 UTF-16 units) returns `201`; 51 emoji returns `400` with the validation message. Lives alongside the existing over-50 spec. | `my-app/tests/app.spec.js` | NFR-4 (f); FR-7 | R3 | P1 |
| R15 | New | Startup tests in a NEW file. (g) Listen gating, as revised by MF-2 (`f060262`): spawn the server on a separate port against a pre-migration temp DB via `DB_PATH` while the test process holds an exclusive lock; the server must exit 1 with `Fatal:` and accept no TCP connection. The response-level backfill check in the first version was removed in `f060262`; backfill through the server is covered by the gap-3 test (`9d7ca72`, `startup.spec.js`). (h) Fail-fast: spawn the server with a `DB_PATH` whose parent directory does not exist; the process exits with status 1 and stderr contains `Fatal:`. The file spawns its own servers and does not use the shared `webServer` on port 5000. | `my-app/tests/startup.spec.js` (new) | NFR-4 (g, h); Q7; architecture §7 | R1, R2 | P1. **Blocks Stage 8.** |
| R16 | Revise (T12) | Extend the load test: time `GET /api/categories` at 10k rows with the existing 5-request method (warm-up discarded). Assert under 200ms, print numbers for PR Test Evidence, and include it in the `NFR-1 PASSED/FAILED` result. Seed the mix with case-variant categories (for example `fruit` and `TOOLS` alongside the existing values) so the dedupe path is timed. Keep `FILTER_CATEGORY = 'Fruit'`. The filtered query is the same, but its result set changed: the case-variant seeds add lowercase `fruit` rows, which also match, so the filtered result set is now 1,667 rows (about 1,000 before). The old filtered T12 baseline (26-28 ms) was measured on a different data set and is not comparable to the current numbers. Current numbers (fresh 10k-row scratch DB, command `DB_PATH=<scratch>/load.db LOAD_TEST_BASE_URL=http://localhost:5910 node scripts/load-test.js` against a server on that DB; NFR-1 PASSED): unfiltered 10,000 rows avg 109.81 ms, max 136.20 ms; filtered `Fruit` 1,667 rows avg 23.75 ms, max 30.91 ms; categories 10 entries avg 11.27 ms, max 17.32 ms. The load script's `ensureSchema` mirror of the migration is left as is (documented duplication, PR Known Limitations). | `my-app/server/scripts/load-test.js` | NFR-1 (categories measurement); architecture §8.5; human answer 8 | R5; run after R1, R3, R4 | P0. **Blocks Stage 8.** |

### Status of first-run tasks T1-T12

| First-run ID | Status | Covered by |
|---|---|---|
| T1 schema migration and index | Revise | R1 (completion point, open-error path), R2 (override) |
| T2 POST validation and defaulting | Revise | R3 (code-point length); rest Done |
| T3 GET filter support | Revise | R4 (trim and blank mapping); filter SQL Done |
| T4 client category input | Done | Add flow refresh is in R8 |
| T5 client filter dropdown | Revise | R6, R7 |
| T6 client empty state | Revise | R6 (sentinel check at line 99) |
| T7 delete under filter | Done (behavior) | Category refresh on delete is in R8 |
| T8 Playwright add with and without category | Done | None |
| T9 Playwright filter and empty state | Done | Label-based `selectOption` still valid |
| T10 Playwright delete under filter | Revise | R9 |
| T11 Playwright invalid input | Done | Code-point spec added as R14 |
| T12 load-test script | Revise | R16 |

## 3. Blocked Tasks

- **R2** is blocked by nothing now (human answer 3 resolved it) but must land before **R15**, which needs `DB_PATH`.
- **R5** is blocked until **R1** completes, so `GET /api/categories` is never served before the migration completes.
- **R7** is blocked until **R5** and **R6** complete: it needs the endpoint and the `""` sentinel.
- **R8** is blocked until **R7**: the sequence guards and refresh wiring act on the new option state.
- **R9** is blocked until **R7**: it asserts on the key-valued option.
- **R10** is blocked until **R5** and **R7**. **R11** is blocked until **R6**, **R7**, and **R8**.
- **R12** is blocked until **R5**. **R13** is blocked until **R4**. **R14** is blocked until **R3**.
- **R15** is blocked until **R1** and **R2** (it needs the single completion point and the DB override).
- **R16** is blocked until **R5**, and should run after **R1**, **R3**, and **R4** land so it measures final code.
- Within `App.js`, **R6**, **R7**, **R8** are strictly sequential (shared state).

## 4. Deferred Items Carried From Design Review

| Design Review item | Disposition |
|---|---|
| NFR-1 measurement for `GET /api/categories` (§7, §8 item 5; Q7) | **R16**. Blocks Stage 8. |
| Listen gating (Q3, Q7; §5 single completion point) | **R1** (code) and **R15 (g)** (test). R15 blocks Stage 8. |
| Fail-fast on migration error (Q3, Q7) | **R1** (code, including the open-error path) and **R15 (h)** (test). R15 blocks Stage 8. |
| Blank-query mapping to `Uncategorized` (Q10 i; §8 item 2) | **R4** (behavior) and **R13** (test). |
| Stale-response guard for `loadItems` (Q8) and categories fallback (Q8, Flow C step 6) | **R8**. |
| Union option sorted with the other options (Q9, Flow C step 3) | **R7**. |
| Label is the newest item's spelling, label churn (Q2 reopened by Stage 3 answer 4, architecture §8 item 9) | **R5** (SQL), **R7** (labels), **R10** and **R12** (tests). Architecture §2 and §7 NFR-4(b) corrected to "newest" (doc-only, human answer 7). |
| Must-fix: `'All'` sentinel checks in App.js (lines 27, 99) | **R6**. |
| Must-fix: single migration completion point | **R1**. |
| Fold consistency, `LOWER()` ASCII-only check (§8.1) | No task. Already recorded; repeat before the PR Known Limitation at Stage 8 (a pre-PR check, not a Stage 5 task). |
| Known limitations for PR (ASCII-only fold, code points vs graphemes, label churn, `Ä`/`ä` as two options) | Stage 8 PR text, not a Stage 5 task. |

**Stage 8 gate:** R15 and R16 block the PR. Test evidence for R9-R14 is produced at Stage 7.

## 5. Out of Plan

Restated from `requirements.md` §5 and architecture §1 so implementation does not build any of this:

- Multi-category tagging per item (one category per item only).
- User-managed category CRUD: no rename, delete, or category registry. Categories remain free-text and observed in current data.
- Sorting or bulk-editing items.
- A fixed enum or predefined list of categories.
- Any schema change, including a `category_key` column (Q3). The schema is unchanged in rev 2.
- Any new dependency or service.
- Any server-side handling of the literal string `All`. The server never special-cases a string value; only a blank query maps to `Uncategorized`.
- Any `GET /api/categories` write, rename, or delete path. The endpoint is read-only.
