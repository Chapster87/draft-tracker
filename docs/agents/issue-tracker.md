# Issue tracker

This project uses GitHub Issues for issue tracking.

## Workflow

- Use `gh issue create` to create new issues.
- Use `gh issue list` to see the current state.
- Agent skills should reference issues by their number.
- Sub-issues are supported: use the `--parent #` flag to configure sub-issues.
- Use blocking flags when appropriate for dependencies.
- Bodies that exceed the shell command-length limit (e.g. the wayfinder map) cannot be passed inline with `--body`. Write the full body to a temp file in a gitignored location with the `write_file` tool, pass it via `--body-file`, then delete the temp file immediately afterward. Never leave it behind.
