import { publicOrigin } from './xhs-public-note.mjs';

const ttl = 15 * 60_000;
const interval = 30_000;
const entryLimit = 60;
const noteUrlPattern = /^https:\/\/www\.xiaohongshu\.com\/explore\/([a-f0-9]{24})$/i;
const fail = (message, status = 400, retryAfter) => { throw Object.assign(new Error(message), { status, retryAfter }); };

function readKeyword(value) {
  const keyword = value?.trim().replace(/\s+/g, ' ');
  if (!keyword || [...keyword].length > 65 || /[\x00-\x1f\x7f]/.test(value)) {
    fail('请提供 1–65 字的站内搜索关键词');
  }
  return keyword;
}

export function createXhsResearchCache({ collect, canRefresh, redactor = value => value, now = Date.now }) {
  const entries = new Map();
  let active = null;
  let lastStart = -Infinity;

  function contextFor(noteId) {
    for (const entry of [...entries.values()].reverse()) {
      if (now() - entry.updated < ttl && entry.data?.items?.some(row => row.noteId === noteId)) {
        return { query: entry.query, popular: true };
      }
    }
    return null;
  }

  function read(query, detail, externallyBusy) {
    const limit = query.get('limit') ?? '15';
    const sort = query.get('sort') ?? 'popular';
    const noteId = detail ? query.get('url')?.match(noteUrlPattern)?.[1]?.toLowerCase() : null;
    if (detail && !noteId) fail('url 须为不含参数的 https://www.xiaohongshu.com/explore/作品ID');
    if (!detail && (!/^(?:[1-9]|1[0-5])$/.test(limit) || sort !== 'popular')) fail('sort 仅支持 popular，limit 须为 1–15');
    const keyword = !detail || query.has('q') ? readKeyword(query.get('q')) : null;
    const source = detail ? (keyword ? { query: keyword, popular: false } : contextFor(noteId)) : null;
    const key = detail ? 'note:' + noteId + '|' + (keyword ?? '') : 'query:' + keyword;
    const existing = entries.get(key);
    if (active !== key && (!existing || now() - existing.updated >= (existing.error || existing.data?.status === 'unavailable' ? interval : ttl))) {
      if (active || externallyBusy || !canRefresh()) fail('麦田小红书另有浏览器操作正在运行', 409);
      const elapsed = now() - lastStart;
      if (elapsed < interval) fail('站内研究每 30 秒最多发起一次页面读取，已有缓存可立即读取', 429,
        Math.ceil((interval - elapsed) / 1000));
      lastStart = now();
      active = key;
      void (async () => {
        let data = existing?.data ?? null;
        let error = null;
        try {
          const result = await collect({ query: keyword, noteId, source });
          if (result?.error) throw new Error(result.error);
          if (!result?.fetchedAt || !['ok', 'empty', 'unavailable'].includes(result.status) ||
              (detail ? result.status === 'ok' && result.note?.noteId !== noteId : !Array.isArray(result.items))) {
            throw new Error('站内研究回执不完整');
          }
          data = result;
        } catch (cause) {
          error = cause.killed ? '小红书站内读取超时' : redactor(String(cause.message).slice(0, 350));
        } finally {
          entries.delete(key);
          entries.set(key, { query: keyword, data, error, updated: now() });
          if (entries.size > entryLimit) entries.delete(entries.keys().next().value);
          active = null;
        }
      })();
    }
    const entry = entries.get(key);
    return { status: active === key ? 'loading' : entry?.error ? 'error' : entry?.data?.status,
      fetchedAt: entry?.data?.fetchedAt ?? null, refreshing: active === key, error: entry?.error ?? null,
      stale: !entry?.data || now() - Date.parse(entry.data.fetchedAt) >= ttl,
      ...(detail ? { url: publicOrigin + '/explore/' + noteId, note: entry?.data?.note ?? null } :
        { query: keyword, sort, sortLabel: entry?.data?.sortLabel ?? null, items: entry?.data?.items.slice(0, Number(limit)) ?? [] }) };
  }
  return { read, busy: () => active !== null };
}
