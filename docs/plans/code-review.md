# Code Review: ITEMS-101 — Categorize and Filter Items (re-run, rev 2)

**Status:** Findings agreed with human on 2026-12-23. Re-verification and decisions on 2026-12-23 (section 7): **MF-1 Closed. MF-2 Closed as a documented known limitation** (not a fix; concurrency flake in the R15(g) test). **MF-3 Closed** (`qs` recorded as a known limitation, human-accepted). **MF-4 Open, deferred to Stage 8** (PR Test Evidence does not exist yet). **Stage 6 is complete**, with MF-4 carried into Stage 8 by human decision.
**Reviewed:** `my-app/server`, `my-app/client`, `my-app/tests`, `my-app/server/scripts` (as of commit `285256f`, branch `rerun/items-101-e2e`). Diff reviewed: `692dfc1..285256f` (R1-R16, 6 files, +471 / -64).
**Supersedes:** the first-run review of 2026-09-12 (`764bc4d`, fixes `64e4948`). That version stays in git history.

## 1. Review Summary

The implementation meets the functional requirements FR-1 to FR-8 and the server-side NFRs (NFR-2, NFR-3) when read against the code. The server is sound: input is validated before use, SQL is parameterized, the migration has one completion point, and `app.listen` is reachable only after migration succeeds. The `GET /api/categories` SQL is correct.

Four must-fix items were agreed:

- **MF-1** (High): the client treats a failed `GET /api/items` as data, so a 500 can blank the app and a failed filter change can show the previous filter's rows (App.js lines 24-33).
- **MF-2** (Medium): the R15(g) listen-gating test is not deterministic. An ungated mutant passes it in 15 of 20 runs at the helper's real poll cadence. It must be made deterministic.
- **MF-3** (High): the server's runtime dependency tree has a critical (`proxy-addr`) and a high (`body-parser`) that the first run did not list. A non-breaking fix exists.
- **MF-4** (Medium, documentation): the impl-plan and PR Test Evidence say filtered timing is "unchanged." It is not. The filtered result set grew to 1,667 rows.

Tests are adequate for the requirements, with gaps listed in section 2 that are recorded as should-notes. The R12 narrowing is acceptable. The R8 sequence guard is correct by reading.

## 2. Findings by Area

| Review Area | Finding | Severity | Agreed Decision |
|---|---|---|---|
| **Correctness** | FR-1 to FR-8 verified against code. Migration (`server/index.js` 16-59, 163-169): every path calls `done` once; `app.listen` only via `onMigrated(null)`. `GET /api/categories` SQL (lines 94-98) correct and read-only. Client defect in the items fetch: see Error Handling. | — (see MF-1) | No issue on server; MF-1 for client |
| **Security** | All SQL parameterized. Every route validates types before use (GET line 69, POST lines 111-116). 500s are generic. No secrets logged. Low: `DB_PATH` is honored in every environment (`index.js` line 14), so an environment variable can redirect the DB file. Low, out of scope: `name` has no length cap (not in requirements). | Low | Should-note S-4 |
| **Error Handling** | **Client, `loadItems` (App.js 24-33):** no `r.ok` check. A 500 returns `{error}`, which becomes `items`, and `items.map` (line 143) throws. There is no error boundary, so the app goes blank. A failed fetch after a filter change leaves the previous filter's rows visible under the new dropdown value (FR-3 violated). `loadCategories` (lines 40-41) already checks `r.ok`. Low: `addItem` (lines 77-95) has no `try/catch` for network failure. Low: `deleteItem` (97-101) ignores status. Low: `DELETE` of a non-existent or non-numeric ID returns `200 {deleted:0}` (behaves as today). | High (client crash path) | **MF-1.** Other items: should-note S-5 |
| **Test Coverage** | Covered with real assertions: FR-1 (T8), FR-2 (FR2 spec, R10, R12), FR-3 and FR-5 (T9), FR-6 (T10), FR-7 (T11, R14 at 50 and 51 emoji), FR-8 (raw-row DEFAULT test; migration backfill through the server added by gap-3, `9d7ca72`), NFR-2 (API specs), NFR-3 (gap-3, `9d7ca72`; R15 does not check backfill since `f060262`). **Gaps:** the R8 stale-response guard and the categories fallback have no tests. The `ALTER` migration-failure path is untested (R15(h) covers only open failure). `addItem` network failure and `DELETE` of a non-existent ID are untested. **R15(g) is a timing probe, not a gate check:** see MF-2. `playwright.config.js` sets `retries: 1`, which can mask timing-sensitive tests. Test isolation on the shared `app.db`: see Dependency and should-note S-1. Low: test titles use internal task IDs (T8, R10, R11(c)). | Medium | MF-2 (R15 g). Other gaps: should-note S-2 |
| **Code Clarity** | Names (`loadItems`, `filterOptions`, `asciiKey`, `filterLabel`, `finalCategory`) are self-explanatory. Comments explain why, not what. The test-title task IDs are noted above. | — | No issue (test titles: S-6) |
| **DRY Principle** | Category type check duplicated: `index.js` line 69 (GET) and line 114 (POST) are the same `typeof` check with different messages. Both call `.trim()`. The `'Uncategorized'` literal appears in `index.js` lines 50, 75, 125 and `load-test.js` lines 17, 58. Migration logic duplicated in `load-test.js` lines 29-65 (documented as deliberate). | Low | Should-note S-7 |
| **Dependency Safety** | See section 4. Server runtime tree has a critical (`proxy-addr` 2.0.7) and a high (`body-parser` 1.20.8) that the first run did not list; a non-breaking fix exists. Client: 4 critical and 28 high, all in the `react-scripts` dev toolchain; not in the shipped bundle, but the dev server is exposed on any network the developer runs it on. | High (server runtime); Medium (client dev-server) | **MF-3** (server runtime). Client: should-note S-8 |

