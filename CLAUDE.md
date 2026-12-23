# ClaudeCapstone: Agentic SDLC Pipeline

This repo is driven through an 8-stage agentic SDLC pipeline. Every stage
produces a durable artifact. A stage is not done until its artifact exists
and is committed.

Project under management: `my-app/` (React client, Express server, SQLite).
Story source: `docs/plans/ITEMS-101-user-story.docx`.

## Stages, agents, artifacts

| # | Stage | Agent (`.claude/agents/`) | Artifact |
|---|---|---|---|
| 1 | Requirements | `sage-business-analyst` | `docs/plans/requirements.md` |
| 2 | Architecture | `nexus-solution-architect` | `docs/plans/architecture.md` |
| 3 | Design Review | `aria-solution-engineer` | `docs/plans/design-review.md` |
| 4 | Implementation Planning | `branch-git-planner` | `docs/plans/impl-plan.md` |
| 5 | Implementation | `forge-developer` | source diffs in `my-app/` |
| 6 | Code Review | `lens-code-reviewer` | `docs/plans/code-review.md` |
| 7 | Verification | `shield-automation-tester` | `docs/plans/verification-report.md` |
| 8 | PR | `deploy-build-engineer` | PR description (see below) |

`chronicle-auditor` tracks which stage is current and keeps the state log.
Run the pipeline with `/run-sdlc-workflow`.

## State

- `context/workflow-context.json`: machine-readable current stage, story, and artifact paths.
- `.claude/rules/workflow-state.md`: human-readable stage log, approvals, and open items.
  Read both before deciding what to do next. Update both after a stage completes.

## Ground rules

- **Human-in-the-loop.** Stages 1, 2, 3, 4, 6, and 7 write scope-defining artifacts.
  Before writing one, ask the human any clarifying questions. Wait for real answers,
  then log the confirmation in the Approvals table in `workflow-state.md`.
- **Auto-generate after unblocked.** Once questions are answered for a stage, write the
  artifact and commit it. Do not ask again.
- **One stage at a time.** Do not write a later stage's artifact early.
- **Every artifact is committed** with a message naming the stage. See `.claude/rules/git.md`.
- **No secrets** in files, logs, or output. See `.claude/rules/secrets.md`.
- **Conventions and review checklist** are in `.claude/rules/code-quality.md`.

## PR description (Stage 8)

Must contain: Summary, Changes Made, Test Evidence, Known Limitations, Reviewer Checklist.
Include a Changelog entry under its own heading in the PR description.

## Hooks

- `.claude/settings.json` registers a `PreToolUse` hook for `Write|Edit`.
- `.claude/hooks/check-secrets.sh` blocks writes whose content matches common credential patterns.
- Stage approval is enforced by the agent procedure and by human review, not by a hook.
