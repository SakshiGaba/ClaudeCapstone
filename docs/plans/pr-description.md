# PR Draft: ITEMS-101 — Categorize and Filter Items (re-run)

**Status:** DRAFT for human approval. Not opened. Nothing pushed.
**Proposed title:** `ITEMS-101: Categorize and filter items (re-run)`
**Head:** `rerun/items-101-e2e` at `4956e00` (code identical to `9d7ca72`; later commits are docs and state only)
**Base:** `main`
**Sources:** `docs/plans/requirements.md`, `architecture.md`, `design-review.md`, `impl-plan.md`, `code-review.md`, `verification-report.md`; `git diff` against `main` and `e462cf3`.

---

## Summary

ITEMS-101 lets each item carry one free-text category, defaulting to `Uncategorized`, and adds a category filter to the item list with an "All" option. Categories are matched case-insensitively and the dropdown shows one option per category, so a long flat list can be narrowed to one group without scrolling. The server enforces filtering and validation (categories are trimmed, then limited to 50 code points), and existing items are backfilled to `Uncategorized` by a column default migration.

---

## 1. Changes Made

**Scope note:** `main` already contains the first-run feature code. The re-run code change against `main` is exactly `e462cf3..HEAD` for the six code files below (`main` and `e462cf3` are identical for `server/index.js`, `client/src/App.js`, `server/scripts/load-test.js`, and `server/package-lock.json`). The diff against `main` also includes the pipeline scaffolding and document moves listed in group 5; see the approver note at the end of this draft.

Line counts are `git diff --stat` (insertions plus deletions) for `e462cf3..HEAD`.

### Server

- **`my-app/server/index.js`** (124 lines): the migration becomes one `runMigrations(done)` with a single completion point, so `app.listen` runs only after the migration succeeds and every error exits 1 with `Fatal:` (impl-plan R1). Adds the `DB_PATH` test override; the default path is unchanged (R2). Category length is checked as code points after trimming (R3). `GET /api/items` trims `category`, maps a blank value to `Uncategorized`, and leaves an absent parameter unfiltered (R4). Adds read-only `GET /api/categories`, one newest-spelling entry per case-insensitive group (R5). Adds `category` validation and the `Uncategorized` default on create (FR-1, FR-7).
- **`my-app/server/package-lock.json`** (58 lines): non-breaking `npm audit fix` in the server tree. `package.json` is unchanged and `sqlite3` stays at 5.1.7 (MF-3).

### Client

- **`my-app/client/src/App.js`** (78 lines): the "All" option uses an empty value and the filter is omitted from the request when empty (R6). Dropdown options come from `GET /api/categories`, keyed by an ASCII-lowercase key with the newest spelling as label (R7). Stale-response guards for items and categories, and both lists refresh after add and delete (R8). `loadItems` checks `r.ok` and shows an explicit error instead of the empty state (MF-1).
- **`my-app/README.md`** (1 line): adds the `GET /api/categories` row to the API table.

### Tests

- **`my-app/tests/app.spec.js`** (235 lines): updated value assertions for the key-valued dropdown (R9). New specs for case-variant options (R10), All and union behavior (R11), the categories API (R12), query trim and blank mapping (R13), and the 50-code-point boundary (R14). Adds two MF-1 specs for a failed items load.
- **`my-app/tests/startup.spec.js`** (119 lines, new): R15 startup gating (g, lock-based, per MF-2) and fail-fast (h). Includes the gap-3 migration backfill test.
- **`my-app/tests/support/temp-server.js`** (84 lines, new): helper that spawns test servers on temporary databases and free ports for the startup specs. *Not a numbered impl-plan task.*
- **`my-app/tests/validation.spec.js`** (55 lines, new): gap-1 (padded category stored trimmed) and gap-2 (50 code points with padding). *Added in Stage 7; not an impl-plan task.*

### Load test

- **`my-app/server/scripts/load-test.js`** (14 lines): `DB_PATH` override, case-variant seed categories, and timing for `GET /api/categories` (R16).

### Docs (SDLC artifacts)

- **`docs/plans/requirements.md`** (moved from `my-app/requirements.md`, rev 2): clarified requirements, including the rev 2 decisions for Q5 to Q7.
- **`docs/plans/architecture.md`**, **`design-review.md`**, **`impl-plan.md`**, **`code-review.md`**, **`verification-report.md`** (new under `docs/plans/`): Stage 2 to 7 artifacts for the re-run. The four `my-app/*.md` copies from `main` are removed.
- **`docs/plans/ITEMS-101-user-story.docx`** (moved from `stories/`): source story.

