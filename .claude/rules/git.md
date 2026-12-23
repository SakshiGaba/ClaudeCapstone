# Rule: git

- Work on a feature branch (`feature/<story-id>-<slug>`), never directly on `main`.
- One commit per completed task or artifact. Name the stage or task ID in the subject,
  e.g. `docs(stage-1): requirements for ITEMS-101` or `feat(T2): ...`.
- Every stage artifact in `docs/plans/` is committed before the next stage starts.
- Commit messages end with:
  `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`
- Pull request descriptions end with:
  `🤖 Generated with [Claude Code](https://claude.com/claude-code)`
- Do not force-push `main`. Do not commit `.env`, `settings.local.json`, or database files.
