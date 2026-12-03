#!/usr/bin/env bash
set -euo pipefail

# Inspects repository state prior to drafting a release.

REPO_DIR="${1:-$PWD}"
cd "${REPO_DIR}"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "ERROR: ${REPO_DIR} is not a git repository." >&2
  exit 1
fi

BRANCH="$(git symbolic-ref --short HEAD 2>/dev/null || git rev-parse --short HEAD 2>/dev/null || echo 'unborn')"
DIRTY_COUNT="$(git status --porcelain | wc -l | tr -d ' ')"
LAST_TAG="$(git describe --tags --abbrev=0 2>/dev/null || true)"

echo "branch=${BRANCH}"
echo "dirty_files=${DIRTY_COUNT}"
echo "latest_tag=${LAST_TAG:-none}"
echo "gh_cli=$(command -v gh >/dev/null 2>&1 && echo 'available' || echo 'missing')"
echo "changelog=$([[ -f CHANGELOG.md ]] && echo 'CHANGELOG.md' || echo 'missing')"

echo "--- detected_version_files ---"
for f in package.json pyproject.toml Cargo.toml plugin.json VERSION version.txt; do
  if [[ -f "$f" ]]; then
    case "$f" in
      package.json|plugin.json)
        if command -v jq >/dev/null 2>&1; then
          ver="$(jq -r '.version // "unset"' "$f" 2>/dev/null || echo 'unparsed')"
        else
          ver="$(grep -m1 '"version"' "$f" || echo 'unset')"
        fi
        echo "${f}: ${ver}"
        ;;
      pyproject.toml|Cargo.toml)
        ver="$(grep -m1 -E '^version\s*=' "$f" || echo 'unset')"
        echo "${f}: ${ver}"
        ;;
      VERSION|version.txt)
        echo "${f}: $(head -n 1 "$f")"
        ;;
    esac
  fi
done

echo "--- commits_since_tag ---"
if ! git rev-parse --verify HEAD >/dev/null 2>&1; then
  echo "(no commits yet)"
elif [[ -n "${LAST_TAG}" ]]; then
  git log "${LAST_TAG}..HEAD" --oneline --no-decorate
else
  git log -n 25 --oneline --no-decorate
fi
