# Agent Instructions

This file provides context and instructions for AI agents working in this repository.

## Interaction Style

- **One-at-a-time**: When grilling or discussing decisions, present one question and recommendation at a time to keep the focus tight.

Issues are tracked on GitHub using the `gh` CLI. See `docs/agents/issue-tracker.md`.

**Project Management Rules:**

- This repository is **sub-issue enabled**.
- Agent actions and Wayfinder sessions MUST heavily utilize GitHub native sub-issue and blocking tags (`--parent`, `--add-sub-issue`, `--add-blocked-by`, `--add-blocking`).
- Sub-issues are the preferred method for task decomposition.
- Always manage the frontier by wiring blocking relationships between tickets.
- When creating or updating GitHub issues, put title and body content directly in the `gh` invocation (`--body` / `--title`). Do not stage issue text in temp files in the repo. **Exception**: if the body exceeds the shell command-length limit (map bodies grow past it), write the full body to a temp file with the `write_file` tool, pass it via `--body-file`, then delete the temp file immediately afterward. Keep the temp file in a gitignored location and never leave it behind.

## Domain docs

Single-context. See `docs/agents/domain.md`.

## Coding Standards & Patterns

To maintain a consistent and scalable codebase, agents **MUST** follow these rules:

- **Component Architecture**: Follow the modular patterns in `docs/agents/rules/agent-rules.md`.
- **Styling**: Adhere to the CSS Modules and 8px grid system in `docs/agents/rules/component-styling.md`.
- **Organization**: Group feature files according to the local-first structure in `docs/agents/rules/folder-organization.md`.
