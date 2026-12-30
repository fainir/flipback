# Why does Claude Code keep stopping, and how do you keep it going?

**Short answer:** look at the last thing on the screen. It tells you which of five reasons it was, and each has its own fix.

| The last thing you see | Why it stopped | What helps |
|---|---|---|
| A summary, "Now let me run the tests", or "Would you like me to continue?" | Claude ended its turn. It judged the work done, or handed it back | [`/goal`, a Stop hook or flipback](#it-ends-the-turn-before-the-work-is-done) |
| A question whether it may run or edit something | It waits for your permission | [Another permission mode](#it-waits-for-permission) |
| `You've hit your session limit` (or weekly, Opus, Sonnet) | Your plan's usage limit | [Wait in the open session](#you-hit-a-usage-limit) |
| `API Error: ... The response above may be incomplete` | The connection, the server or a sleeping computer cut the answer off | [Reply `continue`](#an-error-cut-it-off) |
| A warning that a Stop hook blocked too many times | A Stop hook sent Claude back eight times in a row | [Fix the hook](claude-code-stop-hook.md#the-hook-never-lets-claude-stop) |

## It ends the turn before the work is done

This is the common one. You ask for three things, get one, and a message that sounds like all three. Typing `continue` helps until the next time. What helps for longer:

- **For one big job, set a goal.** `/goal all tests in test/auth pass and the lint step is clean` starts the next turn by itself until the condition holds. After every turn a small model checks it. Write a condition that can be proven, such as a command that has to succeed. ([documentation](https://code.claude.com/docs/en/goal))
- **For a rule that always applies, add a Stop hook.** A script or a prompt decides at the end of each turn whether Claude may stop, for example "not while the tests fail". [A working example to copy](claude-code-stop-hook.md).
- **For everyday requests, install flipback.** It is a free plugin for the turns where nobody set a goal. It reads your request, notices when the last message announces work that was not done, and sends Claude back once.

  ```
  /plugin marketplace add fainir/flipback
  /plugin install flipback@flipback
  ```

- **Ask for something that can be checked.** "Add `slugify()`, write tests for it, run them, and show me the result" leaves less room to stop early than "add `slugify()` and tests".

| | `/goal` | Stop hook | flipback |
|---|---|---|---|
| Setup | A condition, each session | A script or prompt in your settings | Install once |
| Checks | Your condition | Whatever you program | Your latest request |
| Good for | One large job with a clear end | A fixed rule for a project | The turns nobody planned for |

## It waits for permission

Claude Code asks before it does things your settings do not allow yet, and it waits until someone answers. For long work:

- `claude --permission-mode auto` runs without most questions, and a second model checks each action first. New terminal and VS Code sessions start in this mode since version 2.1.283. If you are still asked all the time, see which mode is on. Shift+Tab switches it.
- `claude --permission-mode acceptEdits` stops asking about file edits in your project and goes on asking about most commands.
- Allow the few commands you always approve, such as your test command, with `/permissions`.

Skipping every check is meant for containers and virtual machines only. All modes: [permission modes](https://code.claude.com/docs/en/permission-modes).

## You hit a usage limit

Leave the session open. When you are signed in with a Claude subscription, Claude Code shows when the limit resets and goes on by itself afterwards (since version 2.1.234). When the reset is more than 24 hours away, as it can be with a weekly limit, it does not wait by itself: type `/rate-limit-options` and choose the line that starts with "Wait here". `/usage` shows your limits. The Opus and Sonnet limits count for those models only, so `/model` with another model lets you go on. ([documentation](https://code.claude.com/docs/en/interactive-mode#wait-for-a-usage-limit-to-reset))

## An error cut it off

Claude Code repeats a failed request up to ten times by itself. When an answer breaks off in the middle, it keeps what was finished and shows, for example, `API Error: Connection lost mid-response. The response above may be incomplete.` Reply with `continue`. ([error reference](https://code.claude.com/docs/en/errors))

- **`Your computer went to sleep mid-response`:** [how to keep Claude Code running with your laptop closed](https://github.com/fainir/mac-keepawake/blob/main/docs/claude-code-laptop-closed.md).
- **Runs that nobody watches:** set `CLAUDE_CODE_RETRY_WATCHDOG=1`, and Claude Code goes on trying when the servers are busy or a limit is reached.
- **`claude -p` that ends early:** look for `--max-turns` in your command. It ends the run at that number of turns.

## Codex keeps stopping too

The same reasons, with nearly the same tools. Codex has [`/goal`](https://learn.chatgpt.com/docs/developer-commands), and a [`Stop` hook](https://learn.chatgpt.com/docs/hooks) that takes the same `{"decision": "block", "reason": "..."}`. flipback is for Claude Code only.

---

Checked on December 30, 2026 against the official documentation. [flipback](../README.md) is free and open source (MIT). Something is wrong or missing? [Open an issue](https://github.com/fainir/flipback/issues/new).
