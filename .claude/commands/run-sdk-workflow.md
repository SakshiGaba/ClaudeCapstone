---
description: Run the ClaudeCapstone Agentic SDLC workflow from the current pipeline state
argument-hint: (optional stage or story source)
---

Run the ClaudeCapstone Agentic SDLC workflow.

## Procedure

1. Read `.claude/pipeline-state.md` before taking action.
2. Determine the next incomplete or explicitly requested pipeline stage.
3. Read the stage-specific instruction for that stage under `.claude/agents/`:
   - Requirements: `requirements.md`
   - Architecture: `architecture.md`
   - Design Review: `design-review.md`
   - Implementation Planning: `plan.md`
   - Implementation: `implement.md`
   - Code Review: `code-review.md`
   - Verification: `verify.md`
   - PR: `open-pr.md`
4. Follow the selected stage's procedure exactly. Do not skip ahead to another stage.
5. Pause for required human clarification or approval before changing scope-defining artifacts.
6. Update `.claude/pipeline-state.md` after a stage completes and commit the stage artifact.

If `$ARGUMENTS` names a stage, run that stage. Otherwise, continue from the current stage recorded in `.claude/pipeline-state.md`.
