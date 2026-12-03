# Runner Selection & Configuration

The Labour skills support **two low-cost execution backends** so you always minimize high-tier token usage:

## 1. Decision Matrix

| Task Complexity / Environment | Recommended Runner | How to Invoke |
| :--- | :--- | :--- |
| Boilerplate from tight spec, docstrings, CHANGELOG, commit msg, version bump | **Antigravity `flash_lite`** (Gemini Low) | `invoke_subagent(TypeName="self", Model="flash_lite", Role="...", Prompt="...")` |
| Multi-file scaffolding, PR summary, test/lint repair loop (needs modest reasoning) | **Antigravity `flash`** | `invoke_subagent(TypeName="self", Model="flash", Role="...", Prompt="...")` |
| Many independent files / modules from specs in parallel | **`run_workflow`** (`flash_lite`) | `agent(..., model="flash_lite")` inside `parallel(...)` |
| User explicitly prefers OpenCode, local/Ollama models, or external provider routing | **OpenCode CLI** | `scripts/run-opencode.sh` (`opencode run --auto --archived`) |

## 2. Auto-Selection & Fallback Rules

1. **Check user preference / `.labour.json`**:
   If the workspace contains `.labour.json`, respect its `"runner"` setting (`"auto"`, `"gemini-low"`, or `"opencode"`):
   ```json
   {
     "runner": "auto",
     "gemini": {
       "defaultModel": "flash_lite",
       "repairModel": "flash"
     },
     "opencode": {
       "model": "google/gemini-2.5-flash-lite"
     }
   }
   ```
   Environment overrides: `LABOUR_RUNNER`, `LABOUR_OPENCODE_MODEL`, `LABOUR_OPENCODE_AGENT`.

2. **Default (`"auto"`)**:
   - Prefer **Antigravity `flash_lite` / `flash`** inside Antigravity sessions: zero setup, shares workspace/tool permissions cleanly, and reports directly via subagent messaging.
   - Use **`scripts/run-opencode.sh`** when the user explicitly requests `opencode`, configures `"runner": "opencode"`, or sets `LABOUR_OPENCODE_MODEL`.
   - If `run-opencode.sh` exits `2` (missing binary) or `3` (provider/auth/network/sandbox error), **do not stall**: report the exact error briefly and fall back to `invoke_subagent(..., Model="flash_lite")` (or `flash`), or ask the user to approve unsandboxed execution if OpenCode network access is required.