**Verified by experiment (scratch only, no repo changes):**

- **R15(g), mutant with ungated `app.listen`:** at the real helper's 50 ms poll, 5 of 20 trials returned a row without `category` (the test would fail) and 15 of 20 passed. At a 1 ms poll, 8 of 10 failed. The gate is not verified deterministically by this test.
- **Load-test double close:** `load-test.js` line 138 calls `db.close()`, and the `catch` at line 173 calls it again. The second close throws an uncaught `SQLITE_MISUSE` when no callback is given. Any failure after seeding prints a second stack trace on top of the real error. Low (should-note S-3).
- **NFR-1 run (scratch DB, scratch-port server):** unfiltered 10,000 rows, avg 122.96 ms; filtered `Fruit` 1,667 rows, avg 30.65 ms; categories 10 groups, avg 11.62 ms. `NFR-1 PASSED`.

## 3. Item-level answers to the review questions

1. **R12 narrowing:** adequate, not materially weakened. `app.spec.js` lines 381-388 still fail if the `category` param filters this spec's groups, because a param-filtering bug drops `otherCat` and a no-match query returns `[]`. The lost part is an assertion about unrelated groups, which the race made unreliable anyway. Dedupe and sort assertions (374-379) come from one response and are race-free.
2. **R15(g):** as written at `285256f`, proved that the first 2xx response from a pre-migration DB includes `category` on the row (that check was removed in `f060262`; backfill is now covered by the gap-3 test, `9d7ca72`). It did not prove the gate: an ungated server passes it in most runs. Fixture is one row. Addressed by MF-2.
3. **R8 stale guard:** correct by reading. `loadItems` and `loadCategories` apply only the newest response, and the catch branch clears loading only for the newest request. The defects are in the failure path (MF-1), not the sequence logic. Pre-R8 code was not re-run.
4. **Test isolation on `app.db`:** everything in `app.spec.js` except R14 uses the shared webServer on port 5000, which uses `app.db`. The FR-8 spec inserts raw rows (lines 237-253). Live `app.db` held 340 rows of accumulated fixtures at review time. Fixtures use random unique keys, so assertions do not depend on global counts. **Not a must-fix**: recorded as should-note S-1.
5. **R16 load test:** NFR-1 still measures the three endpoints against the 200 ms threshold. The plan's "filtered timing unchanged" claim is false (MF-4). Current numbers are in section 2.
6. **Dependency safety:** counts in section 4.
7. **DRY:** still present. See section 2 and S-7.

