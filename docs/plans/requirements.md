# Requirements: ITEMS-101 — Categorize and Filter Items

**Status:** Finalized after clarification (revision 2, 2026-12-23)
**Source:** `docs/plans/ITEMS-101-user-story.docx` (Epic: Item Organization, Priority: High, Story Points: 5 est.)

## 1. Narrative

As a user of the Items app, I want to assign a category to each item and filter the
item list by category, so that I can organize my items and quickly find items that
belong to a specific group instead of scrolling through one long flat list.

## 2. Clarifying Q&A (resolves the open questions and acceptance-criteria conflicts from the source story)

| # | Question | Decision |
|---|---|---|
| 1 | Is category matching case-sensitive? | **No — case-insensitive.** `"Work"` and `"work"` are the same category for filtering and defaulting. (Carried from prior clarification.) |
| 2 | Free-text or fixed enum of categories? | **Free-text.** Any string is accepted, subject to the length validation in FR-7. No enum for this story. (Carried from prior clarification.) |
| 3 | What happens when the active filter's category has zero items left? | **Show an empty state; do not auto-clear the filter.** The user stays on the selected category and sees a "no items" message until they change or clear the filter. (Carried from prior clarification.) |
| 4 | How to backfill category for pre-existing rows? | **Schema migration with a SQL-level default.** The `category` column is added with `DEFAULT 'Uncategorized'`, so existing rows are backfilled at the database level. (Carried from prior clarification.) |
| 5 | Should a whitespace-only category be rejected (story AC: "the request is rejected with a clear validation message") or defaulted? | **Default to `"Uncategorized"`** (FR-7 as written). Do not reject. The story's acceptance criterion on whitespace-only input is superseded by this decision. *Human decision, revision 2 (2026-12-23).* |
| 6 | When the filter dropdown shows categories that differ only by case (e.g. `"Work"` and `"work"`), how many options appear? | **One option per category, ignoring case, using the newest item's spelling.** See FR-2. *Clarified at Stage 3 design review (2026-12-23): the label is the spelling of the newest item, as displayed.* *Human decision, revision 2 (2026-12-23).* |
| 7 | Is the 50-character limit counted before or after trimming? | **After trimming** (FR-7 as written). *Human decision, revision 2 (2026-12-23).* |

## 3. Functional Requirements

### FR-1 — Add category on item creation
- `POST /api/items` accepts an optional `category` field alongside `name`.
- The add-item form in the UI lets the user optionally enter or select a category when filling in the name.
- If `category` is omitted, blank, or whitespace-only, the stored value is `"Uncategorized"` (see Q5).
- Leading/trailing whitespace on a provided category is trimmed before storage.

### FR-2 — Case-insensitive category identity
- Category comparisons (for filtering and for applying the default) are case-insensitive.
- The category is stored as originally typed (preserving the user's casing for display), but all matching/filtering logic normalizes case before comparing.
- The filter dropdown shows exactly one option per category, deduplicated case-insensitively. The option label uses the spelling of the newest item (highest id) in that category (see Q6, as clarified at the Stage 3 design review). The label can change as items are added. Selecting that option filters by the category regardless of which casing was stored.
- **Known limitation (note added at Stage 3):** case-insensitive matching is ASCII-only, so `"Ärger"` and `"ärger"` are two categories and show as two options. This is an accepted deviation from the literal wording of this requirement, recorded in `architecture.md` §8.1 and to appear in the PR's Known Limitations.

### FR-3 — Filter items by category
- `GET /api/items` accepts an optional `category` query parameter.
- When provided, only items whose category matches case-insensitively are returned.
- When omitted (or set to an "All" sentinel from the UI), all items are returned regardless of category.
- The UI provides a single-select filter control (dropdown or set of tabs) that lists the categories, plus an "All" option, and applies the selection through the `category` query parameter.

### FR-4 — Live-updating filtered view
- When a category filter is active in the UI and a new item matching that category is added, it appears in the filtered list without a manual page reload (client re-fetches or updates state after a successful add).

### FR-5 — Empty state on filtered view
- If the active category filter matches zero items (including the case where the last matching item was just deleted), the UI shows an explicit empty-state message (e.g. "No items in this category") rather than an error or a blank silent screen. The filter selection itself is not changed automatically.

### FR-6 — Deletion respects active filter
- `DELETE /api/items/:id` behaves as today. On success, the item is removed from the underlying data and disappears from any currently active filtered view (see FR-5 for the zero-remaining case).

### FR-7 — Category validation
- A submitted category is trimmed first; the 50-character limit is then checked against the trimmed length.
- A category consisting only of whitespace is treated as "no category provided" (→ defaults to `Uncategorized`, per FR-1), not as a validation error (see Q5).
- A category over 50 characters after trimming is rejected with HTTP 400 and a clear validation message (consistent with the existing `name` validation pattern in `server/index.js`).

### FR-8 — Backward-compatible data migration
- The `items` table gets a new `category TEXT NOT NULL DEFAULT 'Uncategorized'` column.
- Existing rows (created before this feature shipped) are backfilled to `'Uncategorized'` automatically via the column default — no separate backfill script required.

## 4. Non-Functional Requirements

### NFR-1 — Performance
- `GET /api/items`, filtered or unfiltered, must respond in under 200ms for a table of up to 10,000 items. Category filtering must be done with an indexed/efficient query (e.g. `WHERE LOWER(category) = LOWER(?)`), not a full in-memory scan on every request if avoidable.

### NFR-2 — Server-side enforcement
- Category filtering is enforced in the Express API layer via the `category` query parameter. The React client must not be the only place filtering happens — a direct API call with a `category` param must return correctly filtered results.

### NFR-3 — Backward compatibility
- Deploying this change must not break access to items created under the old schema (no `category` column). This is satisfied structurally by FR-8's default-value migration.

### NFR-4 — Test coverage
- All new/changed behavior must have Playwright end-to-end coverage for both the happy path and edge/invalid-input cases. The required cases are: add with category, add without category, add with whitespace-only category (defaults to `Uncategorized`), filter by category, filter with case-variant categories (one dropdown option), filter with no matches, validation rejection for an over-50-character category (counted after trimming), and delete under an active filter.

## 5. Out of Scope (unchanged from source story)

- Multi-category tagging per item — one category per item only.
- User-managed category CRUD (no admin UI for defining/renaming/deleting category names) — categories remain free-text.
- Sorting or bulk-editing items.
- A fixed enum/dropdown of pre-defined categories (may be revisited in a future story per Q2).

## 6. Definition of Done

Stage 1 (this document):
- [x] `docs/plans/requirements.md` (this document) captures the finalized, clarified scope (revision 2).

Pipeline stages (story-level, to be completed by each stage):
- [ ] Stage 2 — `docs/plans/architecture.md` produced.
- [ ] Stage 3 — `docs/plans/design-review.md` produced and reviewed.
- [ ] Stage 4 — `docs/plans/impl-plan.md` produced and confirmed.
- [ ] Stage 5 — Code implemented for FR-1 through FR-8 and NFR-1 through NFR-3.
- [ ] Stage 6 — `docs/plans/code-review.md` produced; must-fix items resolved.
- [ ] Stage 7 — Unit and Playwright e2e coverage for NFR-4 passing; `docs/plans/verification-report.md` produced; NFR-1 load-test evidence recorded.
- [ ] Stage 8 — PR created with all required sections: Summary, Changes Made, Test Evidence, Known Limitations, Reviewer Checklist.
