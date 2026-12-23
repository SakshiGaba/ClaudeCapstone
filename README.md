# ClaudeCapstone

An agentic SDLC pipeline that takes one user story (ITEMS-101) from requirements
to a merged pull request, with a human reviewing and approving each stage.

## Layout

```
.claude/        agents, command, hooks, rules, settings
context/        workflow-context.json (machine-readable pipeline state)
docs/           stage artifacts (plans/), HTML reports
my-app/         the application under development (React + Express + SQLite)
CLAUDE.md       pipeline rules for Claude Code
```

## Pipeline

Requirements → Architecture → Design Review → Implementation Planning →
Implementation → Code Review → Verification → PR.

Each stage's artifact lives in `docs/plans/`. Run the pipeline with `/run-sdlc-workflow`.

## Running the app

```bash
cd my-app
npm install --prefix server
npm install --prefix client
npm start --prefix server      # API on PORT (default 5000)
npm start --prefix client      # React dev server
```

Tests: `cd my-app && npx playwright test`.

Configuration: copy `.env.example` to `.env` and adjust. `.env` is gitignored.

## Story intake

Put the source story in `docs/plans/` named by story ID, e.g. `docs/plans/ITEMS-101-user-story.docx`.
Accepted formats: `.docx`, `.md`, `.txt`.
