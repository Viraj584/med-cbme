---
name: labour-commit
description: >-
  Offload git diff inspection, file staging hygiene, Conventional Commit message
  drafting, and commit or PR summary generation to a low-end model (flash_lite
  or OpenCode CLI). Use when the user asks to commit changes, stage work, write
  a commit message, or draft a PR description.
---

# Labour Commit (Git & PR Summary Automation)

Delegate mechanical git diff reading, staging checks, and commit/PR drafting
to a low-tier model using a token-bounded diff.

## Workflow

1. **Collect bounded git context** (never dump raw lockfile diffs into context):
   Run [git-context.sh](../../scripts/git-context.sh):
   ```bash
   ~/.gemini/config/plugins/labour/scripts/git-context.sh --max-lines 250
   ```
   (Use `--staged` if the user already staged specific files.)
2. **Delegate commit/PR drafting** (see [runner-selection.md](../../references/runner-selection.md)):
   - **Default (`flash_lite`)**: Call `invoke_subagent` with `TypeName="self"`, `Model="flash_lite"`, `Role="Git Commit Worker"`.
   - **OpenCode CLI**: Pass the git context output via a scratch file to [run-opencode.sh](../../scripts/run-opencode.sh).
   Instruct the worker to:
   - Check `git status --short` for secrets or unintended artifacts (`.env`, `*.pem`, `*.key`, credentials, large binaries) and **refuse to stage them**.
   - Stage intended files cleanly (`git add ...`).
   - Draft a Conventional Commit message (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`) with an accurate summary line (<= 72 chars) and concise bullet body grounded strictly in the diff.
   - For PR descriptions, produce `## Summary`, `## Changes`, and `## Verification` sections.
3. **Safety gate & verification**:
   - Unless the user explicitly asked to auto-commit/push directly, present the proposed staged file list + commit message first or confirm before `git commit` / `git push`.
   - Never run `git push --force` or commit untracked secrets.
   - After committing, verify with `git log -1 --stat` and `git status --short`.
