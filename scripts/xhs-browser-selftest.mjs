// No publication or account access. The macOS integration portion only opens a temporary blank page.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { createXhsBrowser } from '../src/xhs-browser.mjs';
import { shouldKeepXhsBrowser } from '../src/xhs-publishing.mjs';
import { closeXhsOwnedTabs } from '../src/xhs-tab-lifecycle.mjs';

assert.ok(shouldKeepXhsBrowser('preview', { state: 'editor_verified' }));
assert.ok(shouldKeepXhsBrowser('submit'));
assert.ok(shouldKeepXhsBrowser('submit', { error: 'timeout' }));
assert.ok(shouldKeepXhsBrowser('submit', { state: 'submitted_unconfirmed' }));
assert.ok(!shouldKeepXhsBrowser('submit', { state: 'scheduled' }));
for (const operation of ['verify', 'research', 'analytics', 'withdraw', 'discard']) {
  assert.ok(!shouldKeepXhsBrowser(operation));
}

const editor = 'A'.repeat(32);
const origin = 'https://creator.xiaohongshu.com';
let reads = 0, closes = 0;
const result = await closeXhsOwnedTabs('fixture', [{ id: editor, kind: 'editor' }], {
  verifyOwner() {}, waitForEditor: true,
  request: async url => {
    if (url === '/json/list') {
      const location = ++reads === 1 ? '/publish/success' : '/publish/publish';
      return { ok: true, json: () => closes ? [] : [{ type: 'page', id: editor, url: origin + location }] };
    }
    assert.equal(reads, 2);
    assert.equal(url, '/json/close/' + editor);
    closes++;
    return { ok: true };
  },
});
assert.deepEqual(result.remaining, []);
assert.equal(closes, 1);

async function macSmoke() {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'xhs-browser-test-'));
  const profile = path.join(dir, 'chrome-profile');
  const foreign = path.join(dir, 'external');
  fs.mkdirSync(profile); fs.mkdirSync(foreign);
  const reserve = net.createServer().listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const { port } = reserve.address();
  const base = 'http://127.0.0.1:' + port;
  const browser = createXhsBrowser(profile, dir, { port });
  await assert.rejects(browser.acquire(), /Chrome/);
  await new Promise(done => reserve.close(done));
  await assert.rejects(browser.acquire({ editor: true }), /重新预览/);
  const link = path.join(dir, 'chrome-profile-xhs');
  fs.symlinkSync(profile, link);
  await assert.rejects(createXhsBrowser(link, dir, { port }).acquire(), /独立/);
  assert.ok(!fs.existsSync(path.join(dir, 'browser-owner.json')));
  const first = await browser.acquire();
  let blank;
  try {
    const wrong = path.join(foreign, 'chrome-profile');
    fs.mkdirSync(wrong);
    await assert.rejects(createXhsBrowser(wrong, foreign, { port }).acquire(), /目录/);
    const borrowed = createXhsBrowser(profile, foreign, { port });
    assert.equal(await borrowed.release(await borrowed.acquire()), false);
    assert.equal(await browser.release({ ...first, endpoint: first.endpoint + '0' }), false);
    assert.equal((await browser.acquire()).pid, first.pid);
    blank = await (await fetch(base + '/json/new?about:blank', { method: 'PUT' })).json();
    assert.equal(blank.url, 'about:blank');
    // Any page outside this operation prevents closing, including a blank page.
    assert.equal(await browser.release(first), false);
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ editorTargetId: blank.id }));
    await assert.rejects(browser.requireEditor(dir), /重新预览/);
    assert.equal((await browser.acquire()).pid, first.pid);
  } finally {
    if (blank) {
      browser.check(first.pid);
      await fetch(base + '/json/close/' + blank.id);
      await wait(300);
    }
    const afterRestart = createXhsBrowser(profile, dir, { port });
    assert.equal(await afterRestart.release(first), true);
  }
  const second = await browser.acquire();
  assert.notEqual(second.pid, first.pid);
  assert.equal(await browser.release(second), true);
  assert.ok(!fs.existsSync(path.join(dir, 'browser-owner.json')));
  await wait(250);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  console.log('PASS macOS temporary Chrome: two cold starts, reuse, occupied port, wrong profile, borrowed browser, other page, missing editor, restart recovery and graceful exit');
}
if (process.platform === 'darwin') await macSmoke();
console.log('PASS XHS preview and uncertainty guards, allowed redirect cleanup');