### Pipeline scaffolding (differs from `main`)

These files differ between `main` and this branch, but they are not part of the feature. The approver decides whether they belong in this PR.

- `.claude/`: agents renamed (`orchestrator` to `chronicle-auditor`, `implement` to `forge-developer`, and others); `commands/run-sdlc-workflow.md` added; `hooks/check-secrets.sh` added; `hooks/check-stage-approval.sh`, `scripts/record-approval.sh`, `pipeline-state.md`, `approvals/`, and `skills/sdlc-implementation/` removed; `rules/` added; `settings.json` modified.
- `CLAUDE.md` (modified), `README.md` (added), `.env.example`, `.mcp.json`, `context/workflow-context.json` (added), `.gitignore` (modified), `.vscode/settings.json` (removed).
- `docs/functional_page.html`, `docs/technical_page.html`, `docs/workflow-report-WF-2026-001.html` (added); `stories/README.md` (removed).

**Cross-check against impl-plan:** R1 to R5 map to `index.js`, R6 to R8 to `App.js`, R9 to R14 to `app.spec.js`, R15 to `startup.spec.js`, and R16 to `load-test.js`. `temp-server.js` and `validation.spec.js` are not impl-plan tasks; they come from Stage 6 (MF-2) and Stage 7 (gap tests).

---

## 2. Test Evidence

### 2.1 Playwright (end-to-end)

Command, from `my-app/`:

```
DANGEROUSLY_DISABLE_HOST_CHECK=true npx playwright test
```

- **30 tests** (`app.spec.js` 25, `validation.spec.js` 2, `startup.spec.js` 3), chromium project.
- **Two full runs, both 30 passed, exit 0**, on the same code (`9d7ca72`; `HEAD` changes since then are docs and state only). No retries used in either run.
- **Known flake, R15(g):** the listen-gate test failed on its `accepted` assertion in some full-suite parallel runs. Across all records: **3 failures in 95 executions (about 3%)**. Breakdown:

| Set of runs | Executions | Failures |
|---|---|---|
| Stage 6 lens review (default workers) | 20 | 2 |
| Stage 6 developer reproduction | 40 | 0 |
| Stage 7 pre-gap full-suite runs | 3 | 1 |
| Stage 7 startup-only batches (pre-gap) | 20 | 0 |
| Stage 7 re-run full suite (Runs A and B) | 2 | 0 |
| Stage 7 re-run startup-only batch | 10 | 0 |
| **Total** | **95** | **3** |

  Startup-only batches: 0 of 30. Root cause not identified. The ungated mutant still fails R15(g) 10 of 10, so gate removal is still detected. **`retries: 1` in `playwright.config.js` can hide this failure in full-suite runs.** See Known Limitations 7 and 14.

### 2.2 NFR-1 load test (dated 2026-12-23)

Script: `my-app/server/scripts/load-test.js`. Fresh scratch database (never `app.db`), 10,000 items seeded, 5 timed requests per endpoint after a discarded warm-up. Threshold: under 200 ms.

**Approved run (2026-12-23, about 17:59 local):**

| Endpoint | Rows | avg | max | Result |
|---|---|---|---|---|
| `GET /api/items` (unfiltered) | 10,000 | 72.76 ms | 99.91 ms | < 200 ms |
| `GET /api/items?category=Fruit` (filtered) | 1,667 | 27.49 ms | 32.02 ms | < 200 ms |
| `GET /api/categories` (dropdown) | 10 groups | 15.68 ms | 17.13 ms | < 200 ms |

**NFR-1: PASSED.**

**Second run, same day, fresh scratch database (disclosed):**

| Endpoint | avg | max | Result |
|---|---|---|---|
| Unfiltered | 38.48 ms | 46.97 ms | < 200 ms |
| Filtered | 13.88 ms | 24.11 ms | < 200 ms |
| Categories | 12.59 ms | 16.58 ms | < 200 ms |

**NFR-1: PASSED.** The two runs on the same code differ by about 2x, which is machine-load variance. Both are under threshold. The approved set above is the one reported.

**Earlier records, not comparable and not current:** commit `e9f9eeb` measured 109.81 / 23.75 / 11.27 ms (unfiltered / filtered / categories) on the same 1,667-row filtered set. The first-run T12 baseline (142 to 146 ms unfiltered, 26 to 28 ms filtered) used a different data set.

### 2.3 Reproduce the load test

From `my-app/server`, with a scratch path outside the repo:

```
DB_PATH=<scratch>/load.db PORT=5910 node index.js
```

In a second shell, from `my-app/server`:

