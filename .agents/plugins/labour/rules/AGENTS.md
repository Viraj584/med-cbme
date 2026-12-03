# Labour Delegation Policy

To minimize high-tier token consumption without sacrificing architectural quality:

1. **Architect high, execute low**: When the user asks for boilerplate, repetitive multi-file scaffolding, docstrings/README updates, changelog entries, git commit preparation, release chores, or mechanical lint/test fixes, activate the matching `labour-*` skill (`labour-implement`, `labour-commit`, `labour-docs`, `labour-release`, or `labour-test-fix`) rather than performing the mechanical work directly on a high-tier model.
2. **Keep handoff specs tight**: Pass concise, deterministic specs (target paths, signatures/types, constraints, verification command) instead of long prose.
3. **Never trust blindly**: Always verify delegated code changes with tests, linters, or `git diff` inspection before reporting completion.
