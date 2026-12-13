import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { collectManager, manager } from './xhs-creator-dom.mjs';
import { collectCreatorAnalytics } from './xhs-analytics.mjs';
import { findExistingXhsEditor, originalXhsEditor, prepareXhsEditor, withXhsEditor } from './xhs-editor-session.mjs';
import { collectXhsResearch } from './xhs-research.mjs';
import { chromeTargetScope } from './chrome-target-scope.mjs';
import { collectModerationDetail, locateModerationText } from './xhs-moderation.mjs';
import { rememberXhsTab, verifyXhsChromeOwner } from './xhs-tab-lifecycle.mjs';

async function confirmPublicPage(published) {
  const { noteId, url, title } = published;
  if (!title || !/^[a-f0-9]{24}$/i.test(noteId) ||
      url !== 'https://www.xiaohongshu.com/explore/' + noteId) return false;
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10_000) });
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return false;
    const html = await response.text();
    const decode = value => value.replace(/&(amp|quot|apos|lt|gt|#39|#x27);/g, (_, entity) => ({
      amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'", '#x27': "'",
    })[entity]);
    const tags = html.match(/<meta\s[^>]*>/gi) ?? [];
    const content = name => {
      const tag = tags.find(item => item.includes('property="' + name + '"'));
      return tag && decode(tag.match(/\bcontent="([^"]*)"/)?.[1] ?? '');
    };
    return content('og:url') === url && [title, title + ' - 小红书'].includes(content('og:title'));
  } catch {
    return false;
  }
}

async function run(operation, directory, taskRoot, digest, account, schedule) {
  const load = name => import(pathToFileURL(path.join(directory, name)).href);
  const editor = await load('web-preview.mjs');
  if (operation === 'research') {
    return chromeTargetScope.run({ ...chromeTargetScope.getStore(), commandTimeoutMs: 7000 }, async () =>
      collectXhsResearch(await editor.connectChrome(), JSON.parse(taskRoot)));
  }
  if (operation === 'analytics') {
    return collectCreatorAnalytics(await editor.connectChrome(), account, JSON.parse(taskRoot));
  }
  const { openProject, readJson, requireThat, validateProject } = await load('project.mjs');
  const publishing = await load('schedule-submit.mjs');
  if (operation === 'withdraw') {
    const attempt = readJson(path.join(taskRoot, 'program-schedule-submit-attempt.json'));
    publishing.requireMatchingAttempt(attempt, path.basename(taskRoot), digest, account, schedule);
    requireThat(attempt.platformConfirmed === true && /^[a-f0-9]{24}$/i.test(attempt.noteId ?? ''), '没有有效的原定时作品 ID');
    const { shim, cdp } = await editor.connectChrome();
    try {
      for (let i = 0; i < 2; i++) {
        const tab = await shim.chrome.tabs.create({ url: manager, active: true });
        try {
          const snapshot = await collectManager(cdp, tab.id, account);
          requireThat(!snapshot.rows.some(row => row.id === attempt.noteId), '原笔记仍在创作中心，档期保持占用');
        } finally {
          await shim.chrome.tabs.remove(tab.id).catch(() => {});
        }
      }
      return { state: 'withdrawn', noteId: attempt.noteId, evidence: 'creator-manager-full-absence-twice', verifiedAt: new Date().toISOString() };
    } finally {
      shim.closeConnection();
    }
  }
  const project = openProject(taskRoot);
  const candidate = validateProject(project);
  requireThat(candidate.digest === digest, '稿件摘要变化，请核对原记录');
  if (operation === 'preview') {
    const targetId = await prepareXhsEditor(editor, project, candidate, digest, account);
    const state = await withXhsEditor(targetId, () => editor.previewSchedule(project, candidate, digest, account, schedule));
    requireThat(state.schedulePreview?.requested === schedule && state.imageOrderVerified === true, '未能确认图序或定时时间');
    return { state: 'editor_verified' };
  }
  if (operation === 'submit') {
    const targetId = originalXhsEditor(project) ?? await findExistingXhsEditor(editor, candidate, account);
    await withXhsEditor(targetId, () => publishing.submitSchedule(project, candidate, digest, account, schedule,
      { strictDedupe: true, keepManagerOpen: false }));
    const attempt = readJson(project.scheduleAttemptFile);
    requireThat(attempt.platformConfirmed === true, '平台定时结果待核对');
    return { state: 'scheduled', noteId: attempt.noteId, verifiedAt: attempt.checkedAt };
  }
  requireThat(operation === 'verify' && fs.existsSync(project.scheduleAttemptFile), '没有可供核对的原始提交记录');
  const attempt = readJson(project.scheduleAttemptFile);
  publishing.requireMatchingAttempt(attempt, project.id, digest, account, schedule);
  const published = Date.parse(schedule) <= Date.now() && await publishing.inspectPublished(project, candidate, attempt);
  if (published) {
    const publicVerified = await confirmPublicPage(published);
    return { state: publicVerified ? 'published' : 'creator_published', ...published,
      evidence: publicVerified ? 'creator-list-and-public-page' : 'creator-published-list', verifiedAt: new Date().toISOString() };
  }
  // Reconciliation only reads the original attempt. It never calls submit or resume.
  const { shim, cdp } = await editor.connectChrome();
  let tab;
  try {
    tab = await shim.chrome.tabs.create({ url: 'https://creator.xiaohongshu.com/new/note-manager', active: true });
    const rows = await publishing.readAllRows(cdp, tab.id, account, candidate.title,
      { requireComplete: false, noteId: attempt.noteId });
    if (publishing.isRejectedSchedule(rows)) {
      const { noteId, title } = rows[0];
      const detail = await collectModerationDetail(cdp, tab.id, account, { noteId, title: title || candidate.title });
      return { state: 'review_rejected', noteId, moderationDetail: locateModerationText(detail, candidate) };
    }
    if (publishing.isConfirmedSchedule(rows, attempt.displayed)) return { state: 'scheduled', noteId: rows[0].noteId };
    return { state: 'submitted_unconfirmed' };
  } finally {
    if (tab) await shim.chrome.tabs.remove(tab.id).catch(() => {});
    shim.closeConnection();
  }
}

try {
  const [operation, directory, taskRoot, digest, account, schedule, profile, journal, expectedPid] = process.argv.slice(2);
  const verifyBrowser = () => {
    if (verifyXhsChromeOwner(profile) !== Number(expectedPid)) throw Error('小红书专用 Chrome 已更换');
  };
  verifyBrowser();
  const result = await chromeTargetScope.run({
    commandTimeoutMs: 10_000, closeByTarget: true, verifyBrowser,
    onCreate: (id, url) => rememberXhsTab(journal, id, url),
  }, () => run(operation, directory, taskRoot, digest, account, schedule));
  process.stdout.write(JSON.stringify(result));
} catch (error) {
  process.stdout.write(JSON.stringify({ error: error.message, rejected: error.code === 'XHS_NOTE_REJECTED' }));
}
