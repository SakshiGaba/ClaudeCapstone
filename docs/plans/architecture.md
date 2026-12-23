# Architecture: ITEMS-101 — Categorize and Filter Items

**Status:** Revision 2 (re-run), confirmed with human on 2026-12-23 (answers Q0-Q7, recorded in `.claude/rules/workflow-state.md` Approvals). Reviewed at Stage 3 on 2026-12-23 (`docs/plans/design-review.md`). Amendments from that review are tagged "Revised per Design Review" and recorded in Approvals (stage 3a). The Stage 3 review reopens Q2 (label rule, see §4 Flow C and §6). See §9.
**Revision history:** Rev 1 confirmed 2026-09-12 (commit `f13efd2`), revised per Design Review 2026-09-12 (commit `52b152d`). Rev 2 rewrites this document in place as an as-built record plus the gap fixes below. The rev 1 text is preserved in git history.
**Builds on:** `docs/plans/requirements.md` (revision 2, 2026-12-23; FR-1..FR-8, NFR-1..NFR-4)

## 1. Overview

The ITEMS-101 category feature is already implemented on branch `rerun/items-101-e2e` (T1-T12 from the first run are ancestors of `HEAD`). This revision records that as-built design and specifies the changes needed to meet requirements revision 2 where the built code falls short:

- the filter dropdown must show exactly one option per case-insensitive category, sourced from all items rather than only the currently filtered set (new read-only endpoint `GET /api/categories`);
- the dropdown's "All" option must not collide with a category literally named `All`;
- `GET /api/items` must trim its `category` query value after the type check;
- the 50-character limit counts Unicode code points, not UTF-16 units;
- the server must not accept requests before the schema migration has completed.

No new frameworks, services, or dependencies are introduced. The database schema is unchanged from the as-built state. Case-insensitive matching is ASCII-only on both server and client (a documented known limitation, see §8).

## 2. Component Diagram

```
  React client (client/src/App.js)              Express server (server/index.js)                 SQLite (server/db/app.db)
  ------------------------------                ---------------------------------                ------------------------------
  add form: name, category (text)  --POST-->    POST /api/items {name, category?}     --SQL-->   items (id, name,
                                                  type-check -> trim -> default ->                 category TEXT NOT NULL
  filter select                                    length (code points) -> INSERT                 DEFAULT 'Uncategorized')
    value ""      = All (client-only)                                                              
    value <key>   = ASCII-lowercased category  GET  /api/items?category=<v>           --SQL-->   idx_items_category_lower
                                                  type-check -> trim -> LOWER match               ON items (LOWER(category))
  dropdown options <-- GET /api/categories --  GET  /api/categories (NEW, read-only) --SQL-->   
    (+ union with active filter)                  one row per ASCII-case group,                 
                                                  label = oldest item's spelling                
  delete button    --DELETE-->                  DELETE /api/items/:id (unchanged)                
                                                                                                 
  empty-state message                           startup: migrate, THEN app.listen()  (gated)  
                                                  fail-fast exit on migration error
```

## 3. Components and Responsibilities

