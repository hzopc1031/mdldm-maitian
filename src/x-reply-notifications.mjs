import { setTimeout as delay } from 'node:timers/promises';
import { commentUrl } from './comment-service.mjs';
import { commentPageView } from './x-comment-dom.mjs';
import { visibleXIdentity } from './l1-x-dom.mjs';
import { confirmedParent } from './x-read.mjs';
import { scrollXRead, xReadView } from './x-read-dom.mjs';
import { verifiedFollowUp } from './x-reply-followups.mjs';

const feedUrl = 'https://x.com/notifications';
export const notificationSource = 'x_notifications_all';
export const maxRepliesPerThread = 4;
const hour = 60 * 60_000;
const replyWindowHours = 72;

export function inReplyWindow(postedAt, now = Date.now()) {
  const published = Date.parse(postedAt);
  return published >= now - replyWindowHours * hour && published <= now;
}

// Only status cards in the selected All tab supply targets. Aggregate activity
// rows (likes, reposts and follows) can contain unrelated profile or post links.
export function notificationPanel() {
  const column = document.querySelector('[data-testid="primaryColumn"]');
  const visible = el => el?.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const selected = [...(column?.querySelectorAll('[role="tab"][aria-selected="true"]') ?? [])].filter(visible);
  const all = selected.length === 1 && (selected[0].getAttribute('href') === '/notifications' ||
    /^(?:All|全部|所有)$/i.test(selected[0].innerText.trim()));
  const rows = [...(column?.querySelectorAll('[data-testid="cellInnerDiv"]') ?? [])].filter(visible);
  const postIds = [];
  for (const row of rows) {
    if (row.querySelector('[data-testid="notification"], [data-testid="placementTracking"]')) continue;
    if (!row.querySelector('article') && /^(?:Discover more|Sourced from across X|发现更多|更多推荐)$/im.test(row.innerText.trim())) break;
    const articles = [...row.querySelectorAll('article[data-testid="tweet"]')].filter(a =>
      visible(a) && !a.parentElement.closest('article,[data-testid="quoteTweet"]'));
    if (articles.length !== 1) continue;
    const time = [...articles[0].querySelectorAll('time')].find(t => visible(t) &&
      t.closest('article') === articles[0] && !t.closest('[data-testid="quoteTweet"],div[role="link"]'));
    const id = time?.closest('a[href]')?.href?.match(/^https:\/\/x\.com\/[a-z0-9_]{1,15}\/status\/([1-9]\d{0,24})$/i)?.[1];
    if (id) postIds.push(id);
  }
  const loading = [...(column?.querySelectorAll('[role="progressbar"]') ?? [])].some(visible);
  return { all, rows: rows.length, empty: Boolean(column?.querySelector('[data-testid="emptyState"]')), loading, postIds };
}

async function readView(page, handle) {
  const identity = await page.evaluate(visibleXIdentity);
  const current = identity.handle?.replace(/^@/, '').toLowerCase();
  if (identity.login || (current && current !== handle)) throw Object.assign(Error('X 登录身份变化'), { code:'IDENTITY' });
  const view = await page.evaluate(xReadView, handle);
  if (view.attention) throw Object.assign(Error(view.attention), { code:'IDENTITY' });
  return current === handle ? view : null;
}

export async function readAllNotifications(page, handle, history, { now = Date.now(), wait = delay } = {}) {
  await page.goto(feedUrl);
  const previous = new Set(history.headIds ?? []);
  const found = new Map();
  const anchors = new Set();
  const historyScan = history.historyScan ?? {};
  const checkHistory = historyScan.windowHours !== replyWindowHours || historyScan.since != null ||
    historyScan.checkedAt == null || now - historyScan.checkedAt >= 12 * hour;
  // Keep page progress on partial passes. The age cutoff advances even after downtime.
  const since = now - replyWindowHours * hour;
  const extra = Math.min(42, history.extraPages ?? 0);
  const pages = Math.max(14 + extra, checkHistory ? Math.max(96, historyScan.pages ?? 0) : 0);
  let overlap = false, stalled = 0, atEnd = false, olderPages = 0;
  for (let step = 0; step < pages; step++) {
    let view, panel;
    for (let attempt = 0; attempt < 16; attempt++) {
      view = await readView(page, handle);
      panel = await page.evaluate(notificationPanel);
      if (view?.unavailable) throw Error('X 全部通知暂不可读取');
      if (view?.url === feedUrl && panel.all && (panel.rows || panel.empty)) break;
      if (attempt === 15) throw Error('未读回目标账号的全部通知标签');
      await wait(350);
    }
    const visibleIds = new Set(panel.postIds);
    const size = anchors.size;
    const newTimes = [];
    for (const card of view.cards) {
      if (!visibleIds.has(card.id) || card.ad || card.isRetweet || card.authorHandle === handle ||
          !Number.isFinite(Date.parse(card.createdAt))) continue;
      if (!anchors.has(card.id)) newTimes.push(Date.parse(card.createdAt));
      anchors.add(card.id);
      if (inReplyWindow(card.createdAt, now)) {
        found.set(card.id, { id:card.id, targetUrl:card.url, author:card.authorHandle, postedAt:card.createdAt, content:card.content });
      }
    }
    if (checkHistory && newTimes.length) {
      // One old post can surface among current activity. Require two distinct
      // groups below the time boundary, without any intervening newer cards.
      olderPages = newTimes.every(time => time < since) ? olderPages + 1 : 0;
    }
    atEnd = panel.empty || (!panel.loading && stalled >= 3 && size === anchors.size);
    const joinedOnPriorPage = overlap;
    overlap ||= [...visibleIds].some(id => previous.has(id));
    if (atEnd || (checkHistory ? olderPages >= 2 : joinedOnPriorPage || !previous.size)) break;
    if (step + 1 < pages) {
      const moved = await page.evaluate(scrollXRead);
      stalled = moved || panel.loading || size !== anchors.size ? 0 : stalled + 1;
      await wait(moved ? 300 : 650);
    }
  }
  const complete = overlap || atEnd || !previous.size || (checkHistory && olderPages >= 2);
  const historyComplete = !checkHistory || olderPages >= 2 || atEnd;
  let nextHistory = historyScan;
  if (checkHistory) {
    nextHistory = historyComplete ? { checkedAt:now, windowHours:replyWindowHours }
      : { ...historyScan, windowHours:replyWindowHours, since, pages:pages + 24 };
  }
  const headIds = [...anchors].slice(0, 12);
  return { cards:[...found.values()], headIds:complete && headIds.length ? headIds : [...previous],
    extraPages:complete ? 0 : Math.min(42, extra + 8), reachedCheckpoint:complete,
    historyScan:nextHistory, historyComplete };
}

