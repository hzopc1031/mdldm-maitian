import fs from 'node:fs';
import { chromeTargetScope } from './chrome-target-scope.mjs';

const editorUrl = /^https:\/\/creator\.xiaohongshu\.com\/publish\/publish(?:\?|$)/;
const targetIdPattern = /^[a-f0-9]{32}$/i;
const chrome = '127.0.0.1:9333';
const scheduleSwitch = 'document.querySelector(".post-time-switch-container .d-switch-simulator")';

// A tab may be suspended or waiting for a dialog. Inspect it without activating it,
// enabling Page events, or sending input, and close the inspection socket on timeout.
function inspectTarget(targetId, inspect, timeoutMs = 2500) {
  const socket = new WebSocket(`ws://${chrome}/devtools/page/${targetId}`);
  let next = 0;
  let timer;
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('编辑页回读中断'));
    timer = setTimeout(() => reject(new Error('编辑页回读超时')), timeoutMs);
    socket.addEventListener('error', fail);
    socket.addEventListener('close', fail);
    const evaluate = (_tab, expression) => new Promise((done, error) => {
      const id = ++next;
      const receive = ({ data }) => {
        const reply = JSON.parse(data);
        if (reply.id !== id) return;
        socket.removeEventListener('message', receive);
        if (reply.error || reply.result.exceptionDetails) error(new Error('编辑页回读失败'));
        else done(reply.result.result.value);
      };
      socket.addEventListener('message', receive);
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate',
        params: { expression, returnByValue: true, awaitPromise: true } }));
    });
    socket.addEventListener('open', () => inspect(evaluate).then(resolve, reject), { once: true });
  }).finally(() => { clearTimeout(timer); socket.close(); });
}

async function listTargets() {
  const response = await fetch(`http://${chrome}/json/list`, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error('无法读取小红书专用 Chrome 的编辑页');
  return response.json();
}

export async function findExistingXhsEditor(editor, candidate, account, {
  list = listTargets, inspect = inspectTarget, allowMissing = false,
} = {}) {
  const targets = (await list()).filter(t => t.type === 'page' && targetIdPattern.test(t.id) && editorUrl.test(t.url));
  const probes = await Promise.allSettled(targets.map(async ({ id }) => {
    try {
      await inspect(id, evaluate => editor.findApprovedEditor({ adoptTargets: async () => [1] },
        { evaluate }, candidate, account));
      return id;
    } catch (error) {
      if (error.name === 'XhsReviewError') return null;
      throw error;
    }
  }));
  const matches = probes.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
  if (matches.length > 1) throw new Error('多个编辑页与原稿匹配，请保留一个原编辑页后续办');
  if (!matches.length) {
    if (allowMissing) return null;
    const unavailable = probes.filter(result => result.status === 'rejected').length;
    throw new Error(`未找到账号及内容匹配的原编辑页${unavailable ? `（${unavailable} 个编辑页未响应）` : ''}，请检查 9333 窗口`);
  }
  return matches[0];
}

export async function prepareXhsEditor(editor, project, candidate, digest, account, list = listTargets) {
  const scope = chromeTargetScope.getStore();
  let createdTarget;
  const uploadOrReuse = () => chromeTargetScope.run({ ...scope, onCreate: (id, url) => {
    scope?.onCreate?.(id, url);
    if (editorUrl.test(url)) createdTarget = id;
  } }, () => editor.previewWeb(project, candidate, digest, account));
  let prepared = await uploadOrReuse();
  let targetId = createdTarget;
  if (prepared.alreadyPrepared) {
    const bound = originalXhsEditor(project);
    const targets = await list();
    const closed = bound && !targets.some(tab => tab.id === bound);
    targetId = bound && !closed ? bound :
      await findExistingXhsEditor(editor, candidate, account, { list: async () => targets, allowMissing: closed });
    if (!targetId && closed) {
      // The prior browser target is gone. Rebuild only a preview, from the frozen draft.
      if (fs.existsSync(project.scheduleAttemptFile)) throw new Error('原稿已存在提交记录，请沿原稿核对');
      project.setState('待上传', { mode: 'web-preview', digest, account, scheduled: false, submitClicked: false });
      prepared = await uploadOrReuse();
      targetId = createdTarget;
    }
  }
  if (!targetIdPattern.test(targetId)) throw new Error('图文已预览，但没有收到原编辑页编号');

  const { phase, updatedAt, id, ownedEditorTargetId, ...details } = project.readState();
  project.setState(phase, { ...details, editorTargetId: targetId,
    ownedEditorTargetId: targetId === createdTarget || targetId === ownedEditorTargetId ? targetId : undefined });
  await withXhsEditor(targetId, async () => {
    const { shim, cdp } = await editor.connectChrome();
    try {
      const tab = await editor.findApprovedEditor(shim, cdp, candidate, account);
      if (prepared.alreadyPrepared) await editor.verifyEditorImages(cdp, tab, candidate);
      await shim.chrome.tabs.update(tab, { active: true });
      await cdp.evaluate(tab, `${scheduleSwitch}?.scrollIntoView({ block: "center", behavior: "instant" })`);
      const ready = await cdp.waitFor(tab, `(() => {
        const toggle = ${scheduleSwitch};
        const rect = toggle?.getBoundingClientRect();
        return Boolean(rect?.width && rect.height && toggle.contains(
          document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)));
      })()`, 3500, 150);
      if (!ready) throw new Error('定时开关还未显示在可操作位置，请核对原编辑页');
    } finally {
      shim.closeConnection();
    }
  });
  return targetId;
}

export function withXhsEditor(targetId, action) {
  return chromeTargetScope.run({ ...chromeTargetScope.getStore(), targetId, commandTimeoutMs: 10_000 }, action);
}

export function originalXhsEditor(project) {
  const { editorTargetId } = project.readState();
  return targetIdPattern.test(editorTargetId) ? editorTargetId : null;
}
