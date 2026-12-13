import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const base = 'http://127.0.0.1:9333';
const creator = 'https://creator.xiaohongshu.com';
const publicSite = 'https://www.xiaohongshu.com';
const editorPath = '/publish/publish';
const creatorRead = new Set(['/new/home', '/new/note-manager', '/statistics/data-analysis', '/statistics/fans-data']);
const publicRead = /^\/(?:search_result(?:\/[a-f0-9]{24})?|explore\/[a-f0-9]{24}|discovery\/item\/[a-f0-9]{24})$/i;
const validTarget = id => typeof id === 'string' && /^[a-f0-9]{32}$/i.test(id);

export function verifyXhsChromeOwner(profile, port = 9333) {
  const rows = execFileSync('/usr/sbin/lsof', ['-nP', '-iTCP:' + port, '-sTCP:LISTEN', '-Fpnc'],
    { encoding: 'utf8', timeout: 4000 }).trim().split('\n');
  const owners = rows.filter(line => /^p\d+$/.test(line));
  if (owners.length !== 1 || rows.filter(line => line.startsWith('n')).join() !== 'n127.0.0.1:' + port) {
    throw Error('9333 必须由小红书专用 Chrome 在本机监听');
  }
  const [binary, command] = ['comm=', 'command='].map(field => execFileSync('/bin/ps',
    ['-ww', '-p', owners[0].slice(1), '-o', field], { encoding: 'utf8', timeout: 4000 }).trim());
  if (binary !== '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ||
      !(command + ' --').includes(' --user-data-dir=' + profile + ' --') ||
      !(command + ' ').includes(' --remote-debugging-port=' + port + ' ') ||
      (command.match(/ --user-data-dir=/g) ?? []).length !== 1 ||
      (command.match(/ --remote-debugging-port=/g) ?? []).length !== 1) {
    throw Error('专用 Chrome 与小红书资料目录或端口不符');
  }
  return Number(owners[0].slice(1));
}

export function xhsTabKind(url) {
  if (!URL.canParse(url)) return null;
  const { origin, pathname } = new URL(url);
  if (origin === creator && pathname === editorPath) return 'editor';
  return (origin === creator && creatorRead.has(pathname) || origin === publicSite && publicRead.test(pathname))
    ? 'temporary' : null;
}

export function rememberXhsTab(journal, id, url) {
  const kind = xhsTabKind(url);
  if (journal && validTarget(id) && kind) fs.appendFileSync(journal, JSON.stringify({ id, kind }) + '\n', { mode: 0o600 });
}

export function xhsCleanupTargets(journal, taskRoot, operation, result) {
  const targets = new Map();
  if (journal && fs.existsSync(journal)) {
    for (const line of fs.readFileSync(journal, 'utf8').trim().split('\n').filter(Boolean)) {
      try {
        const { id, kind } = JSON.parse(line);
        if (validTarget(id) && ['temporary', 'editor'].includes(kind)) targets.set(id, kind);
      } catch { /* A killed process may have written only part of the last line. */ }
    }
  }
  let owned;
  if (['preview', 'submit', 'discard'].includes(operation)) {
    try {
      const state = JSON.parse(fs.readFileSync(path.join(taskRoot, 'state.json'), 'utf8'));
      if (validTarget(state.ownedEditorTargetId) && state.editorTargetId === state.ownedEditorTargetId) owned = state.ownedEditorTargetId;
    } catch { /* Existing and externally prepared editors have no ownership evidence. */ }
  }
  if (operation === 'preview') {
    // Once the original editor has been recorded, preserve it for resuming preview or submission.
    targets.delete(owned);
  } else if (owned && (operation === 'discard' || operation === 'submit' && result?.state === 'scheduled')) {
    targets.set(owned, 'editor');
  }
  return [...targets].map(([id, kind]) => ({ id, kind }));
}

function closable(url, kind) {
  if (!url || url === 'about:blank') return true;
  if (!URL.canParse(url)) return false;
  const { origin, pathname } = new URL(url);
  if (kind === 'editor') return origin === creator && [editorPath, '/new/home', '/new/note-manager'].includes(pathname);
  return xhsTabKind(url) === 'temporary' || pathname === '/login' && [creator, publicSite].includes(origin);
}

const fetchDevtools = route => fetch(base + route, { signal: AbortSignal.timeout(2500) });

export async function closeXhsOwnedTabs(profile, targets, {
  verifyOwner = verifyXhsChromeOwner, request = fetchDevtools, waitForEditor = false,
} = {}) {
  if (!targets.length) return { remaining: [] };
  verifyOwner(profile);
  const list = async () => {
    const response = await request('/json/list');
    if (!response.ok) throw Error('专用 Chrome 无法枚举标签');
    return new Map((await response.json()).filter(tab => tab.type === 'page').map(tab => [tab.id, tab.url]));
  };
  let before = await list();
  // After a confirmed schedule the editor can briefly be on a success page.
  // Wait for the same owned target to return to an allowed URL, never broaden the allowlist.
  const editor = waitForEditor && targets.find(t => t.kind === 'editor' && validTarget(t.id));
  if (editor) {
    for (const delay of [250, 500, 1000, 1500, 2000]) {
      const url = before.get(editor.id);
      if (!url || closable(url, 'editor') || !url.startsWith(creator + '/')) break;
      await wait(delay);
      before = await list();
    }
  }
  const closing = targets.filter(({ id, kind }) =>
    validTarget(id) && before.has(id) && closable(before.get(id), kind));
  if (!closing.length) return { remaining: targets.filter(({ id }) => before.has(id)) };
  // Closing at the browser level works even when the tab cannot answer Page or Runtime commands.
  if (waitForEditor) verifyOwner(profile);
  const replies = await Promise.allSettled(closing.map(({ id }) => request('/json/close/' + id)));
  const accepted = closing.filter((_, index) => replies[index].status === 'fulfilled' && replies[index].value.ok);
  let after = await list();
  // Chrome can acknowledge the close before it removes the renderer from the target list.
  for (const delay of [200, 400, 700]) {
    if (!accepted.some(({ id }) => after.has(id))) break;
    await wait(delay);
    after = await list();
  }
  return { remaining: targets.filter(({ id }) => after.has(id)) };
}
