#!/usr/bin/env bash
# PreToolUse hook (Bash): before Claude runs `gh pr create`, check whether the branch
# changes the UI (src/) without updating the demo (docs/demo/index.html). If so, stop
# the PR and tell Claude to ask the developer whether to regenerate the demo first.
# Once they've answered, Claude reruns the command prefixed with UNFOLD_DEMO_CHECKED=1.
set -euo pipefail

cmd=$(jq -r '.tool_input.command // ""')

# Only `gh pr create`, and only until the developer has been asked.
grep -Eq '(^|[;&|[:space:]])gh[[:space:]]+pr[[:space:]]+create' <<<"$cmd" || exit 0
grep -q 'UNFOLD_DEMO_CHECKED=1' <<<"$cmd" && exit 0

cd "${CLAUDE_PROJECT_DIR:-.}"
base=$(git merge-base HEAD origin/main 2>/dev/null) || exit 0
changed=$(git diff --name-only "$base" HEAD)

grep -q '^src/' <<<"$changed" || exit 0
grep -qx 'docs/demo/index.html' <<<"$changed" && exit 0

jq -n '{
  hookSpecificOutput: {
    hookEventName: "PreToolUse",
    permissionDecision: "deny",
    permissionDecisionReason: "This branch changes the UI (src/) but not the demo (docs/demo/index.html). Before opening the PR, ask the developer whether to regenerate the demo from scratch (see \"Interactive demo\" in CLAUDE.md). If yes, regenerate it, commit it on this branch, then open the PR. If no, rerun the same command prefixed with UNFOLD_DEMO_CHECKED=1."
  }
}'
