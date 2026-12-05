import { setTimeout as wait } from 'node:timers/promises';
import { chromeTargetScope } from './chrome-target-scope.mjs';
import { parseVisibleNumber } from './l1-xhs-dom.mjs';
import { publicOrigin, rankComments, readPublicNote } from './xhs-public-note.mjs';

const searchUrl = query => publicOrigin + '/search_result?keyword=' + encodeURIComponent(query) + '&source=web_explore_feed';
const expression = (fn, ...args) => '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')';

async function withReadTab({ shim, cdp }, url, action) {
  const tab = await shim.chrome.tabs.create({ url, active: true });
  try { return await action(cdp, tab.id); }
  finally { await shim.chrome.tabs.remove(tab.id).catch(() => {}); }
}

function readSearch(query) {
  const url = new URL(location.href);
  const body = document.body?.innerText ?? '';
  const blocked = /\/(?:login|404|captcha|verify)(?:\/|$)/.test(url.pathname) ||
    /^(?:请先登录|请完成安全验证|当前网络环境异常|访问受限)$/m.test(body);
  if (blocked) return { blocked };
  if (url.origin !== 'https://www.xiaohongshu.com' || url.pathname !== '/search_result' ||
      url.searchParams.get('keyword') !== query) return null;
  const visible = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const cards = [...document.querySelectorAll('section.note-item')].filter(visible);
  const seen = new Set();
  const rows = cards.flatMap(card => {
    const cover = card.querySelector('a.cover[href]');
    if (!cover) return [];
    const u = new URL(cover.href);
    const noteId = u.origin === url.origin && u.pathname.match(/^\/(?:search_result|explore)\/([a-f0-9]{24})$/i)?.[1];
    if (!noteId || seen.has(noteId)) return [];
    seen.add(noteId);
    const image = cover.querySelector('img');
    const source = [image?.currentSrc, image?.getAttribute('src')].filter(Boolean).map(value => new URL(value, url))
      .find(src => src.protocol === 'https:' && /(?:^|\.)(?:xhscdn\.com|xiaohongshu\.com)$/.test(src.hostname));
    return [{ noteId, title: card.querySelector('.title')?.innerText.trim() || null,
      author: card.querySelector('.author .name')?.innerText.trim() || null,
      likes: card.querySelector('.like-wrapper .count')?.innerText.trim(),
      collects: card.querySelector('.collect-wrapper .count')?.innerText.trim(),
      noteType: card.querySelector('.play-icon') ? 'video' : 'image',
      url: url.origin + '/explore/' + noteId, coverUrl: source ? source.origin + source.pathname : null }];
  });
  const sorted = [...document.querySelectorAll('.filter-panel .tags.active span')]
    .some(span => span.textContent.trim() === '最多点赞');
  return { rows, sorted, empty: !cards.length && /^(?:没有找到相关内容|暂无相关内容|暂无搜索结果|没有搜索结果)$/m.test(body) };
}

function openSearchCard(noteId) {
  const links = [...document.querySelectorAll('section.note-item a.cover[href]')].filter(a => {
    const u = new URL(a.href);
    return u.origin === location.origin && ['/search_result/' + noteId, '/explore/' + noteId].includes(u.pathname) &&
      a.getClientRects().length > 0;
  });
  return links.length === 1 ? links[0] : null;
}

async function searchPage(cdp, tab, query, { popular, wantedId = null }) {
  const sample = async test => {
    for (let i = 0; i < 20; i++) {
      const state = await cdp.evaluate(tab, expression(readSearch, query));
      if (state?.blocked) throw new Error('小红书公开页要求登录或验证，或当前页面不可访问');
      if (state && test(state)) return state;
      await wait(450);
    }
    return null;
  };
  const found = await sample(state => state.rows.length || state.empty);
  if (!found) throw new Error('小红书搜索页未加载出结果或空状态');
  if (wantedId && found.rows.some(row => row.noteId === wantedId)) return found;
  if (popular && !found.empty) {
    const filter = `(${cdp.byText('筛选')} ?? ${cdp.byText('已筛选')})`;
    if (!await cdp.waitFor(tab, `Boolean(${filter})`, 3500, 200)) {
      throw new Error('小红书搜索页未显示「筛选」入口');
    }
    await cdp.hover(tab, filter);
    await wait(500);
    if (!await cdp.clickText(tab, '最多点赞')) throw new Error('小红书筛选面板未显示「最多点赞」');
    await wait(1100);
    const sorted = await sample(state => state.sorted && (state.rows.length || state.empty));
    if (!sorted) throw new Error('页面未确认「最多点赞」筛选');
    if (!wantedId || sorted.empty || sorted.rows.some(row => row.noteId === wantedId)) return sorted;
  } else if (!wantedId || found.empty) {
    return found;
  }
  await cdp.evaluate(tab, 'document.querySelector("section.note-item:last-of-type")?.scrollIntoView({ block: "end" })');
  return sample(state => (!popular || state.sorted) && state.rows.some(row => row.noteId === wantedId));
}

