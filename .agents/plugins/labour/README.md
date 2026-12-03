# Labour (Low-Model Delegation Plugin)

![Labour Logo](assets/logo.png)

> **"Architect high, execute low"** — Save high-tier model tokens by delegating boilerplate implementation, test/lint repair loops, git commits, documentation, and release automation to Gemini Low (`flash_lite`/`flash`) or the OpenCode CLI.

---

## 1. Overview & Pitch

High-tier AI models excel at architecture, complex reasoning, and system design, but burning massive token budgets on repetitive multi-file scaffolding, changelogs, commit messages, and mechanical test/lint repair loops is inefficient. 

**Labour** is an Antigravity plugin that formalizes a two-tier delegation pattern:
1. **High-Tier Architect**: Formulates precise constraints, interfaces, and compact work orders.
2. **Low-Tier Worker**: Executes mechanical tasks using Antigravity subagents (`flash_lite` / `flash`) or the OpenCode CLI, returning verified changes and summaries.

---

## 2. Architecture / How It Works

```mermaid
flowchart TD
    A["High-Tier Architect\n(Complex reasoning & design)"] -->|Compact Work Order / Spec| B["Low-Tier Worker\n(flash_lite / flash / OpenCode)"]
    B -->|Execute mechanical edits| C["Verification\n(Tests, linter, git diff)"]
    C -->|Pass| D["Report summary to User / Parent"]
    C -->|Fail / Max retries| E["Escalate to Architect"]
```

- **Spec-Driven**: Keeps work orders tight (< 25 lines) so the low-tier model has zero ambiguity and minimal context overhead.
- **Bounded Safety**: Scripts filter out noisy lockfiles, binaries, and secrets before execution.
- **Graceful Fallback**: Automatically falls back between Antigravity subagents and OpenCode if binaries or network access are constrained.

---

## 3. Included Skills

| Skill | Description | Default Runner |
| :--- | :--- | :--- |
| **`labour-implement`** | Scaffolding, boilerplate, DTOs, and CRUD handlers from compact specs. | `flash_lite` (or `flash` for multi-file) |
| **`labour-commit`** | Git status hygiene, diff inspection, Conventional Commit drafting, and PR summaries. | `flash_lite` |
| **`labour-docs`** | README updates, API reference tables, docstrings, and CHANGELOG maintenance. | `flash_lite` |
| **`labour-release`** | Preflight checks, semver bumps across manifests, changelog promotion, and tagging. | `flash_lite` / `flash` |
| **`labour-test-fix`** | Bounded retry loop (max 3 iterations) for fixing mechanical test, type, and lint failures. | `flash` |

### Quick Usage Examples

- **Implementation**:
  > *"Delegate boilerplate implementation of the user repository from our spec using `labour-implement`."*
- **Committing**:
  > *"Stage changes and create a Conventional Commit message using `labour-commit`."*
- **Releasing**:
  > *"Prepare a patch version bump, changelog update, and git tag using `labour-release`."*

---

## 4. Installation

Clone the repository and symlink or place it into your Antigravity plugins directory:

```bash
# 1. Clone repo
git clone https://github.com/rushabhp-droid/labour.git ~/.gemini/config/plugins/labour

# Or link into a project workspace
mkdir -p .agents/plugins
ln -s /path/to/labour .agents/plugins/labour
```

---

## 5. Configuration

### `.labour.json` Schema
Create a `.labour.json` file in your repository root to configure execution behavior:

```json
{
  "runner": "auto",
  "gemini": {
    "defaultModel": "flash_lite",
    "repairModel": "flash"
  },
  "opencode": {
    "model": "google/gemini-2.5-flash-lite",
    "agent": ""
  }
}
```

### Environment Variables
- `LABOUR_RUNNER`: Overrides runner selection (`auto`, `gemini-low`, or `opencode`).
- `LABOUR_OPENCODE_MODEL`: Sets the default model for `run-opencode.sh`.
- `LABOUR_OPENCODE_AGENT`: Sets the OpenCode agent name.

### Fallback Behavior
1. **Default (`"auto"`)**: Prefers Antigravity subagents (`flash_lite` / `flash`) for zero-setup execution.
2. **OpenCode Integration**: Uses `scripts/run-opencode.sh` when requested or configured.
3. **Automatic Recovery**: If `run-opencode.sh` exits with code `2` (binary missing) or `3` (provider/auth/network error), Labour automatically falls back to `invoke_subagent` with `flash_lite` / `flash`.

---

## 6. Helper Scripts Reference

### 1. `scripts/run-opencode.sh`
Wrapper for invoking `opencode run` cleanly in automated workflows.
- **Exit codes**: `0` (success), `2` (binary not found / invalid args), `3` (invocation failed / auth / network).
- **Options**:
  - `-m, --model <provider/model>`: Model override.
  - `-a, --agent <name>`: OpenCode agent name.
  - `-d, --dir <path>`: Working directory (default: current directory).
  - `-f, --file <path>`: Attach a file to the prompt (repeatable).
  - `-p, --prompt-file <path>`: Read prompt text from a file.
  - `--json`: Use JSON output format.
  - `-h, --help`: Show help.

### 2. `scripts/git-context.sh`
Collects a token-bounded git context excluding lockfiles, build outputs, and binary diffs.
- **Options**:
  - `--staged`: Only inspect staged changes.
  - `--unstaged`: Only inspect unstaged changes.
  - `--since-tag`: Show commits and diff stat since the latest tag.
  - `-n, --max-lines <N>`: Max diff lines to output (default: `300`).
  - `-C, --repo <path>`: Repository path.
  - `-h, --help`: Show help.

### 3. `scripts/release-preflight.sh`
Inspects repository state prior to drafting a release.
- **Usage**: `scripts/release-preflight.sh [repo_dir]`
- **Outputs**: Current branch, dirty file count, latest tag, `gh` CLI availability, CHANGELOG status, detected version files (`package.json`, `pyproject.toml`, `Cargo.toml`, `plugin.json`, `VERSION`, `version.txt`), and recent/since-tag commits.

---

## 7. Repository Layout

```text
labour/
├── plugin.json               # Antigravity plugin manifest
├── README.md                 # Plugin documentation
├── assets/
│   └── logo.png              # Plugin logo
├── rules/
│   └── AGENTS.md             # Labour Delegation Policy rule
├── references/
│   ├── runner-selection.md   # Runner matrix & fallback rules
│   └── spec-template.md      # Compact work-order template
├── scripts/
│   ├── run-opencode.sh       # OpenCode CLI wrapper
│   ├── git-context.sh        # Bounded git context collector
│   └── release-preflight.sh  # Release state inspection script
└── skills/
    ├── labour-implement/     # Implementation skill
    ├── labour-commit/        # Commit & PR skill
    ├── labour-docs/          # Documentation skill
    ├── labour-release/       # Release automation skill
    └── labour-test-fix/      # Test & lint repair skill
```
