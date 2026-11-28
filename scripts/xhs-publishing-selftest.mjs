import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { deflateSync, crc32 } from 'node:zlib';
import { setTimeout as wait } from 'node:timers/promises';
import { createXhsPublishing, xhsPublishingPage } from '../src/xhs-publishing.mjs';

const directory = process.env.MAITIAN_XHS_SOURCE ?? path.join(os.homedir(), 'Documents/ChatGPT/手机监控/maitian-xhs-local');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'maitian-xhs-selftest-'));
const db = new DatabaseSync(':memory:');
const id = 'fixture-xhs';
const noteId = '0123456789abcdef01234567';
const actor = { sessionId: 'fixture-session' };
const tomorrow = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
const scheduledFor = tomorrow + 'T19:00:00+08:00';

function chunk(name, bytes) {
  const result = Buffer.alloc(bytes.length + 12);
  result.writeUInt32BE(bytes.length);
  result.write(name, 4);
  bytes.copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, result.length - 4)), result.length - 4);
  return result;
}

try {
  const legacyTasks = path.join(home, 'legacy');
  const publisherDirectory = path.join(home, 'publisher');
  fs.mkdirSync(path.join(legacyTasks, '.autopublish'), { recursive: true });
  fs.mkdirSync(path.join(publisherDirectory, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(publisherDirectory, 'lib', 'cdp.js'), '');
  fs.writeFileSync(path.join(legacyTasks, '.autopublish', 'records.json'), JSON.stringify({
    'fixture-legacy': { account: 'Fixture', id: 'fixture-legacy', title: '既有模拟稿',
      schedule: tomorrow + 'T12:00:00+08:00', status: '已定时' },
  }));
  const image = path.join(home, 'fixture.png');
  const header = Buffer.alloc(13);
  header.writeUInt32BE(720, 0);
  header.writeUInt32BE(960, 4);
  header[8] = 8;
  header[9] = 2;
  fs.writeFileSync(image, Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc(960 * (1 + 720 * 3)))), chunk('IEND', Buffer.alloc(0))]));

  const calls = [];
  let unconfirmed = false;
  const service = createXhsPublishing({ db, home, root: home, settings: { enabled: true, directory,
    publisherDirectory, legacyTasks, chromeProfile: path.join(home, 'chrome-profile-xhs'), account: 'Fixture' },
  browserRun: async (action, record, root) => {
    calls.push(action);
    if (action === 'preview') return { state: 'editor_verified' };
    if (action === 'submit') {
      fs.writeFileSync(path.join(root, 'program-schedule-submit-attempt.json'), '{}');
      return unconfirmed ? { error: '模拟结果未知' } : { state: 'scheduled', noteId };
    }
    return { state: 'published', noteId, url: 'https://www.xiaohongshu.com/explore/' + noteId,
      publishedAt: new Date().toISOString(), evidence: 'creator-list-and-public-page' };
  } });
  const get = task => service.read(task).record;
  async function waitDone() {
    for (let i = 0; i < 20 && service.busy(); i++) await wait(10);
    assert.equal(service.busy(), false);
  }

  assert.equal(service.read().records[0].source, 'legacy');
  await assert.rejects(service.start({ action: 'submit', id: 'fixture-legacy', actor }), /旧稿只能核对/);
  const draft = { action: 'check', id, title: '模拟图文', body: '模拟正文', topics: ['模拟'], images: [image],
    scheduledFor, sources: [{ title: '测试依据', evidence: '只用于离线测试', text: '可核对的素材' }], actor };
  assert.equal((await service.start(draft)).state, 'checked');
  const { digest } = get(id);
  assert.equal((await service.start(draft)).digest, digest);
  await assert.rejects(service.start({ ...draft, body: '修改后的正文' }), /原稿或排期已改变/);
  await assert.rejects(service.start({ ...draft, id: 'duplicate-slot', scheduledFor: tomorrow + 'T12:00:00+08:00' }).then(record =>
    service.start({ action: 'preview', id: record.id, digest: record.digest, actor })), /已有稿件或提交回执/);
  await assert.rejects(service.start({ action: 'submit', id, digest, actor, authorizationRef: 'fixture-approval' }), /先在编辑器核对/);
  await service.start({ action: 'preview', id, digest, actor });
  await waitDone();
  assert.equal(get(id).state, 'editor_verified');
  await assert.rejects(service.start({ action: 'submit', id, digest, actor }), /用户授权引用/);
  unconfirmed = true;
  await service.start({ action: 'submit', id, digest, actor, authorizationRef: 'fixture-approval' });
  await waitDone();
  assert.equal(get(id).state, 'submitted_unconfirmed');
  await assert.rejects(service.start({ action: 'submit', id, digest, actor, authorizationRef: 'fixture-approval' }), /原稿已有提交记录/);
  await service.start({ action: 'verify', id, digest, actor });
  await waitDone();
  assert.equal(get(id).state, 'published');
  assert.deepEqual(calls, ['preview', 'submit', 'verify']);
  assert.match(xhsPublishingPage(service.read()), /既有模拟稿/);
  db.prepare('INSERT INTO xhs_publishing (id, record) VALUES (?, ?)').run('legacy:fixture-legacy',
    JSON.stringify({ source: 'legacy', state: 'withdrawn', evidence: 'creator-manager-delete' }));
  assert.equal(get('fixture-legacy').state, 'withdrawn');
  assert.equal((await service.start({ action: 'verify', id: 'fixture-legacy', actor })).state, 'withdrawn');
  assert.deepEqual(calls, ['preview', 'submit', 'verify']);
  const released = get('duplicate-slot');
  await service.start({ action: 'preview', id: released.id, digest: released.digest, actor });
  await waitDone();
  assert.equal(get(released.id).state, 'editor_verified');
  assert.match(xhsPublishingPage(service.read()), /已撤回/);
  console.log('XHS WORKBENCH PASS: frozen media, legacy slot, withdrawal, authorization, no re-submit and same-ID reconciliation. Browser mocked.');
} finally {
  db.close();
  fs.rmSync(home, { recursive: true, force: true });
}
