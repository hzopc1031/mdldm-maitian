import { setTimeout as wait } from 'node:timers/promises';
import { collectManager, creatorOrigin, manager, waitForCreator } from './xhs-creator-dom.mjs';
import { parseVisibleNumber } from './l1-xhs-dom.mjs';
import { collectPublicCommentSample } from './xhs-research.mjs';
import { collectModerationDetail, isReviewRejected } from './xhs-moderation.mjs';
export { rankComments } from './xhs-public-note.mjs';

const contentPage = '/statistics/data-analysis';
const homePage = '/new/home';
const columns = {
  impressions: '曝光', views: '观看', coverCtr: '封面点击率', likes: '点赞', favorites: '收藏',
  comments: '评论', shares: '分享', followersGained: '涨粉', avgViewSeconds: '人均观看时长',
};

function readHome() {
  const visible = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const between = [...document.querySelectorAll('.static.description-text *')].filter(e =>
    visible(e) && !e.children.length && ['粉丝数', '获赞与收藏'].includes(e.innerText.trim()))
    .map(e => e.parentElement);
  const periodRows = [...document.querySelectorAll('.grouped-note-data-grid .creator-block')].filter(visible);
  const only = (items, index, label) => {
    const values = items.map(e => e.innerText.trim().split('\n').map(s => s.trim())).filter(s => s[index] === label);
    return values.length === 1 ? values[0][index === 0 ? 1 : 0] : null;
  };
  const segment = [...document.querySelectorAll('.time-filter-segment .d-segment-item.active')].filter(visible);
  const days = segment.length === 1 && segment[0].innerText.trim() === '近7日' ? 7 : null;
  const lines = document.body.innerText.split('\n').map(line => line.trim());
  const period = [...new Set(lines.filter(s => /^统计周期\s+\d\d-\d\d\s+至\s+\d\d-\d\d$/.test(s)))];
  const profileLoaded = lines.some(line => /^小红书账号\s*[:：]\s*[^\s-][^\n]*$/.test(line));
  return { followers: only(between, 1, '粉丝数'), likesAndFavorites: only(between, 1, '获赞与收藏'),
    profileLoaded, days, period: days && period.length === 1 ? period[0].replace(/^统计周期\s+/, '') : null,
    netFollowers: days ? only(periodRows, 0, '净涨粉') : null,
    profileVisitors: days ? only(periodRows, 0, '主页访客') : null };
}

function readAnalysis() {
  const visible = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const tables = [...document.querySelectorAll('table')].filter(visible).map(table => ({
    rows: [...table.querySelectorAll('tbody tr')].filter(visible),
    headers: [...table.querySelectorAll('thead tr:last-child th')].map(h => h.innerText.trim()),
  }));
  const heading = tables.find(t => t.headers.includes('笔记基础信息') && t.headers.includes('曝光'));
  if (!heading) return null;
  // The dashboard can render the header and scrollable body as separate tables.
  const fields = heading.headers;
  const body = tables.find(t => t.rows.some(r => r.querySelector('.note-info-column .note-title')) &&
    t.rows[0].cells.length === fields.length);
  const rows = (body?.rows ?? []).flatMap(row => {
    const identity = row.querySelector('.note-info-column');
    const title = identity?.querySelector('.note-title')?.innerText.trim();
    const time = identity?.querySelector('.time')?.innerText.trim().match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/)?.[1]?.replace(/\s+/, ' ');
    if (!title || !time || row.cells.length !== fields.length) return [];
    return [{ title, time, values: Object.fromEntries(fields.slice(1,-1).map((name,i) => [name,row.cells[i+1].innerText.trim()])),
      labels: identity.innerText.trim().split('\n').map(s => s.trim()).filter(s => s && s !== title && s.length < 100) }];
  });
  const pager = document.querySelector('.d-pagination');
  const summary = pager?.querySelector('.d-pagination-total')?.innerText.trim().match(/^共\s*(\d+)\s*条[，,]\s*(\d+)\s*页$/);
  const active = pager?.querySelector('.d-pagination-page.--color-bg-primary-light .d-pagination-page-content')?.innerText.trim();
  return { rows, page: Number(active) || 1, total: summary ? Number(summary[1]) : null, pages: summary ? Number(summary[2]) : null,
    empty: /暂无笔记|暂无数据|未找到符合条件的笔记/.test(document.body.innerText) };
}

