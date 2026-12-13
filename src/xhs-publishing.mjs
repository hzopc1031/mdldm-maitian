import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createXhsBrowser } from './xhs-browser.mjs';
import { promisify } from 'node:util';
import { createXhsAnalyticsCache } from './xhs-analytics-cache.mjs';
import { createXhsResearchCache } from './xhs-research-cache.mjs';
import { closeXhsOwnedTabs, xhsCleanupTargets } from './xhs-tab-lifecycle.mjs';

const worker = fileURLToPath(new URL('./xhs-publishing-worker.mjs', import.meta.url));
const route = '/api/xhs/publishing';
const slots = ['12:00', '19:00', '21:30'];
const publishingResults = {
  preview: ['editor_verified'],
  submit: ['scheduled'],
  verify: ['scheduled', 'review_rejected', 'creator_published', 'published', 'submitted_unconfirmed'],
  withdraw: ['withdrawn'],
};
const publishingActions = ['check', ...Object.keys(publishingResults), 'discard'];
const validId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{2,79}$/.test(value);
const fail = (message, status = 400) => { throw Object.assign(Error(message), { status }); };
const assert = (condition, message, status) => { if (!condition) fail(message, status); };
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const nowIso = () => new Date().toISOString();

function localWorkflow(settings) {
  if (!settings?.enabled) return null;
  const { directory, publisherDirectory, legacyTasks, chromeProfile, account } = settings;
  if (![directory, publisherDirectory, legacyTasks, chromeProfile].every(value =>
    typeof value === 'string' && path.isAbsolute(value)) ||
    typeof account !== 'string' || !account.trim() || account !== account.trim() ||
    !path.resolve(chromeProfile).includes('/chrome-profile') ||
    path.resolve(chromeProfile).includes('/Library/Application Support/Google/Chrome')) return null;
  if (![path.join(directory, 'project.mjs'), path.join(directory, 'web-preview.mjs'),
    path.join(directory, 'schedule-submit.mjs'), path.join(publisherDirectory, 'lib/cdp.js'),
    path.join(legacyTasks, '.autopublish', 'records.json')].every(file => fs.existsSync(file))) return null;
  return { directory, publisherDirectory, legacyTasks, chromeProfile, account };
}

function scheduledTime(value) {
  assert(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:00\+08:00$/.test(value),
    '请使用精确到分钟的北京时间 ISO +08:00');
  const instant = Date.parse(value);
  assert(Number.isFinite(instant) && instant > Date.now() &&
    new Date(instant + 28_800_000).toISOString().slice(0, 19) + '+08:00' === value,
    '须使用有效且尚未到点的北京时间');
  return value;
}

function actor(input, action) {
  assert(typeof input?.sessionId === 'string' && input.sessionId.trim() &&
    input.sessionId.length <= 160 && !/[\x00-\x1f\x7f]/.test(input.sessionId), '请提供实际会话标识');
  assert(input.runtime === undefined || input.runtime === 'gemini' ||
    (input.runtime === 'codex' && ['preview', 'verify'].includes(action)), '请提供此操作的实际运行方');
  return { runtime: input.runtime ?? 'gemini', sessionId: input.sessionId.trim() };
}

function receipt(value) {
  const noteId = typeof value.noteId === 'string' && /^[a-f0-9]{24}$/i.test(value.noteId) ? value.noteId : undefined;
  if (['creator_published', 'published'].includes(value.state)) {
    assert(noteId && value.url === 'https://www.xiaohongshu.com/explore/' + noteId &&
      typeof value.publishedAt === 'string' && Date.parse(value.publishedAt) <= Date.now(), '已发布回执缺少有效作品 ID、链接或时间');
  }
  return Object.fromEntries(Object.entries({ state: value.state, noteId, url: value.url,
    publishedAt: value.publishedAt, evidence: value.evidence, verifiedAt: value.verifiedAt,
    moderationDetail: value.state === 'review_rejected' && noteId && value.moderationDetail?.noteId === noteId
      ? value.moderationDetail : undefined })
    .filter(([, item]) => item !== undefined));
}

