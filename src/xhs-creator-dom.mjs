import { setTimeout as wait } from 'node:timers/promises';

export const creatorOrigin = 'https://creator.xiaohongshu.com';
export const manager = creatorOrigin + '/new/note-manager';

export function creatorIdentity() {
  const account = document.querySelector('.d-topbar-default .user-info .name-box');
  return { origin: location.origin, path: location.pathname,
    account: account?.getClientRects().length ? account.innerText.trim() : null,
    challenge: /\/login|\/captcha|\/verify|\/challenge/.test(location.pathname) };
}

export async function waitForCreator(cdp, tab, account, pathname) {
  for (let i = 0; i < 25; i++) {
    const read = await cdp.evaluate(tab, '(' + creatorIdentity.toString() + ')()');
    if (read?.challenge || read?.account && read.account !== account) throw Error('创作中心未登录或账号不匹配');
    if (read?.origin === creatorOrigin && read.account === account && read.path === pathname) return;
    await wait(400);
  }
  throw Error('没有读到预期的创作中心账号和页面');
}

export function readManager(advance) {
  const visible = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const active = [...document.querySelectorAll('.tab-item--active')].filter(visible);
  const count = active.length === 1 ? active[0].innerText.trim().match(/^全部\s+(\d+)$/)?.[1] : null;
  const nodes = [...document.querySelectorAll('.note-card')].filter(visible);
  const rows = nodes.map(card => {
    let id = null;
    try { id = JSON.parse(card.getAttribute('data-impression')).noteTarget.value.noteId; } catch {}
    const lines = card.innerText.trim().split('\n').map(s => s.trim()).filter(Boolean);
    const title = card.querySelector('.note-card__title')?.textContent.trim();
    const time = card.querySelector('.note-card__time')?.textContent.trim();
    const labels = lines.filter(s => s !== title && s !== time);
    const status = labels.find(s => /^(?:未通过|审核未通过|审核中|定时发布|待发布|草稿)$/.test(s)) ?? '已发布';
    return { id, title, time, status, flags: labels.filter(s => /限流|不予推荐|仅自己可见|减少推荐|查看修改建议|审核详情/.test(s) && s.length < 100),
      stats: [...card.querySelectorAll('.note-card__row--stats .note-card__stat')].filter(visible).map(e => e.innerText.trim()) };
  });
  const empty = !nodes.length && /暂无笔记|暂无数据|还没有笔记/.test(document.body.innerText);
  if (advance) {
    const more = [...document.querySelectorAll('body *')].reverse()
      .find(el => !el.children.length && visible(el) && /^(正在加载中[.…]*|加载更多)$/.test(el.innerText?.trim() ?? ''));
    const bottom = more ?? nodes.at(-1);
    bottom?.scrollIntoView({ block: 'end' });
    // Some sticky/virtualized dashboard containers keep the sentinel just out of view.
    for (let box = bottom?.parentElement; box; box = box.parentElement) {
      if (box.clientHeight && box.scrollHeight > box.clientHeight &&
          /^(?:auto|scroll)$/.test(getComputedStyle(box).overflowY)) box.scrollTop = box.scrollHeight;
    }
    if (document.scrollingElement) document.scrollingElement.scrollTop = document.scrollingElement.scrollHeight;
  }
  const account = document.querySelector('.d-topbar-default .user-info .name-box');
  return { origin: location.origin, path: location.pathname, account: account && visible(account) ? account.innerText.trim() : null,
    total: count == null ? null : Number(count), empty, rows };
}

export function completeManager(snapshot, account) {
  return snapshot?.origin === creatorOrigin && snapshot.path === new URL(manager).pathname &&
    snapshot.account === account && Number.isSafeInteger(snapshot.total) && snapshot.total >= 0 &&
    snapshot.rows.length === snapshot.total && (snapshot.total > 0 || snapshot.empty) &&
    snapshot.rows.every(r => /^[a-f0-9]{24}$/i.test(r.id ?? '')) &&
    new Set(snapshot.rows.map(r => r.id)).size === snapshot.total;
}

export async function collectManager(cdp, tab, account, { allowPartial = false } = {}) {
  await waitForCreator(cdp, tab, account, new URL(manager).pathname);
  let out;
  for (let i = 0; i < 35; i++) {
    out = await cdp.evaluate(tab, '(' + readManager.toString() + ')(true)');
    if (completeManager(out, account)) return { ...out, complete: true };
    if (!out || out.account !== account || out.origin !== creatorOrigin || out.path !== new URL(manager).pathname) {
      throw Error('笔记管理账号或页面已变化');
    }
    await wait(450);
  }
  const candidates = out?.rows ?? [];
  const unique = new Map();
  for (const row of candidates) {
    if (/^[a-f0-9]{24}$/i.test(row.id ?? '')) unique.set(row.id, unique.has(row.id) ? null : row);
  }
  const rows = [...unique.values()].filter(Boolean);
  if (allowPartial) return { ...out, rows, complete: false };
  throw Error('没有完整、唯一地读到全部笔记 ID（已读 ' + candidates.length + '，有效唯一作品 ' +
    rows.length + '，页面总数 ' + (out?.total ?? '未知') + '）');
}