```
DB_PATH=<scratch>/load.db LOAD_TEST_BASE_URL=http://localhost:5910 node scripts/load-test.js
```

---

## 3. Known Limitations

1. **ASCII-only case folding.** Only ASCII letters match case-insensitively. `"Ärger"` and `"ärger"` are two categories with two dropdown options (FR-2).
2. **Length counts code points, not graphemes.** The 50-character limit counts Unicode code points, so combining marks and ZWJ emoji sequences count as more than one (FR-7 says "characters").
3. **Label churn.** The dropdown label follows the newest item's spelling, so adding a differently cased item relabels the option. The selection still holds because option values are stable lowercase keys.
4. **`qs` moderate in the server runtime tree** (GHSA-x5fp-wj9c-mxmx, GHSA-6pq8-jhm2-2vcw, GHSA-4mjr-xmp4-gh2g). `express@4.22.2` pins `qs` to `~6.15.1`. The human declined an override. Array query parameters are rejected with 400.
5. **`sqlite3` 5.1.7 build chain.** `tar` (critical), and `node-gyp`, `make-fetch-happen`, `cacache` (high), run at install time only. Clearing them needs the breaking `sqlite3` 6.0.1 bump, which is deferred. `nodemon` and `minimatch` (moderate) are devDependencies.
6. **Client dev toolchain.** 55 audit findings, all in `react-scripts` 5.0.1 dev tooling. The production build compiles and the shipped bundle excludes them. Root `shell-quote` (critical) is devDependency tooling.
7. **R15(g) listen-gate test can fail spuriously.** Under full-suite parallel load, its `accepted` assertion can fail. Rate: 3 of 95 executions across all records (about 3%); 0 of 30 in startup-only batches. Root cause not identified. The ungated mutant still fails 10 of 10.
8. **R12 narrowed.** When `?category=` is passed, the categories API test compares only its own groups. The full-list comparison was removed because other specs write to the shared database concurrently.
9. **Shared `app.db` writes.** The FR-8 spec and the R10 to R13 specs write fixtures to the shared `app.db` through the shared web server, which accumulates them across runs. `load-test.js` defaults to `app.db`, so set `DB_PATH` for load tests.
10. **Stale-response guard and categories fallback are untested.** The R8 guard was checked by reading the code, not by a spec. The fallback when `GET /api/categories` fails has no spec.
11. **Untested edge paths.** `DELETE` of a non-existent or non-numeric ID returns `200 {deleted: 0}` with no spec. `addItem` has no handling for a network failure.
12. **Single-instance migration.** The startup `ALTER TABLE` assumes one server instance. If two start together, the second fails with "duplicate column" and exits 1. This is a visible crash, not silent corruption.
13. **Dropdown staleness across sessions.** Categories refresh on page load and after this client's own add or delete. A category added in another session appears on the next page load. Accepted for the single-user scope.
14. **Playwright retry can mask flakes.** `retries: 1` recovers timing-sensitive failures, including the R15(g) failure in item 7.
15. **Minor, non-blocking.** `DB_PATH` is honored in every environment. `name` has no length cap (outside the requirements). The category type check and the `'Uncategorized'` literal are duplicated in the server.

---

## 4. Reviewer Checklist

**Correctness**
- [ ] FR-1: add with category stores it trimmed; omitted, blank, or whitespace-only defaults to `Uncategorized`.
- [ ] FR-2: case-variant categories show one dropdown option labeled with the newest spelling; ASCII-only scope understood (Known Limitation 1).
- [ ] FR-3: filter by category; the "All" option (empty value) omits the parameter.
- [ ] FR-4: an item added under an active filter appears without a reload.
- [ ] FR-5: a zero-item filter shows the empty-state message and keeps the selection.
- [ ] FR-6: delete under an active filter keeps the filter.
- [ ] FR-7: trim first, then a 50-code-point limit; 51 is rejected with 400.
- [ ] FR-8: `ADD COLUMN ... DEFAULT 'Uncategorized'`; pre-existing rows show `Uncategorized`.
- [ ] NFR-1 spot-check: rerun the load test with the command in section 2.3 and confirm NFR-1 PASSED.
- [ ] NFR-2 spot-check: `GET /api/items?category=...` returns filtered rows without the client.
- [ ] NFR-3 spot-check: a pre-migration database starts and serves items with `category: "Uncategorized"`.
- [ ] NFR-4 spot-check: the enumerated cases (add with, add without, whitespace-only, filter, case-variant, no matches, over 50, delete under filter) each have a passing spec.

