# Rule: code quality (implementation conventions and review checklist)

Source of truth for conventions: `my-app/server/index.js` and `my-app/client/src/App.js`.
Match the existing style. Do not "improve" unrelated code while implementing a task.

## Conventions
- **SQLite:** callback-style `db.run(...)` / `db.all(...)`. Do not introduce promises or async/await for new code.
- **Validation:** inline, at the top of the route handler, right after reading `req.body` / `req.query`,
  with an early `return res.status(400).json({ error: '...' })`.
- **Responses:** items are plain objects (`id`, `name`, `category`). Errors are always `{ error: <string> }`.
- **Dependencies:** no new npm packages without going back through the architecture stage.
- **Client state:** plain `useState` / `useEffect`. No state library. `App.js` stays a single component.

## Traceability
Every code change maps to a task ID in `docs/plans/impl-plan.md` and a requirement ID in
`docs/plans/requirements.md`. If an edit cannot be traced to both, stop and ask the human.

## Review checklist (applied at the code review stage)
| Area | Question |
|---|---|
| Correctness | Does each component behave as `requirements.md` specifies? |
| Security | Are secrets excluded from output? Is user input validated? |
| Error handling | Are API failures, missing files, and empty states handled gracefully? |
| Test coverage | Do tests cover the happy path AND Not Found / missing-field edge cases? |
| Code clarity | Are names self-explanatory? |
| DRY | Is duplicated logic shared? |
| Dependency safety | Are any known-vulnerable package versions flagged? |