| Component | Responsibility | What changes for this story |
|---|---|---|
| `client/src/App.js` | Renders the add form, filter select, item list, and empty state; holds filter state | **As built (T4-T7):** category text input on the add form; filter select; empty state (FR-5); delete under filter (FR-6, no extra code). **Rev 2 changes:** (1) dropdown options come from `GET /api/categories`, plus the active filter's category if it is no longer in that list (so the select stays on it at zero items, per FR-5); (2) the "All" option has value `""`, and `loadItems` omits the `category` param when the filter value is empty; (3) option values are ASCII-lowercased keys and option labels are the display spelling (Flow C); (4) the dedupe/match key is computed with an ASCII-only fold, never `String.prototype.toLowerCase()`; (5) after any successful add or delete, refresh both the category list and the items under the current filter. **Revised per Design Review:** (6) the empty-state conditional and the union check (today `filter !== 'All'`, App.js lines 27 and 99) must test the empty sentinel `""` instead; otherwise an empty unfiltered list shows "No items in this category"; (7) `loadItems` and the categories fetch each take a request sequence number and discard stale responses (Flow B step 6); (8) a failed categories fetch keeps the previous option list (Flow C step 6); (9) option sorting and the union rule are in Flow C step 3. |
| `server/index.js` | Express routes, request validation, SQL access, startup migration | **As built:** `POST /api/items` type-checks `name` and `category` before any `.trim()`, trims, defaults blank to `Uncategorized`, rejects over-length (FR-1, FR-7); `GET /api/items` type-checks `category` and matches with `LOWER(category) = LOWER(?)`; `PRAGMA`-guarded `ALTER TABLE` and `CREATE INDEX IF NOT EXISTS` at startup. **Rev 2 changes:** (1) length check counts code points (`[...trimmed].length > 50`), per Q6; (2) `GET /api/items` trims the `category` value after the type check, per Q5 (a blank result maps to `Uncategorized`, see Flow B); (3) new `GET /api/categories` (Flow C), per Q1/Q2; (4) `app.listen()` is called only from the single migration completion point, after steps 1-3 succeed, and any migration error still exits the process with status 1, per Q7 (mechanism in §5, Revised per Design Review). |
| `server/db/app.db` (SQLite) | Persistent storage | **As built, unchanged in rev 2:** `category TEXT NOT NULL DEFAULT 'Uncategorized'` (FR-8) and `idx_items_category_lower` on `LOWER(category)` (NFR-1). No `category_key` column (Q3). |
| `tests/app.spec.js` (Playwright) | End-to-end verification | **As built:** specs for add with/without category, whitespace-only default, filter, zero-match empty state, delete under filter, over-length rejection, non-string 400s, case-insensitive filter, live add under filter, and pre-existing-row backfill. **Rev 2 additions required (NFR-4 "all new/changed behavior"):** see §7. Written in Stage 5/7, not in this stage. |

No new components are introduced. The only new surface is one read-only endpoint (`GET /api/categories`). `client/package.json`'s existing `proxy` setting already routes `/api/*` to Express in development.

## 4. Data Flow

### Flow A — Add an item with a category

1. User enters a name and optionally a category, then submits. Client sends `POST /api/items` with `{ name, category }`. An empty category input is sent as `""`.
2. **Server type-checks first:** if `name` is not a string, respond `400` ("Name is required"). If `category` is present and not a string, respond `400`. An absent `category` (`undefined`) is not a type error.
3. Server trims `name` and rejects it with `400` if empty after trim (existing behavior).
4. Server trims `category` (absent is treated as `""`).
5. **Length (rev 2, Q6):** if `[...trimmedCategory].length > 50` (code points, after trim), respond `400` with a validation message (FR-7). Client shows the error and does not clear the form.
6. If `trimmedCategory` is empty, store `"Uncategorized"` (FR-1, FR-7 — whitespace-only is not an error).
7. Otherwise store `trimmedCategory` as typed (casing preserved, FR-2).
8. On success, respond `201` with `{ id, name, category }`. Client clears the form, then refreshes the category list and the items under the current filter, so the new item appears immediately if it matches the active filter (FR-4).

### Flow B — Filter the list by category

1. The filter select holds a value: `""` for All, or an ASCII-lowercased category key (Flow C).
2. `loadItems` issues `GET /api/items?category=<encodeURIComponent(value)>` when the value is non-empty, and `GET /api/items` otherwise. The client never sends the literal sentinel string `All`.
3. **Server:** if `category` is present and not a string, respond `400` (repeated query param). Otherwise trim it (**rev 2, Q5**). If the trimmed value is empty, match as `Uncategorized` (the same normalization applied on write; this is an architecture decision, see §8 item 2). Then run:
   `SELECT * FROM items WHERE LOWER(category) = LOWER(?) ORDER BY id DESC`
   which uses `idx_items_category_lower`. The server never special-cases any specific string value (so a category literally named `All` is filterable).
4. If zero rows match, the client renders the empty-state message and keeps the filter value unchanged (FR-5). The empty-state check tests for the empty sentinel `""`, not the string `'All'` (Revised per Design Review).
5. The All option (`""`) omits the param and returns the unfiltered list (FR-3).
6. **Stale-response guard (Revised per Design Review):** each `loadItems` call takes an increasing request sequence number. A response whose sequence number is not the latest request is discarded, so a fast filter change never shows rows for a previous filter.

### Flow C — Populate the filter dropdown (new in rev 2)