**Security**
- [ ] All SQL uses parameter placeholders (`?`), including the filter and categories queries.
- [ ] Server validates category type and length before use; the client is not the only enforcement point.
- [ ] Error responses are generic 500s with no stack traces or secrets.
- [ ] `DB_PATH` override understood: it is honored in every environment (Known Limitation 15).

**Error Handling**
- [ ] `loadItems` checks `r.ok`; a failed items load shows an alert and does not show the previous filter's rows (MF-1).
- [ ] The error message is distinct from the "No items in this category." empty state.
- [ ] Known gaps accepted: `addItem` network failure and `deleteItem` status handling (Known Limitations 11).

**Test Coverage**
- [ ] `cd my-app && DANGEROUSLY_DISABLE_HOST_CHECK=true npx playwright test` passes (30 tests).
- [ ] Gap tests are present: gap-1 (`validation.spec.js`), gap-2 (`validation.spec.js`), gap-3 (`startup.spec.js`).
- [ ] R15(g) flake understood; a failure is rerun with `--workers=1` before it is treated as a defect (Known Limitation 7).
- [ ] Known untested paths accepted: R8 guard, categories fallback, `DELETE` of a non-existent ID (Known Limitations 10 and 11).

**Code Clarity**
- [ ] Names (`loadItems`, `filterOptions`, `asciiKey`, `filterLabel`) and comments explain why, not what.
- [ ] Test titles: task IDs (T8, R10, R11(c)) noted; acceptable for this PR or to be renamed.
- [ ] Duplication understood: category type check, `'Uncategorized'` literal (Known Limitation 15).

**Dependency Safety**
- [ ] Reviewed Known Limitations 4, 5, and 6 (`qs`, `sqlite3` build chain, client dev toolchain).
- [ ] `server/package.json` is unchanged; `package-lock.json` is the only server dependency change.
- [ ] `sqlite3` remains 5.1.7; the 6.0.1 major bump is deferred.

**Requirements Definition of Done** (`docs/plans/requirements.md` section 6)
- [ ] Stage 2 to 7 items are checked in `requirements.md` after approval. They are currently unchecked (verification report I-11).
- [ ] Stage 7 wording "Unit ... coverage" is reconciled: the repo has Playwright tests only.
- [ ] Stage 8 item is satisfied by this PR.

**Items specific to this story**
- [ ] Case-insensitive matching is ASCII-only, as accepted in the approved limitations. Requirements FR-2 is read with that limitation.
- [ ] The label-is-newest decision (Q6) is understood, including label churn (Known Limitation 3).
- [ ] The two load-test runs (2.2) are read together: the approved set is the reported one, and the second run is disclosed.

---

## 5. Changelog Entry

**Categorize and filter items (ITEMS-101)**

- Items can now have a category. It is free text, up to 50 characters, and defaults to `Uncategorized` when left blank.
- The item list has a category filter with an "All" option. Categories match regardless of letter case for ASCII letters.
- A filtered view stays selected when its last item is deleted and shows a "No items in this category" message. New matching items appear without a reload.
- Existing items appear under `Uncategorized`.
- If the item list fails to load, the app shows an error message instead of an empty list.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---

<!-- ===================================================================== -->
## Approver notes (not part of the PR body; delete before opening)

1. **Scope of the PR against `main`.** The feature code is correct against `main`, but `main..HEAD` is 47 commits and 55 files. It includes the pipeline scaffolding and document moves in section 1, group 5 (the `.claude/` agent renames and removals, `CLAUDE.md`, `stories/`, and the `my-app/*.md` moves). Opening the PR as-is would bring those changes into `main`. Choose one before opening: (a) open it as-is, (b) open it from a branch containing only `e462cf3..HEAD`, or (c) split the scaffolding into its own PR.
2. **MF-4 conflict.** `code-review.md` MF-4 criterion 3 asks the PR Test Evidence to carry the `e9f9eeb` numbers (109.81 / 23.75 / 11.27 ms) labeled as not comparable. `verification-report.md` section 1.3 says not to use them as current. This draft follows the approved verification numbers and includes the `e9f9eeb` numbers only as a labeled non-comparable record. Confirm that wording.
3. **Requirements text vs. code.** `requirements.md` still says "All sentinel" (FR-3, I-5) and "characters" (FR-7, I-6). The code and the approved limitations use an empty value and code points. The draft follows the code. Fix the requirements wording, or accept the mismatch, before merge.
4. **README load-test section.** `my-app/README.md` (I-7) does not match the verified command. The reproduction in section 2.3 is the verified one, not the README text.
5. **Run scope.** The two Playwright runs were on `9d7ca72`. The current `HEAD` (`4956e00`) has no code change since then. Confirm this is acceptable as evidence for the PR head.
