import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { deflateSync, crc32 } from 'node:zlib';
import { setTimeout as wait } from 'node:timers/promises';
import { createXhsPublishing, xhsPublishingPage } from '../src/xhs-publishing.mjs';
import { completeManager, creatorOrigin } from '../src/xhs-creator-dom.mjs';
import { parseAccount, joinCreatorNotes, rankComments } from '../src/xhs-analytics.mjs';
import { createXhsAnalyticsCache, linkAnalyticsNotes } from '../src/xhs-analytics-cache.mjs';
import { findExistingXhsEditor, prepareXhsEditor } from '../src/xhs-editor-session.mjs';
import { chromeTargetScope } from '../src/chrome-target-scope.mjs';
import { createXhsResearchCache } from '../src/xhs-research-cache.mjs';
import { locateModerationText } from '../src/xhs-moderation.mjs';

const directory = process.env.MAITIAN_XHS_SOURCE ?? path.join(os.homedir(), 'Documents/ChatGPT/手机监控/maitian-xhs-local');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'maitian-xhs-selftest-'));
const db = new DatabaseSync(':memory:');
const id = 'fixture-xhs';
const noteId = '0123456789abcdef01234567';
const actor = { sessionId: 'fixture-session' };
const tomorrow = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
const scheduledFor = tomorrow + 'T13:14:00+08:00';
const moderationDetail = { noteId, source: 'creator-review-dialog', capturedAt: new Date().toISOString(),
  reason: '模拟平台原因', suggestion: null, locations: [
    { type: 'text', excerpt: '原句', source: 'platform' },
    { type: 'image', imageIndex: null, source: 'platform' },
  ] };
assert.equal(locateModerationText(moderationDetail, { title: '原句', body: '其他' }).locations[0].type, 'title');
assert.equal(locateModerationText(moderationDetail, { title: '标题', body: '这一行有原句' }).locations[0].type, 'body');
assert.equal(locateModerationText(moderationDetail, { title: '原句', body: '原句' }).locations[0].type, 'text');
assert.equal(locateModerationText(moderationDetail, { title: '第1张图', body: '第2张图' }).locations[1].imageIndex, null);

const editorTabs = ['a','b','c'].map(letter => ({ id: letter.repeat(32), type: 'page',
  url: 'https://creator.xiaohongshu.com/publish/publish?target=image' }));
const checkEditor = { async findApprovedEditor(shim, cdp) {
  const [tab] = await shim.adoptTargets();
  if (!await cdp.evaluate(tab, 'fixture')) throw Object.assign(Error('wrong form'), { name: 'XhsReviewError' });
} };
let startedProbes = 0;
const findTab = matches => findExistingXhsEditor(checkEditor, {}, 'Fixture', {
  list: async () => [...editorTabs, { ...editorTabs[0], url: 'https://creator.xiaohongshu.com/new/home' }],
  inspect: (id, probe) => probe(async () => {
    startedProbes++;
    await wait(1);
    assert.equal(startedProbes, 3);
    if (id === editorTabs[0].id) throw new Error('fixture stalled tab');
    return matches.includes(id);
  }),
});
assert.equal(await findTab([editorTabs[1].id]), editorTabs[1].id);
startedProbes = 0;
await assert.rejects(findTab([editorTabs[1].id, editorTabs[2].id]), /多个编辑页/);
startedProbes = 0;
await assert.rejects(findTab([]), /1 个编辑页未响应/);

let projectState = { phase: '待确认', editorTargetId: editorTabs[0].id };
const mockProject = {
  scheduleAttemptFile: path.join(home, 'no-attempt.json'), readState: () => projectState,
  setState: (phase, details) => (projectState = { phase, ...details }),
};
const mockEditor = {
  async previewWeb() {
    if (projectState.phase === '待确认') return { ...projectState, alreadyPrepared: true };
    chromeTargetScope.getStore().onCreate(editorTabs[1].id, editorTabs[1].url);
    return mockProject.setState('待确认', { submitClicked: false, imageOrderVerified: true });
  },
  async findApprovedEditor() { return 1; },
  async connectChrome() {
    return { shim: { chrome: { tabs: { update: async () => {} } }, closeConnection() {} },
      cdp: { evaluate: async () => null, waitFor: async () => true } };
  },
};
assert.equal(await prepareXhsEditor(mockEditor, mockProject, {}, 'fixture', 'Fixture', async () => []), editorTabs[1].id);
assert.equal(projectState.editorTargetId, editorTabs[1].id);
assert.equal(projectState.submitClicked, false);