1. On initial load, and after each successful add or delete, the client calls `GET /api/categories`.
2. **Server** returns one entry per ASCII-case-insensitive category group, labeled with the category spelling of the highest-`id` (newest) item in that group (Q1; the label rule is Q2 as reopened at Stage 3, Revised per Design Review, see §6). The label can change as items are added: a newer item with different casing relabels its group.
   ```sql
   SELECT i.category
   FROM items i
   JOIN (SELECT MAX(id) AS max_id FROM items GROUP BY LOWER(category)) m
     ON i.id = m.max_id
   ORDER BY LOWER(i.category)
   ```
   Response: a JSON array of strings, e.g. `["Home", "Work"]`. The response covers all items regardless of any active filter.
3. **Client builds options:**
   - First, the fixed option `All` with value `""`.
   - Then one option per returned category: **value** = `asciiKey(category)`, **label** = the returned category spelling.
   - `asciiKey(s)` = `s.replace(/[A-Z]/g, c => c.toLowerCase())`. It folds only ASCII letters, matching SQLite `LOWER()` (Q3). `toLowerCase()` must not be used here.
   - **Union with the active filter (carried from rev 1 / T6):** if the filter value is non-empty and no option has that value, add an option for it, labeled with the last-known display spelling. This keeps the select on the selected category when that category has zero items (FR-5). The client therefore keeps a `filterLabel` alongside the filter value.
   - **Sorting (Revised per Design Review, Q9):** the option list, including any union entry, is sorted by one rule: compare `asciiKey` values with `<`, not `localeCompare`. This matches the server's `ORDER BY LOWER(...)`. The union entry is placed by that sort, not appended.
4. Because option values are keys, not spellings, the selection survives the label changing (for example, when the newest item in a group is deleted, or a differently cased item is added, and the label moves from `Work` to `work`). Revised per Design Review: the label follows the newest item, so it can change on any add or delete in that group.
5. Selecting an option sends its key, e.g. `?category=work`. The server match is case-insensitive, so the result is the same as sending the label.
6. **Fetch failure (Revised per Design Review, Q8):** if `GET /api/categories` fails, keep the previous option list and the union entry. The categories fetch and the items fetch are independent, so a categories failure does not block the items refresh.

### Flow D — Delete an item while a filter is active

1. User clicks Delete on a visible (filtered) row. Client sends `DELETE /api/items/:id` (unchanged endpoint and behavior).
2. On success, the client refreshes the category list (Flow C) and the items under the current filter (Flow B). If the deleted item was the last one in the active category, the result is the Flow B zero-match case: empty state, filter unchanged (FR-5, FR-6). The option for the now-empty category stays in the dropdown while it is selected, via the union in Flow C step 3.

## 5. Data Model / Schema Changes

No schema change in rev 2. The as-built DDL, executed at startup in this order:

```sql
-- 1. Base table (existing, unchanged):
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL
);

-- 2. Guarded by PRAGMA table_info(items): run only if 'category' is absent.
ALTER TABLE items ADD COLUMN category TEXT NOT NULL DEFAULT 'Uncategorized';

-- 3. Expression index for case-insensitive lookups (NFR-1). Run after step 2.
CREATE INDEX IF NOT EXISTS idx_items_category_lower ON items (LOWER(category));
```

Existing rows are backfilled by the `DEFAULT` clause when the column is added (FR-8).

**Startup sequencing (rev 2, Q7; single completion point, Revised per Design Review):** the migration is one function, `runMigrations(done)`, with one completion point:
1. `CREATE TABLE IF NOT EXISTS items` (step 1). On error, call `done(err)`.
2. `PRAGMA table_info(items)`. If `category` is absent, run the `ALTER` (step 2); otherwise skip it. An error in either path calls `done(err)`.
3. Both branches then call the same `ensureCategoryIndex(done)`, which runs step 3 and calls `done(err)` on error or `done(null)` on success. No other path calls `done`.

`done(err)` is the only caller of `app.listen()`. On error it logs `Fatal: ...` and calls `process.exit(1)`, as built. On success it calls `app.listen(PORT, ...)`. The module-scope `app.listen` at `server/index.js` line 135 (as built) is removed. Until `done(null)` runs, the server accepts no connections, so no request can reach a route that depends on the `category` column.

## 6. Technology Choices

