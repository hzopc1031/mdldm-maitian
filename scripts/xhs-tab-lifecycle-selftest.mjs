import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { closeXhsOwnedTabs, rememberXhsTab, xhsCleanupTargets } from '../src/xhs-tab-lifecycle.mjs';
import { chromeTargetScope } from '../src/chrome-target-scope.mjs';

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'maitian-xhs-tabs-'));
const journal = path.join(directory, 'tabs.jsonl');
const editor = 'a'.repeat(32);
const temporary = 'b'.repeat(32);
const other = 'c'.repeat(32);
const navigated = 'd'.repeat(32);
const refused = 'e'.repeat(32);
const unfinished = 'f'.repeat(32);
const origin = 'https://creator.xiaohongshu.com';
const editorUrl = origin + '/publish/publish';
const readUrl = origin + '/new/note-manager';
const stateFile = path.join(directory, 'state.json');
const setState = state => fs.writeFileSync(stateFile, JSON.stringify(state));
const ids = (operation, result) => xhsCleanupTargets(journal, directory, operation, result).map(tab => tab.id);

try {
  rememberXhsTab(journal, editor, editorUrl);
  rememberXhsTab(journal, temporary, readUrl);
  rememberXhsTab(journal, other, 'https://example.com');
  fs.appendFileSync(journal, '{"interrupted');
  setState({ editorTargetId: editor, ownedEditorTargetId: editor });
  assert.deepEqual(ids('preview', { state: 'editor_verified' }), [temporary]);
  assert.deepEqual(ids('preview'), [temporary]);
  setState({ editorTargetId: editor });
  assert.deepEqual(ids('preview'), [editor, temporary]);
  assert.deepEqual(xhsCleanupTargets(null, directory, 'discard'), []);
  setState({ editorTargetId: editor, ownedEditorTargetId: editor });
  const verifyJournal = path.join(directory, 'verify.jsonl');
  rememberXhsTab(verifyJournal, temporary, readUrl);
  assert.deepEqual(xhsCleanupTargets(verifyJournal, directory, 'submit').map(t => t.id), [temporary]);
  assert.deepEqual(xhsCleanupTargets(verifyJournal, directory, 'submit', { state: 'scheduled' }).map(t => t.id), [temporary, editor]);
  assert.deepEqual(xhsCleanupTargets(null, directory, 'discard'), [{ id: editor, kind: 'editor' }]);

  const tabs = new Map([
    [editor, editorUrl], [temporary, origin + '/login'], [other, editorUrl],
    [navigated, 'https://example.com'], [refused, readUrl], [unfinished, origin + '/login'],
  ]);
  let verified = false;
  let listings = 0;
  const attempted = [];
  const result = await closeXhsOwnedTabs('fixture-profile', [
    { id: editor, kind: 'editor' }, { id: temporary, kind: 'temporary' },
    { id: navigated, kind: 'temporary' }, { id: refused, kind: 'temporary' }, { id: unfinished, kind: 'editor' },
  ], {
    verifyOwner: profile => { assert.equal(profile, 'fixture-profile'); verified = true; },
    request: async route => {
      assert.ok(verified);
      if (route === '/json/list') {
        listings += 1;
        if (listings === 3) tabs.delete(temporary);
        return { ok: true, json: () => [...tabs].map(([id, url]) => ({ id, url, type: 'page' })) };
      }
      const id = route.slice('/json/close/'.length);
      attempted.push(id);
      if (id === refused) return { ok: false };
      if (id !== temporary) tabs.delete(id);
      return { ok: true };
    },
  });
  assert.deepEqual(attempted, [editor, temporary, refused]);
  assert.equal(listings, 3);
  assert.deepEqual(result.remaining.map(tab => tab.id), [navigated, refused, unfinished]);
  assert.ok(tabs.has(other));

  const config = path.join(directory, 'config.json');
  fs.writeFileSync(config, JSON.stringify({ chromePort: 1, chromeProfile: directory }));
  process.env.MAITIAN_CONFIG = config;
  const methods = [];
  globalThis.fetch = async url => {
    assert.equal(url, 'http://127.0.0.1:1/json/version');
    return { json: async () => ({ webSocketDebuggerUrl: 'ws://fixture.invalid' }) };
  };
  let closeAccepted = true;
  globalThis.WebSocket = class {
    constructor(url) {
      assert.equal(url, 'ws://fixture.invalid');
      this.readyState = 1;
      queueMicrotask(() => this.onopen());
    }
    send(message) {
      const { id, method } = JSON.parse(message);
      methods.push(method);
      assert.notEqual(method, 'Page.enable', 'closing a hung tab must not enable its renderer');
      const result = { 'Target.createTarget': { targetId: editor },
        'Target.closeTarget': { success: closeAccepted } }[method] ?? {};
      queueMicrotask(() => this.onmessage({ data: JSON.stringify({ id, result }) }));
    }
    close() {}
  };
  const shim = await import('../src/chrome-shim.mjs');
  await chromeTargetScope.run({ closeByTarget: true }, async () => {
    const tab = await shim.chrome.tabs.create({ url: editorUrl });
    await shim.chrome.tabs.remove(tab.id);
    closeAccepted = false;
    await assert.rejects(shim.chrome.tabs.remove(tab.id), /未确认关闭/);
  });
  assert.deepEqual(methods, ['Target.setDiscoverTargets', 'Target.createTarget', 'Target.closeTarget', 'Target.closeTarget']);
  shim.closeConnection();
} finally { fs.rmSync(directory, { recursive: true, force: true }); }
console.log('XHS TAB LIFECYCLE PASS: preview ownership, timed-out temporary tabs, safe discard, browser-level close and explicit refusal.');
