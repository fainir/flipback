// The example in docs/claude-code-stop-hook.md, run the way Claude Code runs a Stop hook:
// JSON on stdin, the project folder in CLAUDE_PROJECT_DIR, and a stand-in `npm` first on PATH.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flipback-stop-hook-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
const hasJq = spawnSync('jq', ['--version']).status === 0;

/** A git project with one commit; `changed` leaves an uncommitted file, `npm` is the stand-in. */
function project(name, { changed, npm }) {
  const dir = path.join(tmp, name);
  const bin = path.join(tmp, `${name}-bin`);
  fs.mkdirSync(dir);
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh\necho called >> "${bin}/calls"\n${npm}\n`, { mode: 0o755 });
  const git = (...args) => assert.equal(spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args]).status, 0);
  git('init', '-q');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'one\n');
  git('add', '.');
  git('commit', '-q', '-m', 'one');
  if (changed) fs.writeFileSync(path.join(dir, 'a.txt'), 'two\n');
  return {
    run: (input) => spawnSync(path.join(root, 'examples/stop-hook/tests-pass.sh'), {
      input: JSON.stringify(input), encoding: 'utf8', timeout: 20_000,
      env: { PATH: `${bin}${path.delimiter}${process.env.PATH}`, HOME: tmp, CLAUDE_PROJECT_DIR: dir },
    }),
    npmRan: () => fs.existsSync(path.join(bin, 'calls')),
  };
}

const FAIL = `printf '%s\\n' 'not ok 1 - says "hello"' 'C:\\new: No such file or directory'; exit 1`;

describe('the Stop hook example', { skip: hasJq ? false : 'jq is not installed' }, () => {
  test('failing tests send Claude back, with the log as valid JSON', () => {
    const p = project('failing', { changed: true, npm: FAIL });
    const res = p.run({ stop_hook_active: false });
    assert.equal(res.status, 0);
    const out = JSON.parse(res.stdout);
    assert.equal(out.decision, 'block');
    assert.match(out.reason, /The tests fail/);
    assert.ok(out.reason.includes('says "hello"'));
    assert.ok(out.reason.includes('C:\\new: No such file or directory'));
  });

  test('passing tests let Claude stop', () => {
    const p = project('passing', { changed: true, npm: 'exit 0' });
    const res = p.run({ stop_hook_active: false });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');
    assert.ok(p.npmRan());
  });

  test('a turn that a Stop hook already continued ends without running the tests', () => {
    const p = project('second-stop', { changed: true, npm: FAIL });
    const res = p.run({ stop_hook_active: true });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');
    assert.ok(!p.npmRan());
  });

  test('a turn without changed files ends without running the tests', () => {
    const p = project('unchanged', { changed: false, npm: FAIL });
    const res = p.run({ stop_hook_active: false });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');
    assert.ok(!p.npmRan());
  });
});

describe('the page about Stop hooks', () => {
  const page = read('docs/claude-code-stop-hook.md');

  test('shows the example files exactly as they are', () => {
    assert.ok(page.includes(read('examples/stop-hook/tests-pass.sh').trimEnd()));
    assert.ok(page.includes(read('examples/stop-hook/settings.json').trimEnd()));
  });

  test('every settings block is valid JSON with one Stop hook', () => {
    const blocks = [...page.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
    assert.equal(blocks.length, 2);
    for (const b of blocks) assert.equal(b.hooks.Stop[0].hooks.length, 1);
  });
});