## 4. Dependency Audit Results

Audit run 2026-12-23 at `285256f`, with `npm audit` (full) and `npm audit --omit=dev` (prod).

| Tree | Full | Prod (`--omit=dev`) | First run (2026-09-12) |
|---|---|---|---|
| `my-app` (root) | 1 critical (`shell-quote`, devDependency tooling) | 0 | 0 |
| `my-app/server` | 16: 2 critical, 7 high, 5 moderate, 2 low | 14: 2 critical, 7 high, 3 moderate, 2 low | 9: 1 critical, 4 high, 2 moderate, 2 low |
| `my-app/client` | 55: 4 critical, 28 high, 14 moderate, 9 low | 55 (same) | 30 |

**`my-app/server`, runtime (prod) findings:**

- `proxy-addr` 2.0.7, critical, IP spoofing via IPv4-mapped trust subnet (GHSA-jqcg-44mw-7w3h). Fix 2.0.8. This app does not use `req.ip` or trust-proxy, so exposure is low.
- `body-parser` 1.20.8, high, DoS via trailing bytes after a compressed body (GHSA-27r3-jxmh-p828). Fix 1.20.9. `express.json` accepts gzip by default, so this is reachable.
- `qs` 6.15.3, moderate. Fix 6.16.3.
- `semver` 7.8.5, moderate, ReDoS. Fix 7.8.6.
- `ip-address` 10.7.0, moderate. Fix 10.7.8.
- `sqlite3` 5.1.7, high, with its `tar` chain (critical and high). These run at install time (node-gyp/prebuild), not in the request path. Clearing them requires `sqlite3` 6.0.1, a breaking change. **Deferred** (not in MF-3).

A dry run of `npm audit fix` (non-breaking) in `my-app/server` lists 9 runtime bumps (`body-parser`, `qs`, `proxy-addr`, `semver`, `ip-address`, `brace-expansion`, `http-cache-semantics`) with no adds or removes and no change to `sqlite3`.

**`my-app/client`:** all 55 findings are in the `react-scripts` dev toolchain (`webpack-dev-server`, `ws`, `websocket-driver`, `http-proxy-middleware`, `jest`, `jsdom`, `workbox`, and others). `--omit=dev` matches the full count because `react-scripts` sits under `dependencies`, so the "dev tooling" label is a classification, not a runtime fact. The shipped bundle does not contain these packages, and `react` and `react-dom` have no findings. Should-note S-8.

**`my-app` root:** 1 critical (`shell-quote`) in devDependency tooling. Prod 0. Should-note alongside S-8.

## 5. Must-Fix Items (OPEN)

Each item is open until the developer's fix is re-verified. Acceptance criteria are the verification gate.

### MF-1 — Client: validate the items fetch and show an explicit error (High)

**Files:** `my-app/client/src/App.js` (`loadItems`, lines 18-34).

**Required change:**
- Check `r.ok` in the items fetch, as `loadCategories` already does.
- On a non-2xx response or a network error, do not call `setItems` with the response body, and do not keep the previous filter's rows.
- Show an explicit error message that is distinct from the "No items in this category." empty state.
- Keep the stale-response sequence guard (`itemsSeq`) unchanged.

**Acceptance criteria:**
1. A new Playwright test stubs `GET /api/items*` with `page.route` to return HTTP 500 with `{"error":"Internal server error"}`. The test asserts that the page does not crash (the `h1` "Items" and the `#category-filter` select remain visible), that the error message is visible, and that the "No items in this category." text is not shown.
2. A second test first loads a filtered view with items, then stubs the next `GET /api/items` (after selecting a different filter) with 500. It asserts that no `li` from the earlier filter remains visible.
3. All existing specs in `app.spec.js` still pass.
4. Verification must be run against the fixed code, not an earlier build. Record the Playwright result.

### MF-2 — Test: make the R15(g) listen-gating check deterministic (Medium)

**Files:** `my-app/tests/startup.spec.js` (R15(g), lines 9-41). Helper `my-app/tests/support/temp-server.js` if needed.

**Required change:** hold an exclusive lock on the pre-migration DB from the test process for the duration of server spawn, so that the migration cannot complete. With the gate in place, the server must exit with status 1 and print `Fatal:` on stderr, and must not answer `GET /api/items` (or any route) with 2xx. The test asserts this. Do not rely on poll timing.