export function shouldKeepXhsBrowser(operation, result) {
  return (operation === 'preview' && result?.state === 'editor_verified') ||
    (operation === 'submit' && result?.state !== 'scheduled');
}

export function createXhsPublishing({ db, home, root, settings, browserRun, redactor }) {
  const config = localWorkflow(settings);
  if (!config) return {
    busy: () => false, active: false,
    read: () => ({ enabled: false, timezone: 'Asia/Shanghai', slots }),
    start: () => fail('18787 小红书本机适配尚未启用', 503),
    analytics: () => fail('18787 小红书本机适配尚未启用', 503),
    research: () => fail('18787 小红书本机适配尚未启用', 503),
  };
  const workspace = path.join(home, 'data', 'xhs-publishing');
  fs.mkdirSync(workspace, { recursive: true, mode: 0o700 });
  const browser = createXhsBrowser(config.chromeProfile, workspace);
  const chromeConfig = path.join(workspace, 'chrome.local.json');
  fs.writeFileSync(chromeConfig, JSON.stringify({ chromePort: 9333, chromeProfile: config.chromeProfile }), { mode: 0o600 });
  const legacyFile = path.join(config.legacyTasks, '.autopublish', 'records.json');
  const load = () => import(pathToFileURL(path.join(config.directory, 'project.mjs')).href);

  db.exec('CREATE TABLE IF NOT EXISTS xhs_publishing (id TEXT PRIMARY KEY, record TEXT NOT NULL)');
  const getRow = db.prepare('SELECT record FROM xhs_publishing WHERE id=?');
  const allRows = db.prepare('SELECT record FROM xhs_publishing');
  const saveRow = db.prepare('INSERT INTO xhs_publishing VALUES (?,?) ON CONFLICT(id) DO UPDATE SET record=excluded.record');
  const saved = id => JSON.parse(getRow.get(id)?.record ?? 'null');
  const records = () => allRows.all().map(row => JSON.parse(row.record));
  const save = record => { saveRow.run(record.id, JSON.stringify(record)); return record; };

  function legacy() {
    return Object.values(read(legacyFile)).filter(row => row?.account === config.account && validId(row.id))
      .map(row => ({
        id: row.id, title: row.title, scheduledFor: row.schedule, account: row.account,
        state: ({ 已发布: 'published', 已定时: 'scheduled', 审核未通过: 'review_rejected' })[row.status] ?? 'submitted_unconfirmed',
        source: 'legacy', url: typeof row.url === 'string' && /^https:\/\/www\.xiaohongshu\.com\/explore\/[a-f0-9]{24}$/i.test(row.url) ? row.url : undefined,
        publishedAt: row.publishedAt, ...(saved('legacy:' + row.id) ?? {}), id: row.id,
      }));
  }

  // A restart never converts an interrupted submission into another click.
  for (const record of records().filter(item => item.running)) {
    const operation = record.running;
    save({ ...record, running: null, state: operation === 'submit' ? 'submitted_unconfirmed' :
      operation === 'preview' ? 'checked' : record.state,
      error: '服务重启，操作结果待核对' });
  }

  async function cleanup(session, journal, taskRoot, operation, result) {
    try {
      const targets = xhsCleanupTargets(journal, taskRoot, operation, result);
      const { remaining } = await closeXhsOwnedTabs(config.chromeProfile, targets, {
        verifyOwner: () => browser.check(session.pid),
        waitForEditor: operation === 'submit' && result?.state === 'scheduled',
      });
      if (remaining.length) console.warn(`[xhs/标签] ${operation} 有 ${remaining.length} 个自有标签尚未关闭`);
    } catch (error) {
      console.warn(`[xhs/标签] ${operation} 清理失败：${redactor?.(error.message) ?? error.message}`);
    }
  }

  const run = browserRun ?? (async (operation, record, taskRoot, digest, prepared) => {
    const { execFile } = await import('node:child_process');
    const scratch = fs.mkdtempSync(path.join(workspace, '.chrome-'));
    const journal = path.join(scratch, 'targets.jsonl');
    let result, session;
    try {
      session = prepared ?? await browser.acquire();
      const { stdout } = await promisify(execFile)(process.execPath,
        [worker, operation, config.directory, taskRoot, digest, record.account, record.scheduledFor, config.chromeProfile, journal, String(session.pid)],
        { cwd: root, timeout: 150_000, maxBuffer: 1_048_576, env: {
          ...process.env, MAITIAN_HUB_DIR: root, MAITIAN_PUBLISHER_DIR: config.publisherDirectory, MAITIAN_CONFIG: chromeConfig,
        } });
      result = JSON.parse(stdout);
      return result;
    } finally {
      if (session) {
        await cleanup(session, journal, taskRoot, operation, result);
        // Leave preview and uncertain submission windows intact. Other operations
        // can only quit a browser with zero remaining page targets.
        if (!shouldKeepXhsBrowser(operation, result)) await browser.release(session);
      }
      try { fs.rmSync(scratch, { recursive: true, force: true }); }
      catch { console.warn('[xhs/标签] 无法移除本地临时记录'); }
    }
  });

  function readStatus(id) {
    const old = legacy();
    if (id) {
      const record = saved(id) ?? old.find(row => row.id === id);
      assert(record && !id.startsWith('legacy:'), '找不到小红书稿件', 404);
      return { record };
    }
    const list = [...records().filter(record => record.source !== 'legacy'), ...old];
    return { enabled: true, account: config.account, route, timezone: 'Asia/Shanghai', slots,
      actions: publishingActions, customScheduledTime: true, requirements: '新稿使用 1–9 张按序 PNG',
      records: list.sort((a, b) => (b.scheduledFor ?? '').localeCompare(a.scheduledFor ?? '')) };
  }

  async function check(input, submittedBy) {
    const { id, title, body, topics = [], images, sources } = input;
    const scheduledFor = scheduledTime(input.scheduledFor);
    assert(Array.isArray(images) && images.length >= 1 && images.length <= 9, '须提供 1–9 张按顺序排列的 PNG 本机路径');
    assert(Array.isArray(sources) && sources.length >= 1 && sources.length <= 12, '须提供 1–12 条可核对来源');
    const api = await load();
    const stage = fs.mkdtempSync(path.join(workspace, '.staging-'));
    const taskRoot = path.join(stage, id);
    try {
      api.createProject(taskRoot);
      let imageBytes = 0;
      const names = images.map((file, index) => {
        assert(typeof file === 'string' && path.isAbsolute(file) && /\.png$/i.test(file), '图片须为本机 PNG 绝对路径');
        const info = fs.statSync(file);
        imageBytes += info.size;
        assert(info.isFile() && info.size > 0 && info.size <= 32_000_000 && imageBytes <= 64_000_000, '图片大小或类型不合要求');
        const name = api.imageName(index);
        fs.copyFileSync(file, path.join(taskRoot, name));
        return name;
      });
      const frozenSources = sources.map(({ title, evidence, url, text }, index) => {
        if (url !== undefined) return { kind: 'url', title, evidence, url };
        assert(typeof text === 'string' && text.trim(), '本地来源须在 text 中提交可核对内容');
        const file = 'source-' + (index + 1) + '.txt';
        fs.writeFileSync(path.join(taskRoot, file), text, { mode: 0o600 });
        return { kind: 'local', title, evidence, path: file };
      });
      const project = api.openProject(taskRoot);
      api.writeJson(project.draftFile, { version: 1, id, title, body, topics, images: names,
        sources: frozenSources, scheduledFor: null });
      const checked = api.validateProject(project);
      const existing = saved(id);
      if (existing) {
        assert(existing.digest === checked.digest && existing.scheduledFor === scheduledFor, '原稿或排期已改变，请保留原记录', 409);
        return existing;
      }
      assert(!legacy().some(row => row.id === id), '这是旧稿 ID，请查询原记录', 409);
      const frozen = path.join(workspace, id);
      fs.renameSync(taskRoot, frozen);
      try {
        return save({ id, title, scheduledFor, digest: checked.digest, account: config.account, source: 'workbench',
          state: 'checked', actor: submittedBy, updatedAt: nowIso() });
      } catch (error) {
        fs.renameSync(frozen, taskRoot);
        throw error;
      }
    } finally {
      fs.rmSync(stage, { recursive: true, force: true });
    }
  }

  let running = false;
  const research = createXhsResearchCache({ redactor, canRefresh: () => !running && !analytics.busy(),
    collect: opts => run('research', { account: config.account, scheduledFor: '' }, JSON.stringify(opts), '') });
  const analytics = createXhsAnalyticsCache({
    workspace, account: config.account, redactor, canRefresh: () => !running && !research.busy(),
    collect: opts => run('analytics', { account: config.account, scheduledFor: '' }, JSON.stringify(opts), ''),
    moderationDraft: async noteId => {
      const matching = records().filter(r => r.source === 'workbench' && r.account === config.account && r.noteId === noteId);
      if (matching.length !== 1 || !validId(matching[0].id)) return null;
      try {
        const { openProject, validateProject } = await load();
        const draft = validateProject(openProject(path.join(workspace, matching[0].id)));
        return draft.digest === matching[0].digest ? draft : null;
      } catch { return null; }
    },
    getPublished: () => [...records().filter(r => r.source !== 'legacy'), ...legacy()]
      .filter(r => r.account === config.account && ['published','creator_published','review_rejected','scheduled'].includes(r.state))
      .map(r => {
        if (r.noteId || !r.source) return r;
        const urlId = r.url?.match(/^https:\/\/www\.xiaohongshu\.com\/explore\/([a-f0-9]{24})$/i)?.[1];
        if (urlId) return { ...r, noteId: urlId };
        if (r.source === 'legacy' && validId(r.id)) {
          try {
            const attempt = read(path.join(config.legacyTasks, r.id, 'program-schedule-submit-attempt.json'));
            if (attempt.account === r.account && /^[a-f0-9]{24}$/i.test(attempt.noteId ?? '')) return { ...r, noteId: attempt.noteId };
          } catch {}
        }
        return r;
      }),
  });
  async function start(input) {
    assert(input && validId(input.id) && publishingActions.includes(input.action),
      '请提供有效稿件 ID 和动作');
    assert(!running && !analytics.busy() && !research.busy(), '小红书另有操作正在运行', 409);
    const submittedBy = actor(input.actor, input.action);
    if (input.action === 'check') return check(input, submittedBy);
    const id = input.id;
    const old = legacy();
    const record = saved(id) ?? old.find(row => row.id === id);
    assert(record, '找不到小红书原稿', 404);
    const legacyRecord = record.source === 'legacy';
    assert(!legacyRecord || ['verify', 'withdraw'].includes(input.action), '旧稿只能核对原有回执', 409);
    const dbId = legacyRecord ? 'legacy:' + id : id;
    const taskRoot = path.join(legacyRecord ? config.legacyTasks : workspace, id);
    const attemptFile = path.join(taskRoot, 'program-schedule-submit-attempt.json');
    if (!legacyRecord) assert(input.digest && input.digest === record.digest, '请使用检查通过的原稿摘要');
    if (input.action === 'discard') {
      assert(!record.running && ['editor_verified', 'preview_discarded'].includes(record.state),
        '只能释放未提交的预览占位', 409);
      const operations = record.operations ?? [];
      assert(!fs.existsSync(attemptFile) && !record.noteId && !record.url && !record.publishedAt &&
        !operations.some(operation => operation.action === 'submit'), '原稿已有提交或平台回执记录，不能释放预览占位', 409);
      const state = 'preview_discarded';
      const at = nowIso();
      const discarded = record.state === state ? record : save({ ...record, state, error: null, updatedAt: at, operations: [
        ...operations, { action: 'discard', actor: submittedBy, state, startedAt: at, finishedAt: at },
      ] });
      if (!browserRun) {
        running = true;
        try {
          const session = await browser.acquire({ editor: true });
          await cleanup(session, null, taskRoot, 'discard');
          await browser.release(session);
        } catch (error) {
          console.warn('[xhs/标签] 预览已释放，原窗口未处理：' + error.message);
        } finally { running = false; }
      }
      return discarded;
    }
    if (input.action === 'preview' || input.action === 'submit') {
      scheduledTime(record.scheduledFor);
      assert(!old.some(row => row.scheduledFor === record.scheduledFor && !['review_rejected', 'withdrawn'].includes(row.state)) &&
        !records().some(row => row.id !== id && row.scheduledFor === record.scheduledFor &&
          (row.running === 'submit' || ['editor_verified', 'scheduled', 'creator_published', 'published', 'submitted_unconfirmed'].includes(row.state))),
      '同账号的这档已有稿件或提交回执，请先核对原记录', 409);
      assert(!fs.existsSync(attemptFile), '原稿已有提交记录，只能核对', 409);
    }
    if (input.action === 'preview') assert(['checked', 'editor_verified', 'preview_discarded'].includes(record.state),
      '只有通过检查的稿件可进入编辑器', 409);
    if (input.action === 'submit') {
      assert(record.state === 'editor_verified', '须先在编辑器核对图文和时间', 409);
    }
    if (input.action === 'submit' || input.action === 'withdraw') {
      assert(typeof input.authorizationRef === 'string' && input.authorizationRef.trim() &&
        input.authorizationRef.length <= 240 && !/[\x00-\x1f\x7f]/.test(input.authorizationRef), '请提供本篇、账号和时间的用户授权引用');
    }
    if (input.action === 'withdraw') {
      if (record.state === 'withdrawn') return record;
      assert(['scheduled', 'submitted_unconfirmed'].includes(record.state) && fs.existsSync(attemptFile), '只能核对已确认定时且有原提交回执的笔记', 409);
    }
    if (input.action === 'verify') {
      if (record.state === 'withdrawn') return record;
      assert(fs.existsSync(attemptFile), '没有可供核对的原始提交文件', 409);
      if (record.state === 'published' && record.url && record.publishedAt) return record;
    }
    const attempt = legacyRecord || input.action === 'withdraw' ? read(attemptFile) : null;
    const digest = legacyRecord ? attempt.digest : record.digest;
    if (input.action === 'withdraw') {
      assert(attempt.platformConfirmed === true && attempt.id === id && attempt.account === record.account &&
        attempt.requested === record.scheduledFor && attempt.digest === digest &&
        typeof attempt.noteId === 'string' && /^[a-f0-9]{24}$/i.test(attempt.noteId) &&
        (!record.noteId || record.noteId === attempt.noteId), '原定时回执缺少匹配的账号、时间或作品 ID', 409);
    }
    assert(typeof digest === 'string' && /^[a-f0-9]{64}$/i.test(digest), '原始提交记录缺少稿件摘要');
    // A missing editor is recoverable by preview. Never mark a submission
    // attempt or cold-start an empty editor in place of the reviewed original.
    let prepared;
    if (input.action === 'submit' && !browserRun) {
      running = true;
      try { prepared = await browser.requireEditor(taskRoot); }
      catch (error) { fail(error.message, 409); }
      finally { running = false; }
    }
    const operation = { action: input.action, actor: submittedBy, startedAt: nowIso(),
      ...(['submit', 'withdraw'].includes(input.action) ? { authorizationRef: input.authorizationRef.trim() } : {}) };
    const started = { ...record, id: dbId, running: input.action, error: null, updatedAt: nowIso(),
      operations: [...(record.operations ?? []), operation] };
    save(started);
    running = true;
    void (async () => {
      let result, error;
      try {
        result = await run(input.action, record, taskRoot, digest, prepared);
        if (result.error) throw Error(result.error);
        assert(publishingResults[input.action].includes(result.state), '工作进程回执无法确认');
        if (input.action === 'withdraw') {
          assert(result.noteId === attempt.noteId && result.evidence === 'creator-manager-full-absence-twice' &&
            Number.isFinite(Date.parse(result.verifiedAt)), '缺少原作品的完整撤回核对证据');
        }
      } catch (cause) {
        error = cause.killed ? '小红书回读超时，请核对原任务和窗口' : String(cause.message).slice(0, 450);
      }
      try {
        const entry = !error ? receipt(result) : {};
        const status = entry.state === 'submitted_unconfirmed' && ['scheduled','creator_published'].includes(record.state)
          ? record.state : entry.state;
        const state = status ?? (result?.rejected ? 'review_rejected' :
          input.action === 'submit' ? 'submitted_unconfirmed' : input.action === 'preview' ? 'checked' : record.state);
        const { moderationDetail: previousDetail, ...details } = started;
        const matchingDetail = (entry.noteId ?? record.noteId) === previousDetail?.noteId ? previousDetail : null;
        const moderation = state === 'review_rejected' ? { moderationDetail: entry.moderationDetail ?? matchingDetail ?? null } : {};
        save({ ...details, ...entry, ...moderation, state, error, running: null, updatedAt: nowIso(),
          operations: [...(record.operations ?? []), { ...operation, state, finishedAt: nowIso() }] });
      } catch {
        save({ ...started, state: input.action === 'submit' ? 'submitted_unconfirmed' :
          input.action === 'preview' ? 'checked' : record.state,
          error: '回执校验失败，保留原记录', running: null, updatedAt: nowIso() });
      } finally {
        running = false;
      }
    })();
    return { ...started, id };
  }
  return { active: true, busy: () => running || analytics.busy() || research.busy(), read: readStatus, start,
    analytics: analytics.read, research: research.read };
}

