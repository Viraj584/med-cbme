---
name: labour-release
description: >-
  Automate software release preparation and execution using a low-end model
  (flash_lite/flash or OpenCode CLI): preflight checks, semver version bumps,
  CHANGELOG promotion, release notes, annotated git tags, and optional GitHub
  releases. Use when preparing or cutting a new version or release.
---

# Labour Release (Release Automation)

Run deterministic preflight checks first, then delegate mechanical version
bumping, changelog promotion, and tag/release preparation to a low-end model.

## Workflow

1. **Run release preflight**:
   Execute [release-preflight.sh](../../scripts/release-preflight.sh):
   ```bash
   ~/.gemini/config/plugins/labour/scripts/release-preflight.sh
   ```
   Confirm:
   - Current branch is the expected release branch.
   - Working tree is clean (or decide whether pending edits belong in this release).
   - Target semver (`patch`, `minor`, `major`, or explicit `X.Y.Z`) is clear; if ambiguous, ask the user before bumping.
2. **Run project tests / build** before bumping (or have the worker run them first). Do not cut a release on failing tests.
3. **Delegate release edits** (see [runner-selection.md](../../references/runner-selection.md)):
   - **Default (`flash_lite` / `flash`)**: Call `invoke_subagent` with `TypeName="self"`, `Model="flash_lite"` (or `"flash"` if multiple manifest formats need syncing), `Role="Release Automation Worker"`.
   - **OpenCode CLI**: Use [run-opencode.sh](../../scripts/run-opencode.sh).
   Instruct the worker to:
   - Bump the version in all detected manifests (`package.json`, `pyproject.toml`, `Cargo.toml`, `plugin.json`, `VERSION`, etc.) consistently.
   - Update `CHANGELOG.md`: promote `## [Unreleased]` items to `## [X.Y.Z] - YYYY-MM-DD` (grouped from commits since `latest_tag`), and leave a fresh empty `## [Unreleased]` section.
   - Draft concise release notes from `commits_since_tag`.
4. **Confirmation gate for destructive/external actions**:
   - Show the user the exact version bump diff, release notes, and planned commands (`git commit -m "chore(release): vX.Y.Z"`, `git tag -a vX.Y.Z`, `git push --follow-tags`, `gh release create`).
   - Only push tags or publish a GitHub release after explicit user confirmation.
