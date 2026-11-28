import { parseVisibleNumber } from './l1-xhs-dom.mjs';

export const publicOrigin = 'https://www.xiaohongshu.com';

export function readPublicNote(noteId, advance) {
  if (location.origin !== 'https://www.xiaohongshu.com' || location.pathname !== '/explore/' + noteId) return null;
  const visible = e => e?.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const titleNode = document.querySelector('.note-container #detail-title');
  const bodyNode = document.querySelector('.note-container #detail-desc');
  if (!visible(titleNode) && !visible(bodyNode)) return null;
  const title = titleNode?.innerText.trim() || null;
  const body = bodyNode?.innerText.trim() || '';
  const topics = [...new Set([...bodyNode?.querySelectorAll('a.tag,a[href*="/search_result"]') ?? []]
    .filter(visible).map(item => item.innerText.trim()).filter(text => text.startsWith('#')))];
  const root = document.querySelector('.note-container .comments-container,.note-container .comment-container');
  const parents = visible(root) ? [...root.querySelectorAll('.parent-comment')].filter(visible).slice(0, 60) : [];
  const comments = parents.flatMap(parent => {
    const item = parent.querySelector('.comment-item');
    const text = item?.querySelector('.content .note-text,.content .comment-text,.content')?.innerText.trim();
    if (!text) return [];
    const liked = item.querySelector('.like-wrapper .count,.like .count')?.innerText.trim();
    const time = item.querySelector('.date span,.comment-date span,.date')?.innerText.trim();
    return [{ text: text.slice(0, 500), liked, time }];
  });
  if (advance && comments.length < 60) parents.at(-1)?.scrollIntoView({ block: 'end' });
  const counts = document.querySelector('.note-container .engage-bar, .note-container .interact-container');
  const empty = visible(root) && !parents.length && /暂无评论|还没有评论/.test(root.innerText);
  return { title, body: body.slice(0, 8000), topics, comments, empty,
    likes: counts?.querySelector('.like-wrapper .count')?.innerText.trim(),
    collects: counts?.querySelector('.collect-wrapper .count')?.innerText.trim() };
}

function timestamp(text, now) {
  if (text === '刚刚') return now;
  const rel = String(text ?? '').match(/^(\d+)\s*(分钟|小时|天)前$/);
  if (rel) return now - Number(rel[1]) * ({分钟:60_000,小时:3600_000,天:86_400_000}[rel[2]]);
  if (text === '昨天') return now - 86_400_000;
  const date = String(text ?? '').match(/^(?:(\d{4})-)?(\d{1,2})-(\d{1,2})(?:\s+(\d{2}:\d{2}))?/);
  if (!date) return null;
  const stamp = year => Date.parse(year + '-' + date[2].padStart(2,'0') + '-' + date[3].padStart(2,'0') + 'T' + (date[4] ?? '00:00') + ':00+08:00');
  const year = Number(new Date(now + 28_800_000).toISOString().slice(0,4));
  const today = stamp(date[1] ?? year);
  const out = date[1] || today <= now ? today : stamp(year-1);
  return Number.isFinite(out) && out <= now ? out : null;
}

export function rankComments(rows, sort, limit, now = Date.now()) {
  const prepared = rows.map(r => ({ text: r.text, likes: parseVisibleNumber(r.liked), timeLabel: r.time || null,
    time: timestamp(r.time, now) }));
  const field = sort === 'top' ? 'likes' : 'time';
  const known = prepared.filter(r => r[field] !== null).length;
  if (known) prepared.sort((a,b) => (b[field] ?? -Infinity) - (a[field] ?? -Infinity));
  return { items: prepared.slice(0,limit).map(({ text, likes, timeLabel }) => ({ text, likes, timeLabel })),
    order: known === prepared.length ? sort : known ? sort + '-known' : 'page-order', sampled: prepared.length };
}