Note: whether `node-sqlite3` fails fast or waits on the lock depends on its busy-timeout default. The developer must confirm the exact lock behavior before relying on it, and record it in the test comment.

**Acceptance criteria:**
1. On the current (gated) code, the R15(g) test passes in 10 consecutive full runs of `startup.spec.js`.
2. Against a scratch copy of `server/index.js` with the gate removed (the ungated mutant, the same mutation used in review), the R15(g) test fails in 10 of 10 runs. A check that depends on timing is not acceptable; the outcome must be deterministic.
3. R15(h) (missing parent directory, `Fatal:`, exit 1) still passes.
4. The mutant copy and any temp DB are outside the repo (scratch directory only). No change to `server/index.js` is needed for this item.
5. If the lock approach does not produce a deterministic failure for the ungated mutant, stop and report to the human before falling back to option (a) (relabel as a timing probe and record the detection rate in the test comment and the PR Known Limitations). Do not silently keep the timing version.

### MF-3 — Dependencies: apply the non-breaking server audit fix (High)

**Files:** `my-app/server/package-lock.json` only. No change to `my-app/server/package.json` and no new packages.

**Required change:** run `npm audit fix` (no `--force`) in `my-app/server`. Scope is the 9 runtime bumps listed in section 4. `sqlite3` stays at 5.1.7. The `sqlite3` 6.0.1 major bump is deferred.

**Acceptance criteria:**
1. `npm audit --omit=dev` in `my-app/server` shows no `proxy-addr`, `body-parser`, `qs`, `semver`, or `ip-address` findings. The remaining prod findings are only the `sqlite3`/`tar` chain (install-time). Record the new counts.
2. `package.json` is unchanged. `git diff --stat` for the fix touches `package-lock.json` only.
3. `sqlite3` version in `node_modules` remains 5.1.7.
4. The full Playwright suite passes after the fix (both the shared webServer and `startup.spec.js`). Record the result.
5. Express still serves `GET /api/items` and `POST /api/items` correctly (covered by the existing suite).

### MF-4 — Documentation: correct the R16 filtered-timing claim and PR evidence (Medium, no code)

**Files:** `docs/plans/impl-plan.md` (R16 row, line 46: "Keep FILTER_CATEGORY = 'Fruit' so the filtered timing is unchanged"), `workflow-state.md` Stage 5 notes for R16, and the PR Test Evidence (Stage 8).

**Required change:** state that the filtered result set now contains 1,667 rows (up from about 1,000), because lowercase `fruit` rows also match. The old filtered baseline (26-28 ms, T12) is not comparable. Record the current NFR-1 numbers from a fresh run.

**Acceptance criteria:**
1. The impl-plan R16 row no longer says "unchanged" and names the 1,667-row result set.
2. Recorded numbers come from a fresh load-test run, with the run's command and its DB path, and the run result (`NFR-1 PASSED` or `FAILED`).
3. The PR Test Evidence section (Stage 8) carries the new numbers; the old T12 baseline is labeled as not comparable.

## 6. Should-Note Items (acceptable to defer; record in PR Known Limitations or follow-up)

