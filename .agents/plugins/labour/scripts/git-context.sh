#!/usr/bin/env bash
set -euo pipefail

# Collects a token-bounded git context (status, stat, and filtered diff)
# excluding noisy lockfiles, build outputs, and binary diffs.

MODE="all"       # all | staged | unstaged | since-tag
MAX_LINES=300
REPO_DIR="${PWD}"

usage() {
  cat <<'EOF'
Usage: git-context.sh [options]

Options:
      --staged          Only inspect staged changes
      --unstaged        Only inspect unstaged changes
      --since-tag       Show commits and diff stat since the latest tag
  -n, --max-lines <N>   Max diff lines to output (default: 300)
  -C, --repo <path>     Repository path (default: current directory)
  -h, --help            Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --staged) MODE="staged"; shift ;;
    --unstaged) MODE="unstaged"; shift ;;
    --since-tag) MODE="since-tag"; shift ;;
    -n|--max-lines) MAX_LINES="${2:?missing value for $1}"; shift 2 ;;
    -C|--repo) REPO_DIR="${2:?missing value for $1}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

cd "${REPO_DIR}"
if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "ERROR: ${REPO_DIR} is not a git repository." >&2
  exit 1
fi

EXCLUDES=(
  ':!package-lock.json'
  ':!yarn.lock'
  ':!pnpm-lock.yaml'
  ':!Cargo.lock'
  ':!poetry.lock'
  ':!uv.lock'
  ':!*.min.js'
  ':!*.min.css'
  ':!dist/*'
  ':!build/*'
)

BRANCH="$(git symbolic-ref --short HEAD 2>/dev/null || git rev-parse --short HEAD 2>/dev/null || echo 'unborn')"
echo "=== BRANCH: ${BRANCH} ==="
echo "=== STATUS ==="
git status --short

print_bounded_diff() {
  local label="$1"
  shift
  if ! git rev-parse --verify HEAD >/dev/null 2>&1; then
    echo "=== ${label} (no commits yet; see STATUS above) ==="
    return 0
  fi
  echo "=== ${label} STAT ==="
  git diff --stat "$@" -- . "${EXCLUDES[@]}" || true
  echo "=== ${label} DIFF (max ${MAX_LINES} lines) ==="
  local total
  total="$(git diff "$@" -- . "${EXCLUDES[@]}" | wc -l | tr -d ' ')"
  git diff "$@" -- . "${EXCLUDES[@]}" | head -n "${MAX_LINES}" || true
  if (( total > MAX_LINES )); then
    echo "... [truncated: ${total} total lines, showed first ${MAX_LINES}]"
  fi
}

case "${MODE}" in
  staged)
    print_bounded_diff "STAGED" --cached
    ;;
  unstaged)
    print_bounded_diff "UNSTAGED"
    ;;
  since-tag)
    LAST_TAG="$(git describe --tags --abbrev=0 2>/dev/null || true)"
    echo "=== LATEST TAG: ${LAST_TAG:-none} ==="
    if ! git rev-parse --verify HEAD >/dev/null 2>&1; then
      echo "(no commits yet)"
    elif [[ -n "${LAST_TAG}" ]]; then
      echo "=== COMMITS SINCE ${LAST_TAG} ==="
      git log "${LAST_TAG}..HEAD" --oneline --no-decorate
      print_bounded_diff "SINCE ${LAST_TAG}" "${LAST_TAG}..HEAD"
    else
      echo "=== RECENT COMMITS ==="
      git log -n 30 --oneline --no-decorate
    fi
    ;;
  all)
    print_bounded_diff "STAGED" --cached
    print_bounded_diff "UNSTAGED"
    ;;
esac