let time = Date.now();
let researchAvailable = true;
let researchCalls = 0;
const research = createXhsResearchCache({
  now: () => time, canRefresh: () => researchAvailable,
  collect: async ({ query, noteId: selected, source }) => {
    researchCalls++;
    await wait(0);
    if (selected) assert.deepEqual(source, { query: '模拟关键词', popular: true });
    return { status: 'ok', fetchedAt: new Date(time).toISOString(),
      ...(query ? { items: [{ noteId }, { noteId: '1'.repeat(24) }] } : { note: { noteId: selected } }) };
  },
});
const keyword = new URLSearchParams({ q: '模拟关键词', limit: '1' });
const detail = new URLSearchParams({ url: 'https://www.xiaohongshu.com/explore/' + noteId });
assert.throws(() => research.read(new URLSearchParams({ url: 'http://localhost/explore/' + noteId }), true), { status: 400 });
assert.throws(() => research.read(new URLSearchParams({ q: '搜索', limit: '16' }), false), { status: 400 });
assert.throws(() => research.read(keyword, false, true), { status: 409 });
assert.equal(research.read(keyword, false).refreshing, true);
assert.equal(research.read(keyword, false).refreshing, true);
assert.throws(() => research.read(detail, true), { status: 409 });
await wait(5);
assert.deepEqual(research.read(keyword, false).items, [{ noteId }]);
assert.equal(researchCalls, 1);
assert.throws(() => research.read(detail, true), { status: 429, retryAfter: 30 });
time += 30_001;
researchAvailable = false;
assert.throws(() => research.read(detail, true), { status: 409 });
assert.equal(research.read(keyword, false, true).items.length, 1);
researchAvailable = true;
assert.equal(research.read(detail, true).refreshing, true);
await wait(5);
assert.equal(research.read(detail, true).note.noteId, noteId);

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
  const legacyTask = path.join(legacyTasks, 'fixture-legacy');
  fs.mkdirSync(legacyTask);
  fs.writeFileSync(path.join(legacyTask, 'program-schedule-submit-attempt.json'), JSON.stringify({
    platformConfirmed: true, id: 'fixture-legacy', account: 'Fixture',
    requested: tomorrow + 'T12:00:00+08:00', digest: 'a'.repeat(64), noteId,
  }));
  const snapshot = { origin: creatorOrigin, path: '/new/note-manager', account: 'Fixture', total: 1, rows: [{ id: noteId }] };
  assert.equal(completeManager(snapshot, 'Fixture'), true);
  assert.equal(completeManager({ ...snapshot, total: 2 }, 'Fixture'), false);
  assert.equal(completeManager({ ...snapshot, total: 2, rows: [{ id: noteId }, { id: noteId }] }, 'Fixture'), false);
  assert.equal(completeManager(snapshot, 'Other'), false);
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
  let absent = false;
  let review;
  const service = createXhsPublishing({ db, home, root: home, settings: { enabled: true, directory,
    publisherDirectory, legacyTasks, chromeProfile: path.join(home, 'chrome-profile-xhs'), account: 'Fixture' },
  browserRun: async (action, record, root) => {
    calls.push(action);
    if (action === 'withdraw') return absent
      ? { state: 'withdrawn', evidence: 'creator-manager-full-absence-twice', noteId, verifiedAt: new Date().toISOString() }
      : { error: '原笔记仍在创作中心' };
    if (action === 'preview') return { state: 'editor_verified' };
    if (action === 'submit') {
      fs.writeFileSync(path.join(root, 'program-schedule-submit-attempt.json'), '{}');
      return unconfirmed ? { error: '模拟结果未知' } : { state: 'scheduled', noteId };
    }
    if (review !== undefined) return { state: 'review_rejected', noteId, moderationDetail: review };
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
  await assert.rejects(service.start({ action: 'discard', id: 'fixture-legacy', actor }), /旧稿只能核对/);
  const draft = { action: 'check', id, title: '模拟图文', body: '模拟正文', topics: ['模拟'], images: [image],
    scheduledFor, sources: [{ title: '测试依据', evidence: '只用于离线测试', text: '可核对的素材' }], actor };
  assert.equal((await service.start(draft)).state, 'checked');
  const { digest } = get(id);
  assert.equal((await service.start(draft)).digest, digest);
  await assert.rejects(service.start({ ...draft, body: '修改后的正文' }), /原稿或排期已改变/);
  await assert.rejects(service.start({ ...draft, id: 'duplicate-slot', scheduledFor: tomorrow + 'T12:00:00+08:00' }).then(record =>
    service.start({ action: 'preview', id: record.id, digest: record.digest, actor })), /已有稿件或提交回执/);
  await assert.rejects(service.start({ action: 'submit', id, digest, actor, authorizationRef: 'fixture-approval' }), /先在编辑器核对/);
  const previewActor = { ...actor, runtime: 'codex' };
  await service.start({ action: 'preview', id, digest, actor: previewActor });
  await waitDone();
  assert.equal(get(id).state, 'editor_verified');
  assert.deepEqual(get(id).operations.at(-1).actor, previewActor);
  await assert.rejects(service.start({ action: 'submit', id, digest, actor }), /用户授权引用/);
  unconfirmed = true;
  await service.start({ action: 'submit', id, digest, actor, authorizationRef: 'fixture-approval' });
  await waitDone();
  assert.equal(get(id).state, 'submitted_unconfirmed');
  await assert.rejects(service.start({ action: 'discard', id, digest, actor }), { status: 409 });
  await assert.rejects(service.start({ action:'withdraw', id, digest, actor, authorizationRef:'owner deletion' }), /缺少匹配的账号/);
  assert.equal(get(id).state, 'submitted_unconfirmed');
  await assert.rejects(service.start({ action: 'submit', id, digest, actor, authorizationRef: 'fixture-approval' }), /原稿已有提交记录/);
  review = moderationDetail;
  await service.start({ action: 'verify', id, digest, actor });
  await waitDone();
  assert.equal(get(id).state, 'review_rejected');
  assert.deepEqual(get(id).moderationDetail, moderationDetail);
  review = null;
  await service.start({ action: 'verify', id, digest, actor });
  await waitDone();
  assert.deepEqual(get(id).moderationDetail, moderationDetail);
  review = undefined;
  await service.start({ action: 'verify', id, digest, actor });
  await waitDone();
  assert.equal(get(id).state, 'published');
  assert.equal(get(id).moderationDetail, undefined);
  assert.deepEqual(calls, ['preview', 'submit', 'verify', 'verify', 'verify']);
  assert.match(xhsPublishingPage(service.read()), /既有模拟稿/);
  const withdraw = { action: 'withdraw', id: 'fixture-legacy', actor, authorizationRef: 'fixture owner deleted' };
  await assert.rejects(service.start({ ...withdraw, authorizationRef: undefined }), /用户授权引用/);
  await service.start(withdraw);
  await waitDone();
  assert.equal(get('fixture-legacy').state, 'scheduled');
  assert.match(get('fixture-legacy').error, /原笔记仍在创作中心/);
  absent = true;
  await service.start(withdraw);
  await waitDone();
  assert.equal(get('fixture-legacy').state, 'withdrawn');
  assert.equal((await service.start({ action: 'verify', id: 'fixture-legacy', actor })).state, 'withdrawn');
  assert.equal((await service.start(withdraw)).state, 'withdrawn');
  assert.deepEqual(calls, ['preview', 'submit', 'verify', 'verify', 'verify', 'withdraw', 'withdraw']);
  const released = get('duplicate-slot');
  await service.start({ action: 'preview', id: released.id, digest: released.digest, actor });
  await waitDone();
  assert.equal(get(released.id).state, 'editor_verified');

  const replacement = await service.start({ ...draft, id: 'replacement-draft', scheduledFor: released.scheduledFor });
  const replacementAction = { id: replacement.id, digest: replacement.digest, actor };
  const discard = { action: 'discard', id: released.id, digest: released.digest, actor };
  await assert.rejects(service.start({ action: 'discard', ...replacementAction }), { status: 409 });
  await assert.rejects(service.start({ action: 'preview', ...replacementAction }), { status: 409 });
  await assert.rejects(service.start({ ...discard, digest: replacement.digest }), /原稿摘要/);
  const dir = path.join(home, 'data', 'xhs-publishing', released.id);
  const attemptPath = path.join(dir, 'program-schedule-submit-attempt.json');
  fs.writeFileSync(attemptPath, '{}');
  await assert.rejects(service.start(discard), /已有提交或平台回执/);
  fs.rmSync(attemptPath);
  const beforeDiscard = get(released.id);
  const beforeFiles = fs.readdirSync(dir, { recursive: true });
  const beforeDraft = fs.readFileSync(path.join(dir, 'draft.json'), 'utf8');
  const beforeCalls = calls.length;
  const discarded = await service.start(discard);
  assert.equal(discarded.state, 'preview_discarded');
  assert.equal(discarded.digest, beforeDiscard.digest);
  assert.equal(discarded.scheduledFor, beforeDiscard.scheduledFor);
  assert.deepEqual(discarded.operations.slice(0, -1), beforeDiscard.operations);
  assert.equal(discarded.operations.at(-1).action, 'discard');
  assert.deepEqual(discarded.operations.at(-1).actor, { ...actor, runtime: 'gemini' });
  assert.deepEqual(await service.start(discard), discarded);
  assert.equal(calls.length, beforeCalls);
  assert.deepEqual(fs.readdirSync(dir, { recursive: true }), beforeFiles);
  assert.equal(fs.readFileSync(path.join(dir, 'draft.json'), 'utf8'), beforeDraft);
  assert.match(xhsPublishingPage(service.read()), /预览占位已释放/);
  await assert.rejects(service.start({ ...discard, action: 'submit', authorizationRef: 'fixture-approval' }), /先在编辑器核对/);
  await service.start({ action: 'preview', ...replacementAction });
  await waitDone();
  assert.equal(get(replacement.id).state, 'editor_verified');
  await assert.rejects(service.start({ ...discard, action: 'preview' }), { status: 409 });
  await service.start({ action: 'discard', ...replacementAction });
  await service.start({ action: 'preview', id: released.id, digest: released.digest, actor });
  await waitDone();
  assert.equal(get(released.id).state, 'editor_verified');
  assert.match(xhsPublishingPage(service.read()), /已撤回/);
  const metrics = parseAccount({ followers: '1,234', likesAndFavorites: '1.2万', days: 7,
    period: '11-21 至 11-27', netFollowers: '−2', profileVisitors: '0' });
  assert.deepEqual(metrics, { followers: 1234, likesAndFavorites: 12000, netFollowers7d: -2, profileVisitors7d: 0,
    period: { days: 7, label: '11-21 至 11-27', timezone: 'Asia/Shanghai' } });
  assert.equal(parseAccount({}).netFollowers7d, null);
  const platformTime = '2026-11-27 19:15';
  const managerRows = [{ id: noteId, title: '模拟笔记', time: platformTime, status: '已发布', flags: [], stats: ['14','0','2','3','1'] }];
  const analysis = [{ title: '模拟笔记', time: platformTime, labels: [], values: { '曝光': '112', '观看': '14',
    '封面点击率': '7.10%', '涨粉': '-', '人均观看时长': '1分10秒' } }];
  const notes = joinCreatorNotes(managerRows, analysis);
  assert.deepEqual([notes[0].impressions, notes[0].coverCtr, notes[0].followersGained, notes[0].avgViewSeconds], [112, 7.1, null, 70]);
  assert.equal(joinCreatorNotes(managerRows, [...analysis, ...analysis])[0].impressions, null);
  assert.equal(linkAnalyticsNotes(notes, [{ id, noteId }])[0].linkedBy, 'noteId');
  assert.equal(linkAnalyticsNotes(notes, [{ id, title: '模拟笔记', scheduledFor: '2026-11-27T19:15:00+08:00' }])[0].linkedBy, 'title-and-minute');
  assert.equal(linkAnalyticsNotes(notes, [{ id, title: '模拟笔记', scheduledFor: '2026-11-26T19:15:00+08:00' }])[0].publishId, null);
  const analysisOnly = joinCreatorNotes([], analysis);
  assert.equal(analysisOnly[0].noteId, null);
  assert.equal(analysisOnly[0].impressions, 112);
  assert.equal(linkAnalyticsNotes(analysisOnly, [{ id, noteId, title: '模拟笔记',
    scheduledFor: '2026-11-27T19:15:00+08:00' }])[0].linkedBy, 'title-and-minute');
  assert.deepEqual(rankComments([{ text: '第一条', liked: '1' }, { text: '高赞条', liked: '3' }], 'top', 10).items.map(i=>i.text), ['高赞条','第一条']);
  assert.deepEqual(rankComments([{ text: '未知' }, { text: '高赞条', liked: '3' }], 'top', 10).items.map(i=>i.text), ['高赞条','未知']);
  assert.equal(rankComments([{ text: '时间未知', time: null }], 'latest', 10).order, 'page-order');
  let failAnalytics = false;
  let rejectedNotes;
  const analytics = createXhsAnalyticsCache({
    workspace: home, account: 'Fixture', canRefresh: () => true, getPublished: () => [{ id, noteId }],
    moderationDraft: async target => target === noteId ? { title: '模拟标题', body: '正文包含原句' } : null,
    collect: async () => {
      if (failAnalytics) throw Error('Fixture read failed');
      return { account: 'Fixture', fetchedAt: new Date().toISOString(), accountMetrics: metrics,
        notes: rejectedNotes ?? notes,
        commentSample: { noteId, status: 'unavailable', items: [] } };
    },
  });
  assert.equal(analytics.read(new URLSearchParams()).fetchedAt, null);
  const query = new URLSearchParams({ refresh: '1', noteId });
  assert.equal(analytics.read(query).refreshing, true);
  await wait(0);
  const first = analytics.read(new URLSearchParams({ noteId }));
  assert.equal(first.notes[0].publishId, id);
  assert.equal(first.comments.status, 'unavailable');
  failAnalytics = true;
  analytics.read(query);
  await wait(0);
  const retained = analytics.read(new URLSearchParams({ noteId }));
  assert.equal(retained.fetchedAt, first.fetchedAt);
  assert.match(retained.error, /Fixture read failed/);
  failAnalytics = false;
  rejectedNotes = [{ ...notes[0], status: '未通过', moderationDetail }];
  analytics.read(query);
  await wait(0);
  const moderated = analytics.read(new URLSearchParams()).notes[0].moderationDetail;
  assert.equal(moderated.reason, moderationDetail.reason);
  assert.deepEqual(moderated.locations[0], { type: 'body', source: 'draft_match', excerpt: '原句' });
  rejectedNotes[0].moderationDetail = null;
  analytics.read(query);
  await wait(0);
  assert.deepEqual(analytics.read(new URLSearchParams()).notes[0].moderationDetail, moderated);
  assert.throws(() => analytics.read(new URLSearchParams({ noteId: 'bad' })), /公开作品 ID/);
  console.log('XHS WORKBENCH PASS: frozen media, legacy slot, withdrawal, preview discard and same-slot replacement, authorization, no re-submit, analytics cache and same-ID reconciliation. Browser mocked.');
} finally {
  db.close();
  fs.rmSync(home, { recursive: true, force: true });
}
