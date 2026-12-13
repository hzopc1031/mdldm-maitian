import { setTimeout as wait } from 'node:timers/promises';
import { commentUrl } from './comment-service.mjs';
import { visibleXIdentity, xNumber } from './l1-x-dom.mjs';
import { normalizePrepAgent } from './prep-agent.mjs';
import { scrollXRead, xReadView } from './x-read-dom.mjs';

export const xReadLimits = Object.freeze({ postUrls: 10, limitPerPost: 20, feedLimit: 50, queryLength: 200, profileHandles: 10 });
export const xReadSources = ['home_for_you', 'home_following', 'search_latest', 'list', 'search_top'];
export const xReadAccountId = /^x-[a-f0-9]{24}$/;
export function xReadError(code, message, status = 400, needsAttention = false) {
  return Object.assign(new Error(message), { code, status, needsAttention });
}
const invalid = text => { throw xReadError('INVALID_INPUT', text); };
const reservedProfileRoutes = new Set(['account', 'compose', 'explore', 'home', 'i', 'intent', 'login', 'logout',
  'messages', 'notifications', 'oauth', 'search', 'settings', 'signup']);
function range(value, defaultValue, max) {
  if (value === undefined) return defaultValue;
  if (!Number.isInteger(value) || value < 1 || value > max) invalid(`读取数量须在 1–${max} 之间`);
  return value;
}
function postList(value, required) {
  if (value === undefined && !required) return [];
  if (!Array.isArray(value) || value.length > xReadLimits.postUrls || required && !value.length) invalid('每次读取须指定 1–10 个规范 X 帖子链接');
  const unique = new Map();
  for (const url of value) {
    const target = commentUrl(url);
    if (unique.has(target.id) && unique.get(target.id).handle !== target.handle) invalid('同一帖子 ID 的作者不一致');
    unique.set(target.id, target);
  }
  return [...unique.values()];
}
export function normalizeXReadInput(operation, value) {
  const fields = {
    'post-replies': ['postUrls', 'limitPerPost'],
    feed: ['source', 'query', 'listUrl', 'limit', 'blueVerifiedOnly', 'lang'],
    metrics: ['includeProfile', 'postUrls'],
    profiles: ['handles'],
  }[operation];
  if (!fields || !value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !['accountId', 'actor', ...fields].includes(k))) invalid('X 只读请求字段不正确');
  if (typeof value.accountId !== 'string' || !xReadAccountId.test(value.accountId)) invalid('须显式选择已登录的独立 X accountId');
  const common = { accountId: value.accountId, actor: normalizePrepAgent(value.actor) };
  if (operation === 'post-replies') return { ...common, postUrls: postList(value.postUrls, true),
    limitPerPost: range(value.limitPerPost, 20, xReadLimits.limitPerPost) };
  if (operation === 'profiles') {
    if (!Array.isArray(value.handles) || !value.handles.length || value.handles.length > xReadLimits.profileHandles) {
      invalid('每次须提供 1–10 个公开 X 用户名');
    }
    const handles = value.handles.map(raw => {
      const handle = typeof raw === 'string' ? raw.trim().replace(/^@/, '').toLowerCase() : '';
      if (!/^[a-z0-9_]{1,15}$/.test(handle) || reservedProfileRoutes.has(handle)) invalid('handles 须为 X 用户名');
      return handle;
    });
    return { ...common, handles: [...new Set(handles)] };
  }
  if (operation === 'metrics') {
    if (value.includeProfile !== undefined && typeof value.includeProfile !== 'boolean') invalid('includeProfile 须为布尔值');
    const includeProfile = value.includeProfile ?? true, postUrls = postList(value.postUrls, false);
    if (!includeProfile && !postUrls.length) invalid('须读取主页或指定帖子');
    return { ...common, includeProfile, postUrls };
  }
  if (!xReadSources.includes(value.source)) invalid('未知的 X 信息流来源');
  if (value.blueVerifiedOnly !== undefined && typeof value.blueVerifiedOnly !== 'boolean') invalid('blueVerifiedOnly 须为布尔值');
  const lang = value.lang ?? 'zh';
  if (!['zh', 'all'].includes(lang)) invalid('lang 仅接受 zh 或 all');
  const query = value.query === undefined ? '' : value.query;
  const listUrl = value.listUrl === undefined ? '' : value.listUrl;
  if (typeof query !== 'string' || query.length > xReadLimits.queryLength || /[\x00-\x1f\x7f]/.test(query) || typeof listUrl !== 'string') invalid('搜索关键词或名单链接无效');
  let url = 'https://x.com/home';
  if (value.source === 'search_latest') {
    if (!query.trim() || listUrl) invalid('搜索最新需要非空 query');
    url = 'https://x.com/search?' + new URLSearchParams({ q: query.trim(), src: 'typed_query', f: 'live' });
  } else if (value.source === 'search_top') {
    if (!query.trim() || listUrl) invalid('搜索热门需要非空 query');
    url = 'https://x.com/search?' + new URLSearchParams({ q: query, src: 'typed_query' });
  } else if (value.source === 'list') {
    if (query || !/^https:\/\/x\.com\/i\/lists\/[1-9]\d{0,24}$/.test(listUrl)) invalid('须提供 https://x.com/i/lists/<id> 形式的名单链接');
    url = listUrl;
  } else if (query || listUrl) invalid('首页时间线无需 query 或 listUrl');
  return { ...common, source: value.source, url, lang, blueVerifiedOnly: value.blueVerifiedOnly ?? true,
    limit: range(value.limit, 30, xReadLimits.feedLimit) };
}

