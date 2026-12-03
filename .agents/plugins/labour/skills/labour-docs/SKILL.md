---
name: labour-docs
description: >-
  Delegate documentation work—README updates, API reference tables, module
  docstrings, CONTRIBUTING guides, and CHANGELOG entries—to a low-end model
  (flash_lite/flash or OpenCode CLI) grounded strictly in verified source files
  and git diffs. Use when code is implemented and docs need to be written or
  synced.
---

# Labour Docs (Documentation & Changelog Generator)

Generate accurate, up-to-date documentation on a low-tier model without
spending high-tier tokens on prose formatting.

## Workflow

1. **Gather grounded inputs** (pick only what is needed):
   - Target doc path(s) (e.g., `README.md`, `CHANGELOG.md`, `docs/*.md`, or source files needing docstrings).
   - Source files or recent changes via [git-context.sh](../../scripts/git-context.sh) (`--since-tag` for changelogs, `--max-lines 300` for recent changes).
2. **Delegate to low-end worker** (see [runner-selection.md](../../references/runner-selection.md)):
   - **Default (`flash_lite`)**: Call `invoke_subagent` with `TypeName="self"`, `Model="flash_lite"` (use `"flash"` if synthesizing across 5+ files), `Role="Documentation Writer"`.
   - **OpenCode CLI**: Invoke [run-opencode.sh](../../scripts/run-opencode.sh) with `--file` pointing to the source/diff context.
   Include these strict grounding rules in the worker prompt:
   - Read the actual target source files before documenting any CLI flags, functions, environment variables, or file paths.
   - Never invent endpoints, flags, version numbers, or test results not observed in files.
   - For `CHANGELOG.md`, follow Keep a Changelog (`Added`, `Changed`, `Fixed`, `Removed`) under `## [Unreleased]`.
   - Preserve existing unrelated docstrings and comments.
3. **Verify**:
   - Review `git diff` on the updated docs to confirm all file paths, symbols, and examples match the codebase.
   - Run any project doc/markdown linter or link checker if present.