async function searchResults(cdp, tab, query) {
  const { rows } = await searchPage(cdp, tab, query, { popular: true });
  const items = rows.slice(0, 15);
  for (const index of [4, 9, 14]) {
    if (items.every(row => row.coverUrl)) break;
    const anchor = items[Math.min(index, items.length - 1)];
    await cdp.evaluate(tab, `${expression(openSearchCard, anchor.noteId)}?.scrollIntoView({ block: 'center' })`);
    await wait(550);
    const shown = await cdp.evaluate(tab, expression(readSearch, query));
    if (!shown || shown.blocked) break;
    for (const row of items) {
      row.coverUrl ??= shown.rows.find(current => current.noteId === row.noteId)?.coverUrl ?? null;
    }
  }
  return items;
}

async function sampleNote(cdp, tab, noteId) {
  let snapshot, previous = -1, stable = 0;
  for (let i = 0; i < 17; i++) {
    const sample = await cdp.evaluate(tab, expression(readPublicNote, noteId, i % 2 === 0));
    if (sample) {
      snapshot = sample;
      const count = sample.comments.length;
      stable = count === previous ? stable + 1 : 0;
      previous = count;
      if (sample.empty || count >= 60 || (count && stable >= 4)) break;
    }
    if (i === 2 && await cdp.evaluate(tab, '/\\/(?:404|login|captcha|verify)(?:\\/|$)/.test(location.pathname)')) break;
    await wait(400);
  }
  return snapshot;
}

async function publicNote(connection, noteId, source) {
  if (!source) return withReadTab(connection, publicOrigin + '/explore/' + noteId,
    (cdp, tab) => sampleNote(cdp, tab, noteId));
  return withReadTab(connection, searchUrl(source.query), async (cdp, tab) => {
    const found = await searchPage(cdp, tab, source.query, { popular: source.popular, wantedId: noteId })
      .catch(error => { throw new Error('查找原笔记时：' + error.message); });
    if (!found?.rows.some(row => row.noteId === noteId)) return null;
    if (!await cdp.click(tab, expression(openSearchCard, noteId))) return null;
    return sampleNote(cdp, tab, noteId).catch(error => { throw new Error('读取原笔记详情时：' + error.message); });
  });
}

function commentResult(snapshot, sort, limit) {
  if (!snapshot?.comments.length) return { status: snapshot?.empty ? 'empty' : 'unavailable', items: [] };
  return { status: 'ok', ...rankComments(snapshot.comments, sort, limit) };
}

export async function collectPublicCommentSample(connection, note, { noteId, sort, limit }) {
  const requested = noteId ?? note?.noteId;
  if (!note) return { noteId: requested ?? null, status: requested ? 'note_not_found' : 'no_candidate', items: [] };
  if (note.status !== '已发布') return { noteId: note.noteId, status: 'note_not_published', items: [] };
  if (note.comments === 0) return { noteId: note.noteId, status: 'empty', source: 'creator-visible-comment-count', items: [] };
  const base = { noteId: note.noteId, source: 'public-note-visible-comments' };
  let snapshot;
  try {
    snapshot = await chromeTargetScope.run({ ...chromeTargetScope.getStore(), commandTimeoutMs: 7000 }, () =>
      publicNote(connection, note.noteId, note.title ? { query: note.title, popular: false } : null));
  } catch { /* The creator metrics remain usable if public comments are unavailable. */ }
  return { ...base, ...commentResult(snapshot?.title === note.title ? snapshot : null, sort, limit) };
}

export async function collectXhsResearch(connection, options) {
  const { shim } = connection;
  try {
    if (options.noteId) {
      const snapshot = await publicNote(connection, options.noteId, options.source);
      return { note: snapshot ? { noteId: options.noteId, url: publicOrigin + '/explore/' + options.noteId,
        title: snapshot.title, body: snapshot.body, topics: snapshot.topics, likes: parseVisibleNumber(snapshot.likes),
        collects: parseVisibleNumber(snapshot.collects), comments: commentResult(snapshot, 'top', 10) } : null,
      status: snapshot ? 'ok' : 'unavailable', fetchedAt: new Date().toISOString() };
    }
    const rows = await withReadTab(connection, searchUrl(options.query),
      (cdp, tab) => searchResults(cdp, tab, options.query));
    return { status: rows.length ? 'ok' : 'empty', sortLabel: '最多点赞',
      fetchedAt: new Date().toISOString(), items: rows.map(row => ({
        ...row, likes: parseVisibleNumber(row.likes), collects: parseVisibleNumber(row.collects),
      })) };
  } finally {
    shim.closeConnection();
  }
}
