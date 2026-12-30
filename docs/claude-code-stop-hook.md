# Claude Code Stop hook: a working example, and how to fix its errors

A Stop hook runs each time Claude finishes a turn. It can let the turn end, or send Claude back to work with a reason. This page has two examples to copy, the output Claude Code accepts, and what to do about `Stop hook error: JSON validation failed` and hooks that never let go.

## Example 1: send Claude back when the tests fail

Save this as `.claude/hooks/tests-pass.sh` in your project and make it executable with `chmod +x .claude/hooks/tests-pass.sh`:

```bash
#!/bin/bash
# Stop hook: when the tests fail, Claude gets the failure back and keeps working.
# Needs jq, and a project that is a git repository.
input=$(cat)

# true = a Stop hook already continued this turn. Let it end, or the hook can loop.
[ "$(jq -r '.stop_hook_active' <<<"$input")" = "true" ] && exit 0

# No uncommitted changes: most likely a question was answered. Remove this line if Claude commits for you.
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -z "$(git status --porcelain)" ] && exit 0

if ! output=$(npm test 2>&1); then
  jq -n --arg log "$(tail -n 20 <<<"$output")" \
    '{decision: "block", reason: ("The tests fail. Fix the cause, then run them again.\n" + $log)}'
fi
exit 0
```

Add it to `.claude/settings.json`:

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "\"${CLAUDE_PROJECT_DIR}/.claude/hooks/tests-pass.sh\"",
            "timeout": 300
          }
        ]
      }
    ]
  }
}
```

Replace `npm test` with your own command. Try it without Claude first. Change a file, make a test fail, then:

```bash
echo '{"stop_hook_active": false}' | CLAUDE_PROJECT_DIR="$PWD" .claude/hooks/tests-pass.sh
```

It prints one JSON object with `"decision": "block"` while the tests fail, and nothing when they pass.

In a session it sends Claude back once per turn. When the tests still fail after that, the turn may end, so a test that cannot pass never traps you. For more rounds, remove the line with `stop_hook_active` and read [what limits them](#the-hook-never-lets-claude-stop) first.

Both files are in [examples/stop-hook](../examples/stop-hook/tests-pass.sh), and this repository's tests run the script.

## Example 2: let a model judge whether the work is done

Some things no script can check. A prompt hook asks a small Claude model, on every turn:

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "prompt",
            "prompt": "Did Claude finish everything the user asked for? $ARGUMENTS If not, answer {\"ok\": false, \"reason\": \"what is still missing\"}."
          }
        ]
      }
    ]
  }
}
```

For one session and one goal, [`/goal`](https://code.claude.com/docs/en/goal) does the same without any settings. [flipback](../README.md) is a ready-made Stop hook for everyday requests: a free check runs on your computer first, and a model is asked only when something looks unfinished, about one turn in seven in [our measurement](../README.md#measured-on-real-sessions).

## What a Stop hook may answer

| You want | Exit code | Output |
|---|---|---|
| Let Claude stop | `0` | nothing |
| Send Claude back | `0` | `{"decision": "block", "reason": "what is missing"}` on stdout |
| Send Claude back, short form | `2` | the reason as plain text on stderr |
| Add a note, and Claude goes on | `0` | `{"hookSpecificOutput": {"hookEventName": "Stop", "additionalContext": "..."}}` on stdout |
| End the turn, whatever other hooks say | `0` | `{"continue": false, "stopReason": "..."}` on stdout |

There is no `"approve"` or `"allow"` for a Stop hook. To let Claude stop, leave `decision` out. Any other exit code is an error that does not hold Claude back, unless the hook printed valid JSON: then the JSON decides, whatever the exit code.

## Stop hook error: JSON validation failed

Claude Code read your output as JSON, but the fields are not the ones it expects. Check these in order:

1. **A field in the wrong place.** `permissionDecision` belongs to `PreToolUse`. A Stop hook uses `decision` and `reason` at the top level, and `additionalContext` only inside `hookSpecificOutput`, together with `"hookEventName": "Stop"`.
2. **A wrong value.** `decision` is `"block"` or absent.
3. **It is not your hook.** Plugins bring Stop hooks too. `/hooks` lists all of them and where each comes from.
4. **An old version.** In May 2026 the hook behind `/goal` could fail like this when the model wrapped its answer in a code fence ([issue 58558](https://github.com/anthropics/claude-code/issues/58558), closed). Update with `claude update`.

If the message is about **parsing** instead, the output is not valid JSON at all. The usual cause is a quote or a line break from a test log pasted into the string. Build the object with `jq -n --arg`, as in example 1.

## The hook runs, but Claude stops anyway

- **Something else was printed first.** With one extra line before the JSON, such as a greeting from your shell profile, Claude Code reads the whole output as plain text and shows no error. Run the `echo` test above: the first character has to be `{`.
- **Exit code 2 with "No such file" in the message.** When nothing is on stdout and stderr contains `No such file` or `can't open`, Claude Code takes it for a missing script and does not block. A failing test log can contain exactly these words. The JSON form in example 1 does not have this problem.
- **Exit code 1, and no JSON.** It counts as an error in the hook, not as "go back".
- **The turn did not end by itself.** The Stop hook does not run when you press Esc, or when an API error ends the turn (that is the `StopFailure` event).

`claude --debug` writes what each hook did to `~/.claude/debug/`.

## The hook never lets Claude stop

After eight continuations in a row Claude Code overrides the hook and ends the turn. The count starts again each time Claude calls a tool, so a hook that always blocks can keep a turn going far longer than eight rounds.

- **Check `stop_hook_active` first**, as example 1 does. It is `true` when a Stop hook has already continued this turn.
- **Raise or lower the limit** with `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`. `0` removes it.
- **Do not block while something is still running.** The input lists running work in `background_tasks` and planned wake-ups in `session_crons`. If one of them will bring Claude back, let the turn end.

## Codex

Codex has a `Stop` hook as well, with the same `{"decision": "block", "reason": "..."}` and the same `stop_hook_active`. It lives in `.codex/hooks.json` or `~/.codex/hooks.json`, has to be [reviewed and trusted](https://learn.chatgpt.com/docs/hooks) once, and does not accept plain text on stdout.

---

Checked on December 30, 2026 against the official [hooks reference](https://code.claude.com/docs/en/hooks#stop) and Claude Code 2.1.358. See also: [why Claude Code keeps stopping](claude-code-keeps-stopping.md). Something is wrong or missing? [Open an issue](https://github.com/fainir/flipback/issues/new).
