---
name: labour-implement
description: >-
  Delegate boilerplate code, scaffolding, DTOs, CRUD handlers, and mechanical
  implementation-from-spec to a low-end model (Gemini flash_lite/flash or
  OpenCode CLI) to save high-tier tokens. Use when the architecture/design is
  known and repetitive or well-specified code needs to be written across one or
  more files.
---

# Labour Implement (Architect High, Write Low)

Keep the high-tier model focused on architecture, interfaces, and review while
offloading mechanical code generation to a low-tier runner.

## Workflow

1. **Draft a compact Work Order** (see [spec-template.md](../../references/spec-template.md)):
   - List exact target file paths, exported symbols/signatures, edge cases,
     one existing reference file for style, and the exact verification command.
   - Keep the spec tight (< 25 lines per unit of work). Do not paste whole files.
2. **Choose the low-end runner** (see [runner-selection.md](../../references/runner-selection.md)):
   - **Single or tightly coupled task (default)**: Call `invoke_subagent` with:
     - `TypeName`: `"self"`
     - `Model`: `"flash_lite"` for pure boilerplate/single-file specs, or `"flash"` for multi-file wiring
     - `Role`: `"Boilerplate Implementer"`
     - `Prompt`: Include the Work Order and instruct the subagent to implement the files, run the Verify command, and report only changed paths + command pass/fail summary.
   - **3+ independent files/modules**: Use `run_workflow` with `parallel(..., lambda item: agent(..., model="flash_lite", workspace="inherit"))` (or `workspace="branch"` if edits overlap).
   - **OpenCode CLI** (when user asks for `opencode` or `.labour.json` sets `"runner": "opencode"`):
     Write the spec to a scratch file and execute:
     ```bash
     ~/.gemini/config/plugins/labour/scripts/run-opencode.sh -f <spec-file> "Implement the attached spec, run the verify command, and summarize changed files."
     ```
     (If `run-opencode.sh` fails due to missing config/network, fall back to `invoke_subagent` with `Model="flash_lite"`.)
3. **Verify on completion**:
   - Inspect `git diff --stat` or run the Verify command if the runner could not execute it.
   - Escalate to the high-tier model only if subtle logic bugs or architectural mismatches remain.
