# Design Review: ITEMS-101 — Categorize and Filter Items

**Status:** Reviewed and agreed with human on 2026-12-23 (re-run; overwrites the 2026-09-12 first-run file, which remains in git history)
**Reviewed artifact:** `docs/plans/architecture.md` (revision 2, as of commit `d658def`; amended per this review, changes not yet committed)

## 1. Review Summary

The rev 2 architecture is a sound, minimal delta on the existing stack, and its endpoint, SQL, and security choices hold up against the built code. It needed revision before implementation: two must-fix gaps (a stale `'All'` sentinel check that would break FR-5, and an unspecified listen-gating mechanism) and several should-note items. The human agreed to all must-fix items and to the should-note items, and reopened Q2 so the dropdown label is the newest item's spelling, which matches FR-2's "as displayed" wording. Verdict: **ready with the revisions applied**, pending the Stage 4 impl-plan update.

## 2. Findings by Dimension

| Dimension | Finding | Severity | Agreed decision |
|---|---|---|---|
| Correctness vs requirements | Every FR and NFR maps to the architecture. Two gaps: FR-2 "first-seen as displayed" is ambiguous against Q2, and FR-2 is not met literally for non-ASCII input. | Should note | Q4: Q2 reopened. Label is the newest (highest id) item's spelling. FR-2 wording clarified to "newest" in `requirements.md`. Q5: ASCII-only limitation note added to FR-2 in `requirements.md`. |
| Correctness: empty-state sentinel | With the sentinel moved to `""`, the as-built checks `filter !== 'All'` (App.js lines 27, 99) would show "No items in this category" on an empty unfiltered list. Architecture §3 and §4 Flow B did not say to change them. | **Must address** | Q2: AGREE. Added to §3 (App.js) and §4 Flow B step 4. |
| Error handling / startup | The migration's completion point is not specified. `app.listen()` is module-scope (line 135 as built), and the `hasCategory` branch has no completion signal. Q7 cannot be implemented as written. | **Must address** | Q3: AGREE. Single `runMigrations(done)` with one completion point; `done` is the only caller of `app.listen()`; fail-fast kept. §5 updated. |
| Error handling (client) | Rev 2 adds an independent categories fetch. No stale-response guard, so rapid filter changes can show rows for a previous filter. No fallback when the categories fetch fails. | Should note | Q8: YES. Sequence-number guard in Flow B step 6; fallback in Flow C step 6. |
| Security | All new SQL uses `?` placeholders. The new endpoint takes no input. React escapes labels and option values. Pre-existing `DELETE /api/items/:id` is parameterized and out of scope. | No issue | No action. |
| Data integrity / migration | Idempotent (`PRAGMA` guard, `IF NOT EXISTS`). A partial failure resumes correctly on restart. Two instances starting together: the second `ALTER` fails with "duplicate column" and exits 1, a visible crash rather than silent corruption. | No issue | No action beyond §5 single completion point. |
| Performance & scalability | Items endpoints measured in T12 (142-146 ms unfiltered, 26-28 ms filtered at 10k). `GET /api/categories` was never measured; T12 covers only `GET /api/items`. | Should note | Q7: YES. Stage 4 adds the measurement task (§7). |
| Consistency with conventions | `GET /api/categories` returns a bare array, matching `GET /api/items`. Error bodies use the existing `{ error }` shape. | No issue | No action. |
| Dropdown ordering | The union entry for the active filter had no stated position. The server orders by `LOWER()`; the as-built client uses `.sort()`. | Should note | Q9: sorted with the other options, by the same key (`asciiKey` compared with `<`). §4 Flow C step 3. |
| Fold consistency (Q3) | Server folds with SQLite `LOWER()`; client folds with ASCII-only `asciiKey`. Agreement depends on the build having no ICU. | Should note | Q6: YES. Checked on the installed `sqlite3` 5.1.7 (SQLite 3.44.2): `LOWER('Ä')` returns `Ä` unchanged, so folding is ASCII-only and the two sides agree. Recorded in §8.1. Repeat before the PR Known Limitation (Stage 8). |
| Testability | NFR-4 cases (a)-(f) are reachable through UI or API. Listen gating, fail-fast, and the accepted blank-query mapping have no planned test. | Should note | Q10: YES. Cases (g)-(i) added to §7. |
| Maintainability | No new dependencies or abstractions. The option-value and label split is slightly more complex, but Q2 and Q3 require it. | No issue | No action. |
| Documentation / state | Workflow-state logged the Stage 2 rev 2 commit as `74792cb`. The architecture commit is `d658def`. | Should note | Q11: `d658def`. Corrected in the re-run log. |

