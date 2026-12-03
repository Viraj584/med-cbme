# Compact Work-Order Spec Template

Keep specs under ~25 lines so the high-end model spends minimal output tokens and the low-end worker has zero ambiguity.

```markdown
## Task
<One sentence: exact goal>

## Target Files
- `path/to/file1.ts` (create | modify)
- `path/to/file2.test.ts` (create | modify)

## Interface / Requirements
- Export `functionName(arg: Type): ReturnType`
- Must handle: <edge cases, error types, naming conventions>
- Reuse existing helper: `src/utils/foo.ts#bar`
- Do NOT modify: <files/contracts to leave untouched>

## Verify
`<exact test, typecheck, or lint command>`
```

## Tips for Token Efficiency
- Point to **1 existing reference file** in the repo instead of pasting style rules (`"Follow the pattern in src/routes/users.ts"`).
- Write the spec to a scratch file (or pass inline in `invoke_subagent` `Prompt`) and pass `--file <spec>` if using `run-opencode.sh`.
- Ask the worker to return **only**: changed file paths, verify command output (pass/fail + summary), and any blocker.