| Decision | Choice | Rationale |
|---|---|---|
| Migration strategy | Runtime auto-migration at startup, guarded by `PRAGMA table_info`; **listen gated on migration completion; fail-fast on error** (Q7) | Rev 1 confirmed the runtime approach (no migration framework exists; a framework would be disproportionate for one column). Gating listen removes the early-request race in the as-built code. Fail-fast matches the Design Review default (rev 1 §2). |
| Case-insensitive matching | SQLite expression index on `LOWER(category)`, queries use `LOWER(?)`; **ASCII-only folding** on server and client; no `category_key` column (Q3) | Keeps stored casing for display (FR-2) and makes filtering index-backed (NFR-1) without a shadow column that must be kept in sync. ASCII-only is a known limitation (§8 item 1). |
| Dropdown option source | New read-only endpoint `GET /api/categories` (Q1), returning distinct categories across all items | The dropdown must list all categories (FR-3), not just those in the filtered list. Loading every row to build the dropdown would be wasteful at 10k items. This supersedes the rev 1 "no new endpoint" choice for filter transport only: items are still filtered by the query param on `GET /api/items`. |
| Category label | Spelling of the highest-`id` (newest) item in each case-insensitive group. **Q2 reopened at Stage 3 design review (Revised per Design Review):** the rev 2 oldest-item rule is superseded by the newest-as-displayed rule, which matches FR-2's "as displayed" wording. Trade-off: the label can change as items are added or deleted (a newer item with different casing relabels the group). The option value (key) is unaffected, so the selection holds. |
| Dropdown option value | ASCII-lowercased key (decision within Q2/Q3; see §8 item 3) | Keeps the selection valid when the group's display label changes; the server's case-insensitive match makes key and label equivalent for filtering. |
| "All" sentinel | Client-only empty value `""` (Q4); the server never special-cases any string value | Lets any category string, including `All`, be selected and filtered. |
| Input type-checking | Explicit `typeof === 'string'` guard on `name`/`category` (body) and `category` (query), `400` before any `.trim()` or comparison (rev 1 Design Review finding B) | Prevents uncaught-exception `500`s on malformed input, required for NFR-4 invalid-input coverage. |
| Query-value trimming | `GET /api/items` trims `category` after the type check (Q5) | Makes the query consistent with values normalized on write. |
| Length unit | Unicode code points, `[...s].length` (Q6) | Matches the user's sense of "characters" better than UTF-16 units, which double-count characters outside the Basic Multilingual Plane. Grapheme clusters are not counted (§8 item 4). |
| Validation location | Server-side only, in `server/index.js` (rev 1; NFR-2) | Follows the existing `name` validation pattern; no separate validation library. |

## 7. Non-Functional Considerations

| NFR | How this design satisfies it |
|---|---|
| NFR-1 (200ms / 10k items, `GET /api/items`) | `idx_items_category_lower` serves `WHERE LOWER(category) = LOWER(?)`. **Not yet measured for the new endpoint:** `GET /api/categories` uses `GROUP BY LOWER(category)` and a `MIN(id)` join. The expression index can serve the grouping, but SQLite may not use it for `MIN(id)` per group. It is outside NFR-1's stated scope, but the T12 load measurement should include it. Expected to be well within 200ms at 10k rows, not verified. **Revised per Design Review:** Stage 4 (`impl-plan.md`) must add a measurement task for `GET /api/categories` at 10k rows, using the T12 method. T12 is closed and measures only `GET /api/items` (`server/scripts/load-test.js`), so this is an open task. |
| NFR-2 (server-side enforcement) | Type-checking, trimming, validation, and filtering all live in `server/index.js`. `GET /api/items?category=` returns correctly filtered results for direct API calls, including trimmed values. The dropdown is UI only. |
| NFR-3 (backward compatibility) | `ALTER TABLE ... DEFAULT 'Uncategorized'` backfills existing rows. Existing endpoint contracts are unchanged. Two additive or edge-case changes: `GET /api/categories` is new, and `GET` now trims its value (a query with surrounding whitespace previously matched nothing, so no working client is affected). |
| NFR-4 (test coverage) | The enumerated NFR-4 cases are covered by the as-built specs. Rev 2 adds Playwright cases for behavior not in the enumerated list: (a) `GET` with surrounding whitespace on `category` is trimmed; (b) `GET /api/categories` returns one entry per case-insensitive group, labeled with the oldest item's spelling; (c) the dropdown after add and after delete while a filter is active, including a zero-item selected category; (d) a category literally named `All` is selectable and filters correctly; (e) the empty-value All option; (f) code-point length: 50 emoji (100 UTF-16 units) are accepted, 51 are rejected. Added per Design Review: (g) listen gating: a startup test against a DB that needs migration confirms the server accepts no connection until migration completes; (h) fail-fast: a migration error (for example, an unwritable DB path) exits with status 1 and logs `Fatal:`; (i) blank query mapping: `GET /api/items?category=` and `?category=%20%20` return the `Uncategorized` rows (accepted decision). These are written in Stage 5/7. |

