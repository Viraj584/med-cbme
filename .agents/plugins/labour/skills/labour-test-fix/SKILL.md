---
name: labour-test-fix
description: >-
  Offload repetitive test, typecheck, and lint repair loops to a low-end model
  (Gemini flash or OpenCode CLI) with a bounded retry budget. Use when tests,
  type checks, or linters fail due to mechanical issues (imports, types, lint
  rules, minor fixture updates) rather than high-level architecture errors.
---

# Labour Test-Fix (Bounded Repair Loop)

Prevent expensive high-tier models from burning context on iterative lint,
typecheck, and unit-test fix cycles.

## Workflow

1. **Define the repair scope**:
   - Exact failing command (e.g., `npm test`, `pytest tests/unit`, `cargo clippy`, `tsc --noEmit`).
   - Allowed files/directories the worker may touch.
   - Retry budget: **max 3 fix-and-retest iterations**.
2. **Delegate to low-end repair worker** (see [runner-selection.md](../../references/runner-selection.md)):
   - **Default (`flash`)**: Call `invoke_subagent` with `TypeName="self"`, `Model="flash"`, `Role="Test & Lint Repair Worker"`.
   - **OpenCode CLI**: Invoke [run-opencode.sh](../../scripts/run-opencode.sh) when requested or configured.
   Instruct the worker to:
   - Run the failing command once to capture exact errors.
   - Fix mechanical errors (missing imports, type annotations, lint formatting, broken mocks/tests caused by an intentional spec change) without relaxing or deleting assertions unless explicitly authorized.
   - Re-run the command after each edit, stopping immediately once green or after 3 attempts.
   - Return: final command exit status, changed files, and any unresolved error output.
3. **Escalate cleanly**:
   - If still failing after 3 iterations or if the failure indicates a flawed design/requirement, stop the loop and resolve the root cause with the high-tier model.
   - Always verify the final command passes with zero skipped/relaxed assertions before reporting success.