// An @mention on a standalone or third-party post is visible in All too.
// The conversation must connect the incoming comment directly to our own post or reply.
export function notificationReply(view, target, owner) {
  if (view?.url?.toLowerCase() !== target.url || target.handle === owner) return { status:'incomplete' };
  const thread = view.cards.filter(c => c.conversation && Number.isInteger(c.cell));
  const focus = thread.find(c => c.id === target.id && c.authorHandle === target.handle && !c.ad);
  if (!focus || focus.isTruncated || !Number.isFinite(Date.parse(focus.createdAt))) return { status:'incomplete' };
  const first = thread[0];
  if (first.id === focus.id) return { status:focus.isReply ? 'incomplete' : 'unrelated' };
  const root = commentUrl(first.url);
  const parentUrl = confirmedParent(view, root, focus);
  if (!parentUrl || first.isReply || first.ad || first.isRetweet || view.gaps.some(cell => cell < first.cell)) {
    return { status:'incomplete' };
  }
  const parent = commentUrl(parentUrl);
  if (root.handle !== owner || parent.handle !== owner) return { status:'unrelated' };
  if (!Number.isFinite(Date.parse(first.createdAt)) || Date.parse(focus.createdAt) < Date.parse(first.createdAt)) {
    return { status:'incomplete' };
  }
  if (!focus.content?.trim()) return { status:'unrelated' };
  const followUp = parent.id === root.id ? null : verifiedFollowUp(view, root, target, parent);
  if (parent.id !== root.id && !followUp) return { status:'incomplete' };
  // The verified prefix on the focused page contains this target's ancestors.
  // Omit the original post and everything below the target, including siblings and children.
  const ownReplyCount = thread.filter(card => card.cell > first.cell && card.cell < focus.cell &&
    card.authorHandle === owner && !card.ad && !card.isRetweet).length;
  return { status:'reply', rootCard:first, candidate:{ id:target.id, author:target.handle, targetUrl:target.url,
    rootUrl:root.url, original:focus.content, postedAt:focus.createdAt, source:notificationSource, ownReplyCount,
    ...(followUp ? {followUp} : {}) } };
}

export async function readNotificationReply(page, handle, url) {
  const target = commentUrl(url);
  await page.goto(target.url);
  let last;
  for (let attempt = 0; attempt < 12; attempt++) {
    const view = await readView(page, handle);
    if (view?.unavailable) throw Error('通知对应的留言详情暂不可读');
    last = notificationReply(view, target, handle);
    if (last.status === 'reply') {
      const exact = await page.evaluate(commentPageView);
      const matching = exact.cards.filter(card => card.id === target.id && card.handle === target.handle);
      if (exact.url.toLowerCase() === target.url && matching.length === 1 &&
          matching[0].content.trim() === last.candidate.original) {
        last.candidate.original = matching[0].content;
        return last;
      }
      last = { status:'incomplete' };
    }
    // Ancestors can load after the focused post. Give a putative mention time
    // to render its thread before excluding it.
    if (attempt < 11) await delay(350);
  }
  if (last?.status === 'unrelated') return last;
  throw Error('通知留言的原帖和直接上级尚未核实');
}

export async function confirmNotificationRoot(page, handle, root) {
  await page.goto(root.url);
  let confirmations = 0;
  for (let attempt = 0; attempt < 12; attempt++) {
    const view = await readView(page, handle);
    const thread = view?.cards.filter(c => c.conversation && Number.isInteger(c.cell)) ?? [];
    const first = thread[0];
    if (view?.unavailable) throw Error('通知中的自有原帖暂不可读');
    if (view?.url.toLowerCase() === root.url && first?.id === root.id && first.authorHandle === handle &&
        !first.isReply && !first.isRetweet && !first.ad && !view.gaps.some(cell => cell < first.cell) &&
        Number.isFinite(Date.parse(first.createdAt))) {
      if (++confirmations >= 3) return first;
    } else {
      confirmations = 0;
    }
    if (attempt < 11) await delay(350);
  }
  throw Error('未确认通知所指的手发原帖');
}