const countLabels = {
  views: 'views?|次观看|次查看|次浏览|次阅读',
  likes: 'likes?|个赞|次点赞', replies: 'repl(?:y|ies)|条回复|次回复',
  reposts: 'reposts?|retweets?|次转帖|次转推|次转发', quotes: 'quotes?|次引用|条引用',
  bookmarks: 'bookmarks?|次书签|个书签|次收藏',
};
export function xReadMetrics(card) {
  return Object.fromEntries(Object.entries(countLabels).map(([name, words]) => {
    const [shown, label] = card.controls?.[name] ?? [];
    const read = value => String(value ?? '').match(new RegExp(`(?:^|[^\\d.])([\\d,.]+\\s*[KMW万亿]?)\\s*(?:${words})(?=[\\s,.，。]|$)`, 'i'))?.[1];
    const bare = String(shown ?? '').match(/^([\d,.]+\s*[KMW万亿]?)$/i)?.[1];
    return [name, xNumber(read(card.group) ?? read(label) ?? read(shown) ?? bare)];
  }));
}
const utc = value => typeof value === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
  Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const ofTarget = (card, target) => card.id === target.id && card.authorHandle === target.handle;
const replyFlag = card => xReadMetrics(card).replies === 0 ? false : null;
const latest = (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
const isChinese = card => /^(?:zh|cmn)(?:-|$)/i.test(card.language ?? '') ||
  (!card.language || card.language === 'und') && /\p{Script=Han}/u.test(card.content) &&
  !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(card.content);
const attention = (code, message, status = 502) => { throw xReadError(code, message, status, true); };
function checkPage(view) {
  if (view.attention === 'X_CHALLENGE') attention('X_CHALLENGE', 'X 要求人工完成验证', 403);
  if (view.attention === 'X_RATE_LIMITED') attention('X_RATE_LIMITED', 'X 返回访问频次限制', 429);
}
export function confirmedParent(view, root, focus) {
  const thread = view.cards.filter(c => c.conversation && Number.isInteger(c.cell) && c.cell <= focus.cell);
  if (thread.length < 2 || !ofTarget(thread[0], root) || thread.at(-1).id !== focus.id ||
      new Set(thread.map(c => c.id)).size !== thread.length ||
      view.gaps.some(i => i > thread[0].cell && i < focus.cell)) return null;
  return thread.at(-2).url;
}

export async function readX(operation, input, scoped, handle, { browser, topicCards = false, automatic = false } = {}) {
  const account = handle.toLowerCase();
  const started = Date.now();
  const budget = automatic ? 50_000 : 116_000;
  const remaining = () => budget - (Date.now() - started);
  const browserOptions = operation === 'profiles' ? { xReadOnly: true, xReadProfileHandles: input.handles } : { xReadOnly: true };
  if (automatic) browserOptions.requireIdle=true;
  try {
    const withBrowser = browser ?? (await import('./l1-browser.mjs')).withL1Browser;
    return await withBrowser(scoped, async page => {
      const same = (actual, expected) => {
        try {
          const u = new URL(actual), v = new URL(expected);
          if (u.origin !== v.origin || u.pathname.toLowerCase() !== v.pathname.toLowerCase()) return false;
          if (v.pathname !== '/search') return true;
          if (u.searchParams.get('q') !== v.searchParams.get('q')) return false;
          const filter = u.searchParams.get('f');
          return input.source === 'search_top' ? filter === null || filter === 'top' : filter === 'live';
        } catch { return false; }
      };
      const identity = async () => {
        const id = await page.evaluate(visibleXIdentity);
        const name = id.handle?.replace(/^@/, '').toLowerCase();
        if (name && name !== account) attention('X_ACCOUNT_MISMATCH', '专用浏览器的当前账号与所选槽位不符', 409);
        return { ...id, name };
      };
      const snapshot = async (url, accept, ms = 7000, profileHandle) => {
        const end = Date.now() + Math.min(ms, Math.max(0, remaining()));
        let observed;
        do {
          const id = await identity();
          const view = topicCards ? await page.evaluate(xReadView, profileHandle ?? account, null, true)
            : await page.evaluate(xReadView, profileHandle ?? account);
          checkPage(view);
          if (id.login || /^https:\/\/x\.com\/i\/(?:flow\/login|jf\/onboarding)/i.test(id.url)) {
            attention('X_LOGIN_REQUIRED', 'X 登录已失效，请在该槽位登录', 401);
          }
          if (id.name === account && same(id.url, url) && same(view.url, url)) {
            if (view.unavailable) {
              if (profileHandle) return null;
              attention('X_PAGE_UNAVAILABLE', 'X 页面显示错误、受保护或已不可见', 422);
            }
            observed = view;
            if (accept(view)) return view;
          }
          if (Date.now() < end) await wait(240);
        } while (Date.now() < end);
        if (profileHandle) return observed?.profile ? observed : null;
        if (observed) return null;
        attention('X_PAGE_UNCONFIRMED', '页面路径或当前登录身份未得到确认');
      };
      const open = async url => { await page.goto(url); };
      const home = 'https://x.com/home';
      await open(home);
      if (!await snapshot(home, v => v.hasColumn && (operation !== 'feed' || input.url !== home || v.selectedHome))) {
        attention('X_PAGE_UNCONFIRMED', 'X 首页未加载已登录的可见内容');
      }
      const sampledAt = () => new Date().toISOString();

      if (operation === 'profiles') {
        const profiles = [];
        for (const handle of input.handles) {
          let profile;
          if (remaining() > 6500) {
            const url = 'https://x.com/' + handle;
            await open(url);
            const view = await snapshot(url, ({ profile }) =>
              profile?.isProtected || (profile?.followers != null && profile?.following != null), 7000, handle);
            if (view?.profile?.handle === handle && !view.profile.isProtected) profile = view.profile;
          }
          profiles.push({ handle, followers: xNumber(profile?.followers), following: xNumber(profile?.following),
            isBlueVerified: profile?.isBlueVerified ?? null });
        }
        return { sampledAt: sampledAt(), profiles };
      }

      if (operation === 'metrics') {
        let profile;
        if (input.includeProfile) {
          const url = 'https://x.com/' + account;
          await open(url);
          const view = await snapshot(url, v => !!v.profile);
          if (!view) attention('X_PAGE_UNCONFIRMED', '未读到本账号主页头部');
          const p = view.profile;
          profile = { handle: p.handle, followers: xNumber(p.followers), following: xNumber(p.following),
            postsCount: xNumber(p.postsCount), isBlueVerified: p.isBlueVerified };
        }
        const posts = [];
        for (const target of input.postUrls) {
          if (automatic && remaining()<15000) break;
          await open(target.url);
          let view;
          try { view=await snapshot(target.url, v => v.cards.some(a => ofTarget(a, target))); }
          catch(error) {
            if (automatic && error.code==='X_PAGE_UNAVAILABLE') continue;
            throw error;
          }
          if (!view && automatic) continue;
          if (!view) attention('X_POST_UNAVAILABLE', '未读到指定公开帖：' + target.url, 422);
          const card = view.cards.find(a => ofTarget(a, target));
          const fields = { url: target.url, createdAt: utc(card.createdAt) };
          if (topicCards) {
            const { authorHandle, authorName, content, hasMedia, isTruncated, isRetweet, isReply, ad } = card;
            posts.push({ ...fields, authorHandle, authorName, content, hasMedia, isTruncated, isRetweet, isReply,
              articleTitle: card.articleTitle,
              ad, metrics: xReadMetrics(card), observedAt: sampledAt() });
          } else posts.push({ ...fields, ...xReadMetrics(card) });
        }
        if (automatic && !posts.length) attention('X_POST_UNAVAILABLE','没有可比的公开帖读数',422);
        return { sampledAt: sampledAt(), ...(input.includeProfile ? { profile } : {}), posts,
          ...(automatic?{missed:input.postUrls.length-posts.length}:{}) };
      }

      if (operation === 'feed') {
        if (input.url === home) {
          const selection = await page.evaluate(xReadView, account, input.source);
          checkPage(selection);
        } else await open(input.url);
        const accepted = v => {
          if (input.url === home && v.selectedHome !== input.source) return false;
          if (input.source === 'search_latest' && !v.listOrSearchReady) return false;
          if (input.source === 'search_top' && !v.searchTopReady) return false;
          return v.cards.length || v.empty;
        };
        let view = await snapshot(input.url, accepted);
        if (!view) attention('X_FEED_UNAVAILABLE', '没有读到所选时间线、其贴文或明确的空结果');
        const candidates = new Map(), seen = new Set();
        for (let scroll = 0; view && scroll <= 8; scroll++) {
          for (const card of view.cards.filter(c => !c.ad)) {
            seen.add(card.id);
            if (!utc(card.createdAt) || input.lang === 'zh' && !isChinese(card) ||
                input.blueVerifiedOnly && card.isBlueVerified !== true) continue;
            const { url, authorHandle, authorName, isBlueVerified, content, hasMedia, isRetweet, isReply, isTruncated } = card;
            const { quotes, ...metrics } = xReadMetrics(card);
            candidates.set(card.id, { url, authorHandle, authorName, isBlueVerified, content, createdAt: utc(card.createdAt),
              metrics, hasMedia, isRetweet, isReply, isTruncated, alreadyRepliedByAccount: replyFlag(card),
              ...(topicCards && card.articleTitle ? {articleTitle: card.articleTitle} : {}) });
          }
          if ((automatic && remaining()<12000) || view.empty || candidates.size >= input.limit || scroll === 8 || !await page.evaluate(scrollXRead)) break;
          await wait(450);
          view = await snapshot(input.url, accepted);
          if (!view) attention('X_FEED_UNAVAILABLE', '时间线滚动后未返回可核验的数据');
        }
        const posts = [...candidates.values()];
        if (input.source !== 'search_top') posts.sort(latest);
        return { sampledAt: sampledAt(), source: input.source, scanned: seen.size,
          coverage: 'visible_sample', posts: posts.slice(0, input.limit) };
      }

      const posts = [];
      for (const root of input.postUrls) {
        await open(root.url);
        const initial = await snapshot(root.url, v => v.cards.some(a => ofTarget(a, root) && a.conversation));
        if (!initial) attention('X_POST_UNAVAILABLE', '未读到指定原帖会话：' + root.url, 422);
        const original = initial.cards.find(a => ofTarget(a, root));
        if (initial.cards.some(c => c.conversation && c.cell < original.cell)) {
          attention('X_ROOT_NOT_TOP_LEVEL', '指定链接是会话中的回复，须提供原帖链接', 422);
        }
        const candidates = new Map();
        let view = initial;
        const reported = xReadMetrics(original).replies;
        for (let step = 0; view && step <= 6; step++) {
          for (const card of view.cards) {
            if (card.conversation && card.id !== root.id && utc(card.createdAt) && !card.ad) candidates.set(card.id, card);
          }
          if (reported === 0 || step === 6 || candidates.size >= input.limitPerPost * 2 || !await page.evaluate(scrollXRead)) break;
          await wait(400);
          view = await snapshot(root.url, v => v.cards.some(c => c.conversation));
          if (!view) break;
        }
        if (!candidates.size && reported !== 0) {
          attention('X_THREAD_UNCONFIRMED', '原帖未显示可核验的回复或零回复标识：' + root.url, 422);
        }
        const replies = [];
        let unresolved = 0;
        const selected = [...candidates.values()].sort(latest).slice(0, input.limitPerPost);
        for (const comment of selected) {
          if (remaining() < 6000) { unresolved += selected.length - replies.length - unresolved; break; }
          await open(comment.url);
          let parentUrl;
          const view = await snapshot(comment.url, v => {
            const focus = v.cards.find(c => c.id === comment.id && c.authorHandle === comment.authorHandle && c.conversation);
            if (focus) parentUrl = confirmedParent(v, root, focus);
            return !!parentUrl;
          }, 4400);
          const exact = view?.cards.find(c => c.id === comment.id && c.authorHandle === comment.authorHandle);
          if (!exact || !utc(exact.createdAt)) { unresolved++; continue; }
          const { authorHandle, authorName, isBlueVerified, content } = exact;
          replies.push({ rootUrl: root.url, commentUrl: exact.url, parentUrl, authorHandle, authorName, isBlueVerified, content,
            createdAt: utc(exact.createdAt), isSelf: authorHandle === account,
            alreadyRepliedByAccount: replyFlag(exact) });
        }
        if (selected.length && !replies.length) attention('X_THREAD_UNCONFIRMED', '未能核对候选回复的原帖与直接父对象：' + root.url, 422);
        for (const reply of replies) {
          if (replies.some(other => other.isSelf && other.parentUrl === reply.commentUrl)) reply.alreadyRepliedByAccount = true;
        }
        posts.push({ rootUrl: root.url, replies: replies.sort(latest), candidates: candidates.size,
          unresolved, coverage: 'visible_sample' });
      }
      return { sampledAt: sampledAt(), posts };
    }, 'x', browserOptions);
  } catch (error) {
    if (error.needsAttention || (automatic && error.code==='BUSY')) throw error;
    attention('X_BROWSER_UNAVAILABLE', 'X 专用浏览器或页面读取失败：' + error.message, 503);
  }
}
