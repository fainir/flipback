#!/bin/bash
# Stop hook: when the tests fail, Claude gets the failure back and keeps working.
# Needs jq, and a project that is a git repository.
input=$(cat)

# true = a Stop hook already continued this turn. Let it end, or the hook can loop.
[ "$(jq -r '.stop_hook_active' <<<"$input")" = "true" ] && exit 0

# No changed files: Claude only answered a question, so there is nothing to test.
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -z "$(git status --porcelain)" ] && exit 0

if ! output=$(npm test 2>&1); then
  jq -n --arg log "$(tail -n 20 <<<"$output")" \
    '{decision: "block", reason: ("The tests fail. Fix the cause, then run them again.\n" + $log)}'
fi
exit 0