- **S-1 Test isolation on the real `app.db`.** `app.spec.js` (except R14) uses the shared webServer on port 5000, which uses `server/db/app.db`. The FR-8 spec inserts raw rows into it (lines 237-253). Fixtures use unique keys. `load-test.js` defaults to `app.db` and would seed 10k rows into it. The unpaginated list makes a large `app.db` slow the suite. Not a must-fix: the agreed decision keeps the shared webServer untouched. Record as a Known Limitation.
- **S-2 Test gaps.** No tests for the R8 stale guard or the categories fallback, the `ALTER` migration-failure path (R15(h) covers only open failure), `addItem` network failure, or `DELETE` of a non-existent ID. `retries: 1` in `playwright.config.js` can mask timing-sensitive failures.
- **S-3 Load-test error path.** `load-test.js` calls `db.close()` at line 138 and again in the `catch` at line 173. The second close throws an uncaught `SQLITE_MISUSE` (reproduced). Fix: track a closed flag, or pass a callback. Also: no assertion on row or group counts; seed is skipped when `DB_PATH` already has 10k rows (so case variants may be absent); the timed server is not checked to read the seeded DB.
- **S-4 `DB_PATH` honored in every environment** (`index.js` line 14). Consider gating on `NODE_ENV=test`. Also `name` has no length cap (not in requirements).
- **S-5 Client error handling, low items.** `addItem` (App.js 77-95) has no `try/catch` for network failure. `deleteItem` (97-101) ignores response status.
- **S-6 Test titles use internal task IDs** (T8, R10, R11(c), "Stage 7 traceability gaps"). Prefer requirement IDs for PR reviewers.
- **S-7 DRY.** Category type check duplicated (`index.js` 69 and 114); `'Uncategorized'` literal in five places (`index.js` 50, 75, 125; `load-test.js` 17, 58); migration copy in `load-test.js` (documented). A shared helper and a `DEFAULT_CATEGORY` constant would remove them.
- **S-8 Client dev-toolchain audit.** 55 findings, 4 critical, all in `react-scripts` dev tooling. Not in the shipped bundle. The dev server is exposed on any network the developer runs it on. Root `shell-quote` critical is devDependency tooling. Record the counts in PR Known Limitations.
- **S-9 Server `sqlite3` 6.0.1 major bump and `tar` chain.** Install-time only; deferred until a breaking-change story.
- **S-10 DELETE of a non-existent or non-numeric ID** returns `200 {deleted:0}`. Behaves as today; untested. Note in PR.

## 7. Fixes Applied

Re-verified on 2026-12-23 at HEAD `e9f9eeb` (all four fix commits present; `server/index.js` unchanged since `285256f`). Verification is by reading the commits and by running tests: full suite `npx playwright test --retries=0` (27/27 passed, exit 0), `startup.spec.js` R15 runs, and `npm audit` for all three trees.

### MF-1 — commit `54c88f2` — CLOSED

| Criterion | Result | Evidence |
|---|---|---|
| 1. 500 on initial load: page not blank, error shown, no empty-state text | PASS | `app.spec.js` MF-1(a) asserts `role=alert` text, `h1`, `#category-filter` visible, and both empty-state strings absent. Full suite passed. Pre-fix App.js has no alert element, so the test cannot pass on it (by reading). |
| 2. Filter change then 500: earlier rows gone, error shown | PASS | MF-1(b) stubs `/api/items` by `category` param. Asserts the `home` row is absent after the `work` 500. Full suite passed. |
| 3. All existing specs still pass | PASS | Full suite 27/27 at `e9f9eeb`. |
| 4. Result recorded against the fixed code | PASS | Full-suite log (this run). |

Code check (`App.js`): `if (!r.ok) throw` (line 27), and the catch clears rows and sets the error (lines 37-42). `loadCategories` still checks `r.ok`. `itemsSeq` unchanged.

### MF-2 — commit `f060262` — CLOSED as a documented known limitation (not a fix)

Human decision (2026-12-23): "MF-2: KNOWN LIMITATION. Close MF-2 as a documented limitation (not a fix)." An earlier instruction to find the root cause was superseded by this decision. Serial mode was not adopted.

**Disposition:** the R15(g) test can fail spuriously under parallel load. A failure is a false alarm about the listen gate, not a product defect. The gate itself is verified: the ungated mutant fails R15(g) 10 of 10.