function selectAnalysisPage(page, account) {
  if (location.origin !== 'https://creator.xiaohongshu.com' || location.pathname !== '/statistics/data-analysis' ||
      document.querySelector('.d-topbar-default .user-info .name-box')?.innerText.trim() !== account) return false;
  const found = [...document.querySelectorAll('.d-pagination .d-pagination-page:not(.disabled)')].filter(el =>
    el.getClientRects().length && el.querySelector('.d-pagination-page-content')?.innerText.trim() === String(page));
  if (found.length !== 1) return false;
  found[0].scrollIntoView({ block: 'nearest' });
  found[0].click();
  return true;
}

const expression = (fn, ...args) => '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')';

function duration(value) {
  const text = String(value ?? '').trim();
  let match = text.match(/^(?:(\d+)\s*(?:分钟|分|m))?\s*(\d+)\s*(?:秒|s)$/i);
  if (match) return Number(match[1] ?? 0) * 60 + Number(match[2]);
  match = text.match(/^(\d+):([0-5]\d)$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}
function signedCount(value) {
  const text = String(value ?? '').trim().replace(/^−/, '-');
  const unsigned = parseVisibleNumber(text.replace(/^[-+]/, ''));
  return unsigned == null ? null : text.startsWith('-') ? -unsigned : unsigned;
}

export function parseAccount(raw) {
  return { followers: parseVisibleNumber(raw.followers), likesAndFavorites: parseVisibleNumber(raw.likesAndFavorites),
    netFollowers7d: signedCount(raw.netFollowers), profileVisitors7d: parseVisibleNumber(raw.profileVisitors),
    period: raw.days === 7 && raw.period ? { days: 7, label: raw.period, timezone: 'Asia/Shanghai' } : null };
}

export function joinCreatorNotes(managerRows, analysisRows) {
  const timeKey = row => (row.title ?? '').trim() + '\0' + row.time;
  const counts = new Map();
  const tables = new Map();
  for (const r of managerRows) counts.set(timeKey(r), (counts.get(timeKey(r)) ?? 0) + 1);
  for (const r of analysisRows) {
    const key = timeKey(r);
    tables.set(key, tables.has(key) ? null : r);
  }
  const present = managerRows.map(row => {
    const key = timeKey(row);
    const match = counts.get(key) === 1 ? tables.get(key) : null;
    return metricNote(row, match);
  });
  const analyticsOnly = [...tables.entries()].filter(([key, row]) => row && !counts.has(key)).map(([, match]) =>
    metricNote({ id: null, title: match.title, time: match.time, status:
      match.labels.find(label => /^(?:未通过|审核未通过|审核中|定时发布|待发布|草稿)$/.test(label)) ?? '未知',
      stats: [], flags: [] }, match));
  return [...present,...analyticsOnly].sort((a,b) => (b.platformTime ?? '').localeCompare(a.platformTime ?? ''));
}

function metricNote(row, match) {
  const values = match?.values ?? {};
  const fallback = row.status === '已发布' && row.stats.length === 5
    ? Object.fromEntries(['views','comments','likes','favorites','shares'].map((name,i) => [name,row.stats[i]])) : {};
  const stats = Object.fromEntries(Object.entries(columns).map(([name, label]) => {
    if (name === 'coverCtr') {
      const match = String(values[label] ?? '').match(/^(\d+(?:\.\d+)?)\s*%$/);
      return [name, match && Number(match[1]) <= 100 ? Number(match[1]) : null];
    }
    if (name === 'avgViewSeconds') return [name, duration(values[label])];
    return [name, parseVisibleNumber(values[label] ?? fallback[name])];
  }));
  return { noteId: row.id, title: row.title ?? null, platformTime: row.time ?? null, status: row.status,
    moderationFlags: [...new Set([...row.flags, ...(match?.labels ?? []).filter(label => /限流|不予推荐|仅自己可见|减少推荐|查看修改建议/.test(label))])],
    ...(isReviewRejected(row.status) ? { moderationDetail: row.moderationDetail ?? null } : {}),
    ...stats, metricSource: match ? 'creator-content-analysis' : Object.keys(fallback).length ? 'creator-note-manager' : null };
}

async function withTab(shim, url, action) {
  const tab = await shim.chrome.tabs.create({ url, active: url === manager });
  try { return await action(tab.id); }
  finally { await shim.chrome.tabs.remove(tab.id).catch(() => {}); }
}

export async function collectCreatorAnalytics({ shim, cdp }, account, options) {
  try {
    const accountMetrics = await withTab(shim, creatorOrigin + homePage, async tab => {
      await waitForCreator(cdp, tab, account, homePage);
      let last = null;
      let stable = 0;
      for (let i = 0; i < 20; i++) {
        const raw = await cdp.evaluate(tab, expression(readHome));
        const metrics = parseAccount(raw ?? {});
        const ready = raw?.profileLoaded && metrics.followers !== null && metrics.likesAndFavorites !== null &&
          metrics.netFollowers7d !== null && metrics.profileVisitors7d !== null && metrics.period;
        const next = ready ? JSON.stringify(metrics) : null;
        stable = next && next === last ? stable + 1 : 0;
        last = next;
        if (stable >= 2) return metrics;
        await wait(450);
      }
      throw Error('账号首页未读到粉丝、获赞收藏及近 7 日周期');
    });
    const managed = await withTab(shim, manager, async tab => {
      const snapshot = await collectManager(cdp, tab, account, { allowPartial: true });
      for (const row of snapshot.rows.filter(row => isReviewRejected(row.status))) {
        row.moderationDetail = await collectModerationDetail(cdp, tab, account, { noteId: row.id, title: row.title });
      }
      return snapshot;
    });
    const managerRows = managed.rows;
    const content = await withTab(shim, creatorOrigin + contentPage, async tab => {
      await waitForCreator(cdp, tab, account, contentPage);
      const rows = [];
      let total = null;
      let lastFingerprint = null;
      for (let page = 1; page <= 25; page++) {
        let current;
        for (let attempt = 0; attempt < 12; attempt++) {
          const observed = await cdp.evaluate(tab, expression(readAnalysis));
          if (page === 1 && observed?.empty && !observed.rows.length) return { status: 'ok', total: 0, rows };
          if (observed?.rows.length && observed.page === page) {
            const fingerprint = JSON.stringify(observed.rows.map(row => [row.title,row.time]));
            if (fingerprint !== lastFingerprint) {
              lastFingerprint = fingerprint;
              current = observed;
              break;
            }
          }
          await wait(400);
        }
        if (!current) break;
        total = current.total ?? total;
        rows.push(...current.rows);
        if (total !== null && rows.length === total) return { status: 'ok', total, rows };
        if (page >= (current.pages ?? 1) ||
            !await cdp.evaluate(tab, expression(selectAnalysisPage, page + 1, account))) break;
      }
      return { status: rows.length ? 'partial' : 'unavailable', total, rows };
    });
    const notes = joinCreatorNotes(managerRows, content.rows);
    const selected = options.noteId ? notes.find(n => n.noteId === options.noteId) :
      notes.find(n => n.noteId && n.status === '已发布' && n.comments > 0);
    const commentSample = await collectPublicCommentSample({ shim, cdp }, selected, options);
    return { account, fetchedAt: new Date().toISOString(), accountMetrics, contentAnalysis: content.status, contentCoverage: { read: content.rows.length, total: content.total },
      managerCoverage: { read: managerRows.length, total: managed.total, complete: managed.complete }, notes,
      commentSample };
  } finally {
    shim.closeConnection();
  }
}