## 3. Carried-Forward Risks Re-Assessed (`architecture.md` §8)

1. **FR-2 non-ASCII folding:** **still open, accepted as a known limitation.** The LOWER() check is now recorded (ASCII-only confirmed). The FR-2 note is in `requirements.md`. The PR Known Limitations entry is still required.
2. **Blank category query maps to `Uncategorized`:** **settled** (accepted decision, not reopened). Test coverage added as §7 case (i).
3. **Option value vs. label split (lowercase keys):** **settled** (accepted decision, not reopened).
4. **Code points vs. graphemes:** **accepted limitation.** Goes in the PR Known Limitations.
5. **Unverified `GET /api/categories` performance:** **still open.** Stage 4 must add the measurement task.
6. **Dropdown staleness across sessions:** **accepted** for the single-user scope.
7. **Single-instance migration:** **still open, reframed.** Fail-fast makes a concurrent boot a visible crash, not silent corruption.
8. **Whitespace-only conflict:** **resolved.** FR-7 is binding (whitespace-only defaults to `Uncategorized`), per the first-run review and Stage 1.
9. **Label churn (new):** **accepted.** The label follows the newest item, so adding a differently cased item relabels the option. The selection is unaffected because option values are keys. Listed in §8 item 9.

## 4. Changes Required to `architecture.md`

Applied in this review (each tagged "Revised per Design Review" in the document):

- **Header:** Stage 3 review recorded; Q2 reopened.
- **§3 App.js row:** items (6)-(9): empty-state and union checks test `""`; sequence-number guard; categories-fetch fallback; sorting rule.
- **§3 server row (4):** listen mechanism points to §5.
- **§4 Flow B:** step 4 empty-state check uses `""`; new step 6 is the stale-response guard.
- **§4 Flow C:** step 2 label is the newest (highest id) item, with `MAX(id)` in the SQL; the label can change as items are added; step 3 adds the sorting rule; step 4 notes label churn; new step 6 is the fetch-failure fallback.
- **§5:** single completion point `runMigrations(done)`; `done` is the only caller of `app.listen()`; fail-fast kept.
- **§6 Category label row:** Q2 reopened to newest; trade-off recorded.
- **§7 NFR-1:** `GET /api/categories` measurement task required from Stage 4.
- **§7 NFR-4:** cases (g) listen gating, (h) fail-fast, (i) blank query mapping added.
- **§8.1:** LOWER() check result recorded; repeat before the PR.
- **§8.5:** status is open; Stage 4 must add the measurement.
- **§8 item 9:** label churn added.
- **§9:** Stage 3 review linkage and open items.

Applied in `requirements.md`:

- **FR-2:** label is the newest item's spelling; label can change as items are added; ASCII-only known-limitation note added.
- **Q6 row:** clarification appended (newest item's spelling, as displayed).

Open items carried forward (not architecture edits):

- Stage 4 `impl-plan.md` update, which is stale for rev 2. Must include: the `GET /api/categories` measurement task, listen-gating and fail-fast tests, the stale-response guard, and the fetch-failure fallback.
- Stage 8 PR Known Limitations: ASCII-only folding, code points, label churn, and the grapheme limitation. Repeat the LOWER() check before writing the entry.