Evidence recorded:
- **Lens review config (default workers):** 2 of 20 runs of `startup.spec.js` failed on the R15(g) accepted-connection assertion (`expect(accepted).toBe(false)`, line 70). The `code === 1` and `Fatal:` assertions passed in those runs. With `--workers=1`: 10 of 10 passed.
- **Developer reproduction in this environment:** 20 of 20 focused runs and 20 of 20 full-suite runs passed (0 of 40 failed).
- **Ruled out by the developer:** port reuse (2,000 sequential port reservations with no repeats; 500 concurrent trials with no reuse); shared temp paths (each test uses a unique `mkdtemp`); early lock release (the lock is held on the test's own connection for the whole server life); TCP self-connect (20,000 closed-port connects gave 0 self-connects).
- **Unconfirmed candidate (a possibility, not a cause):** concurrent Playwright runs. The failing lens runs overlapped with developer suite runs on the same ports and the same `app.db`. Not verified.
- **Mutant check:** the ungated server still fails R15(g) 10 of 10, so the test still detects gate removal.
- **Risk:** the gated test can fail spuriously under parallel load. Treat such a failure as a false alarm about the gate, rerun it in isolation (`--workers=1`), and do not read it as a product defect.

Earlier flake record (for traceability): 2 of 20 default-config runs failed, both R15(g), at repeats 6 and 7. A closed port accepted 0 of 2000 probes. The gated child had already exited with `Fatal:` when the accepted connection was seen.
- Default config (parallel workers, `--repeat-each=10`, R15 tests): 2 of 20 test runs failed, both R15(g), at repeats 6 and 7, at `expect(accepted).toBe(false)` (startup.spec.js line 70). The `code === 1` and `Fatal:` assertions passed in those runs.
- Single worker (`--workers=1`, `-g R15(g)`, `--repeat-each=10`): 10 of 10 passed.
- A closed port accepted 0 of 2000 probes, so the accepted connection was a real listener on that port while the gated child was still alive (the child had already exited with `Fatal:`). The mechanism is not yet identified. Candidate: a port reused across parallel `freePort()` calls in `temp-server.js`. Unconfirmed.

Criterion table (unchanged from the earlier run):

| Criterion | Result | Evidence |
|---|---|---|
| 1. Gated code passes 10 consecutive full runs | **FAIL** | Default config (parallel workers, `--repeat-each=10`, `-g` not set): 18 of 20 passed. R15(g) failed in 2 runs (repeat 6 and repeat 7) at `expect(accepted).toBe(false)` (startup.spec.js line 70). The `code === 1` and `Fatal:` assertions passed in those runs. A closed port accepted 0 of 2000 probes in a separate check, so the accepted connection was a real listener on that port. The gated child had already exited. Re-run with `--workers=1` (`--repeat-each=10`): 10 of 10 passed. The failure is therefore concurrency-dependent. The mechanism is **not identified**. Candidate: another test's process on a port reused across parallel `freePort()` calls. Unconfirmed. |
| 2. Ungated mutant fails R15(g) 10 of 10 | PASS | Mutant at scratch `scratchpad\mut\index.js` (ungated `app.listen`), `ITEMS_SERVER_DIR` set: 10 of 10 failed at line 70. |
| 3. R15(h) still passes | PASS | R15(h) passed in all 10 gated repeats and all 10 mutant repeats (`-g R15(g)` run excludes h, so h was checked only in the gated run). |
| 4. Mutant and temp DB stay outside the repo | PASS | Mutant lives in scratch. No repo change to `server/index.js`. |
| 5. Lock behavior confirmed | PASS (indirect) | Gated tests pass; the commit states SQLITE_BUSY after about 2 s. I did not separately time the busy wait. |

**Closure:** criterion 1 is not met under default-worker load (the table above is the historical record). It is accepted as a known limitation, not fixed. Criteria 2-5 pass. Documented for the PR Known Limitations.

### MF-3 — commit `58173a7` — CLOSED (human accepted the documented `qs` limitation)

Human decision (2026-12-23): ACCEPT the documented `qs` limitation. Close MF-3 with `qs` recorded as a known limitation. Reason: `express@4.22.2` pins `qs` to `~6.15.1`; the override was declined.

| Criterion | Result | Evidence |
|---|---|---|
| 1. No `proxy-addr`, `body-parser`, `qs`, `semver`, or `ip-address` findings in server prod audit | **PARTIAL** | `proxy-addr` and `body-parser` cleared (installed 2.0.8 and 1.20.9). `ip-address` and `semver` cleared. `qs` remains: top-level 6.15.5 in the vulnerable range, nested 6.16.3 under body-parser. `express@4.22.2` pins its own `qs` (`~6.15.1`), so clearing it needs an express upgrade or a `package.json` override. The human declined the override. **Human-approved deviation, documented here as a known limitation.** |
| 2. `package.json` unchanged, only `package-lock.json` changed | PASS | `git diff 285256f HEAD --stat` shows only `my-app/server/package-lock.json` (31 insertions, 27 deletions). |
| 3. `sqlite3` remains 5.1.7 | PASS | Installed `sqlite3@5.1.7`. |
| 4. Full suite passes | PASS | Full suite 27/27 at HEAD. |
| 5. Express still serves items routes | PASS | Covered by the full suite (API specs). |

Current server audit: prod 9 (1 critical `tar`, 4 high in the `sqlite3`/`node-gyp`/`make-fetch-happen`/`cacache` chain, 2 moderate, 2 low). Full 11. The `sqlite3` 6.0.1 bump is still deferred (S-9). `my-app/` root prod 0. Client full 55, unchanged (S-8).

**Known limitation (for the PR):** `qs` moderate (GHSA-x5fp-wj9c-mxmx, GHSA-6pq8-jhm2-2vcw, GHSA-4mjr-xmp4-gh2g) remains in the server runtime tree because `express@4.22.2` pins `qs` to `~6.15.1`. Reason: the only non-breaking clearing path needs an express upgrade or an override, and the human declined the override in this round. The affected code path is the query-string parser; this app passes `category` as a single string, and arrays are rejected with 400 (covered by the repeated-param spec). Re-check on the next express release.

**Status: CLOSED.** Criteria 2-5 pass. Criterion 1 is met except for `qs`, which is recorded above as a known limitation and was accepted by the human.

### MF-4 — commit `e9f9eeb` — OPEN until Stage 8 carries the numbers

| Criterion | Result | Evidence |
|---|---|---|
| 1. R16 row no longer says "unchanged"; names the 1,667-row set | PASS | `docs/plans/impl-plan.md` line 46: "The filtered query is the same, but its result set changed ... 1,667 rows (about 1,000 before)". The word "unchanged" does not appear in the R16 row (grep count 0). |
| 2. Numbers from a fresh run, with command, DB path, and result | PASS | Commit `e9f9eeb` records the command (`DB_PATH=<scratch>/load.db`, `LOAD_TEST_BASE_URL=http://localhost:5910`), the results (unfiltered 109.81 ms, filtered 23.75 ms over 1,667 rows, categories 11.27 ms), and `NFR-1 PASSED`. I did not reproduce those exact values. My own scratch run gave 122.96 ms, 30.65 ms, and 11.62 ms, all under the threshold, which is within normal variance. |
| 3. PR Test Evidence carries the same numbers, with the T12 baseline marked not comparable | DEFERRED | No PR Test Evidence section exists yet (Stage 8). Cannot be verified now. |

**Status: OPEN, deferred to Stage 8.** Criteria 1-2 pass. Criterion 3 cannot be checked until the Stage 8 PR exists. Human decision (2026-12-23): "MF-4: keep OPEN until Stage 8 (PR Test Evidence)." Carry this forward as a Stage 8 gate: the PR Test Evidence must carry the 109.81 / 23.75 / 11.27 ms numbers from `e9f9eeb` with the T12 baseline labeled not comparable.

## 8. Re-verification summary

| MF | Commit | Status |
|---|---|---|
| MF-1 | `54c88f2` | **Closed** |
| MF-2 | `f060262` | **Closed as documented limitation** (human decision, not a fix). Default-worker lens runs: 2 of 20 failed on R15(g); developer reproduction 0 of 40 failed; one worker 10 of 10 passed. Mutant still detected 10 of 10. |
| MF-3 | `58173a7` | **Closed**: `qs` accepted as a known limitation (human decision). |
| MF-4 | `e9f9eeb` | **Open, deferred to Stage 8**: PR Test Evidence does not exist yet. Criteria 1-2 pass. |

**Stage 6 is complete**, with MF-4 carried into Stage 8 by human decision. Should-notes S-1 to S-10 remain recorded for the PR. The PR must carry the MF-2 and MF-3 known limitations.

## 9. Approvals

Recorded in `.claude/rules/workflow-state.md` (Approvals table): the 2026-12-23 findings agreement (row 6), the re-verification row (row 6b), the decision row (row 6c), and the closing decision row (row 6d). Row 6d closes MF-2 as a documented limitation, keeps MF-4 open until Stage 8, and completes Stage 6.