## 8. Risks / Open Questions for Design Review

1. **Requirements gap: FR-2 is not fully met for non-ASCII letters.** FR-2 requires case-insensitive comparison. Under the Q3 decision, `"Ärger"` and `"ärger"` are different categories on both server and client, and show as two dropdown options. Human-confirmed as a known limitation. It must appear in the PR's Known Limitations and is recorded here because it does not satisfy FR-2 literally for non-ASCII input. **Verification (Stage 3, 2026-12-23):** `SELECT LOWER('Ä')` on the installed `sqlite3` 5.1.7 build (SQLite 3.44.2) returns `Ä` unchanged. SQLite folding is therefore ASCII-only, and the server agrees with the client's `asciiKey`. Repeat this check before the PR Known Limitation is written (Stage 8) and whenever `sqlite3` changes. Requirements FR-2 carries a matching note.
2. **Unspecified case: blank `category` query value.** Requirements do not say what `GET /api/items?category=` (or a whitespace-only value) means. This design maps it to `Uncategorized`, which mirrors the write-side default. This is an architecture decision not covered by Q0-Q7. Stage 3 should confirm it. The alternative is returning an empty list.
3. **Option value vs. label split.** Dropdown values are ASCII-lowercased keys, and labels are the display spelling (Flow C). This follows from Q2 and Q3 but was not an explicit answer. Stage 3 should confirm.
4. **Code points are not graphemes.** A user-perceived character made of several code points (combining marks, some emoji sequences) counts as more than one under Q6. Accepted as the chosen unit; limitation to document.
5. **Unverified performance of `GET /api/categories`.** See NFR-1 above. Measure in the T12 load test before claiming the 200ms budget covers it. **Open (Revised per Design Review):** Stage 4 must add the measurement task (see §7). Status: not measured.
6. **Dropdown staleness.** The client refreshes categories only on load and after its own add or delete. A category added in another browser session appears on the next page load. Acceptable for this single-user app scope.
7. **Single-instance migration assumption** (carried from rev 1 §8). Startup migration assumes one server instance. Unchanged by rev 2.
8. **Stage 1 carried-forward whitespace conflict: resolved, not reopened.** Story AC #7 (reject whitespace-only) is superseded by requirements Q5 and FR-7 (default to `Uncategorized`). Binding per Design Review 2026-09-12 and reconfirmed in the 2026-12-23 requirements revision. Code Review should treat it as settled.
9. **Label churn (Revised per Design Review):** the group label follows the newest item (§6). Adding a differently cased item relabels the option. The selection is unaffected because option values are keys. Accepted; list in the PR as known behavior.

## 9. Design Review Linkage

- **Rev 1 Design Review (2026-09-12, `docs/plans/design-review.md`, approved as revised).** Must-address items are incorporated: input type-checking (§3, §4 Flow A, §6) and the whitespace-only decision (§8 item 8). Deferred items map as follows: migration-failure behavior is now the explicit Q7 decision (listen gated, fail-fast on error, §5); NFR-1 load-test planning is T12 in `docs/plans/impl-plan.md`; the "All" sentinel note is now the Q4 decision (client-only empty value, §3, §4 Flow B, §6), which keeps the Design Review requirement that the server never special-cases any string.
- **Rev 2 reviewed at Stage 3 (2026-12-23).** The review is `docs/plans/design-review.md`, which overwrites the 2026-09-12 file (first-run version in git history). Amendments are tagged "Revised per Design Review" in §3, §4, §5, §6, §7 and §8. Q2 is reopened (newest-as-displayed label). Open for Stage 4: the impl-plan update, including the `GET /api/categories` measurement task and the Q7 gating and fail-fast tests. Open for PR: Known Limitations for the ASCII fold, code points, and label churn.
- **Impl plan is stale for rev 2.** `docs/plans/impl-plan.md` was written against rev 1. It does not cover `GET /api/categories`, the option value/label split, the `GET` trim, the code-point length rule, or listen gating. It must be updated at Stage 4 before any further Stage 5 work.
- **Built code vs. rev 2.** The built code currently differs from rev 2 in: the dropdown option source and dedupe (case-sensitive, from the filtered list); the "All" sentinel value; the `GET` trim; the length unit (UTF-16 `.length`); and listen gating. These are the implementation deltas for Stage 5.