const labels = {
  checked: '本地检查通过', editor_verified: '编辑器已核对待提交', scheduled: '平台已定时',
  preview_discarded: '预览占位已释放',
  submitted_unconfirmed: '提交结果待核对', review_rejected: '审核未通过', withdrawn: '已撤回',
  creator_published: '后台已发布，公开页待核对', published: '已发布',
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

export function xhsPublishingPage(info) {
  const rows = (info.records ?? []).map(row => `<tr><td>${esc(row.scheduledFor?.replace('T',' ').slice(0,16))}</td>
  <td>${esc(row.title)}<small>${esc(row.id)}</small></td><td>${esc(row.running ? '处理中' : labels[row.state] ?? row.state)}
  ${row.url ? `<small><a href="${esc(row.url)}" rel="noreferrer">笔记链接</a></small>` : ''}
  ${row.error ? `<small>${esc(row.error)}</small>` : ''}</td><td>${row.source === 'legacy' ? '既有回执' : '新版麦田'}</td></tr>`).join('');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>小红书定时与回执</title>
  <style>body{font:16px/1.6 system-ui,sans-serif;color:#232923;background:#f8f6ef;margin:0}main{max-width:960px;margin:auto;padding:28px 16px}
  a{color:#375f4b}h1{line-height:1.2}table{width:100%;border-collapse:collapse;background:#fff}td,th{text-align:left;padding:12px;border-bottom:1px solid #d9decf;vertical-align:top}
  small{display:block;color:#555;overflow-wrap:anywhere}@media(max-width:520px){td,th{padding:8px;font-size:13px}main{padding:16px 8px}}</style>
  <main><a href="/p#/prepare">返回发布页</a><h1>小红书定时与回执</h1>
  <p>${info.enabled ? esc(info.account)+' · 北京时间 12:00、19:00、21:30' : '小红书本机流程尚未启用'}</p>
  ${rows ? '<table><thead><tr><th>计划时间</th><th>笔记</th><th>状态</th><th>来源</th></tr></thead><tbody>'+rows+'</tbody></table>' : ''}
  </main></html>`;
}
