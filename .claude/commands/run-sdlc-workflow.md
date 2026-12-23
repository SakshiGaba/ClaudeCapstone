---
description: Run the ClaudeCapstone Agentic SDLC workflow from the current workflow state
argument-hint: (optional stage number or story path)
---

Run the ClaudeCapstone Agentic SDLC workflow.

## Procedure

1. Read `context/workflow-context.json` and `.claude/rules/workflow-state.md`.
2. Pick the next incomplete stage, or the stage named in `$ARGUMENTS`.
3. Delegate to that stage's agent in `.claude/agents/` (see the table in `CLAUDE.md`).
   Use `chronicle-auditor` if the next stage is unclear.
4. Follow the agent's procedure. Do not skip ahead.
5. Ask the human any clarifying questions and wait for answers before writing a scope-defining artifact.
6. After the stage completes, update `context/workflow-context.json` and `.claude/rules/workflow-state.md`,
   then commit the artifact.
