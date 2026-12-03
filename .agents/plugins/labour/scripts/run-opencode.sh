#!/usr/bin/env bash
set -euo pipefail

# Wrapper for invoking `opencode run` cleanly in automated labour workflows.
# Exit codes:
#   0 - success
#   2 - opencode binary not found or invalid arguments
#   3 - opencode invocation failed (e.g., missing auth, network/sandbox block, model error)

MODEL="${LABOUR_OPENCODE_MODEL:-}"
AGENT="${LABOUR_OPENCODE_AGENT:-}"
WORK_DIR="${PWD}"
FORMAT="default"
ATTACH_FILES=()
PROMPT=""
PROMPT_FILE=""

usage() {
  cat <<'EOF'
Usage: run-opencode.sh [options] [--] [prompt]

Options:
  -m, --model <provider/model>  Model override (default: LABOUR_OPENCODE_MODEL or .labour.json)
  -a, --agent <name>            OpenCode agent name (default: LABOUR_OPENCODE_AGENT or .labour.json)
  -d, --dir <path>              Working directory (default: current directory)
  -f, --file <path>             Attach a file to the prompt (repeatable)
  -p, --prompt-file <path>      Read prompt text from a file
      --json                    Use JSON output format
  -h, --help                    Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -m|--model) MODEL="${2:?missing value for $1}"; shift 2 ;;
    -a|--agent) AGENT="${2:?missing value for $1}"; shift 2 ;;
    -d|--dir) WORK_DIR="${2:?missing value for $1}"; shift 2 ;;
    -f|--file) ATTACH_FILES+=("${2:?missing value for $1}"); shift 2 ;;
    -p|--prompt-file) PROMPT_FILE="${2:?missing value for $1}"; shift 2 ;;
    --json) FORMAT="json"; shift ;;
    -h|--help) usage; exit 0 ;;
    --) shift; PROMPT="$*"; break ;;
    -*) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
    *) PROMPT="${PROMPT:+$PROMPT }$1"; shift ;;
  esac
done

if ! command -v opencode >/dev/null 2>&1; then
  echo "ERROR: opencode binary not found on PATH." >&2
  exit 2
fi

# Load project-local .labour.json defaults if present and jq is available.
CONFIG_FILE="${WORK_DIR}/.labour.json"
if [[ -f "${CONFIG_FILE}" ]] && command -v jq >/dev/null 2>&1; then
  if [[ -z "${MODEL}" ]]; then
    MODEL="$(jq -r '.opencode.model // empty' "${CONFIG_FILE}" 2>/dev/null || true)"
  fi
  if [[ -z "${AGENT}" ]]; then
    AGENT="$(jq -r '.opencode.agent // empty' "${CONFIG_FILE}" 2>/dev/null || true)"
  fi
fi

if [[ -n "${PROMPT_FILE}" ]]; then
  if [[ ! -f "${PROMPT_FILE}" ]]; then
    echo "ERROR: prompt file not found: ${PROMPT_FILE}" >&2
    exit 2
  fi
  PROMPT="$(cat "${PROMPT_FILE}")"
elif [[ -z "${PROMPT}" ]] && [[ ! -t 0 ]]; then
  PROMPT="$(cat)"
fi

if [[ -z "${PROMPT}" ]]; then
  echo "ERROR: prompt text is required (via argument, --prompt-file, or stdin)." >&2
  exit 2
fi

ARGS=(run --auto --archived --format "${FORMAT}")
if [[ -n "${MODEL}" ]]; then
  ARGS+=(--model "${MODEL}")
fi
if [[ -n "${AGENT}" ]]; then
  ARGS+=(--agent "${AGENT}")
fi
for file in "${ATTACH_FILES[@]}"; do
  ARGS+=(--file "${file}")
done
ARGS+=("${PROMPT}")

cd "${WORK_DIR}"
if ! opencode "${ARGS[@]}"; then
  echo "ERROR: opencode run failed. Check provider auth, model config, or fallback to Antigravity flash_lite/flash." >&2
  exit 3
fi
