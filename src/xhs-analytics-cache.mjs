import fs from 'node:fs';
import path from 'node:path';
import { isReviewRejected, locateModerationText } from './xhs-moderation.mjs';

const defaultAgeMs = 15 * 60_000;
const xhsId = /^[a-f0-9]{24}$/i;
const badQuery = message => { throw Object.assign(Error(message), { status: 400 }); };

function options(query) {
  const refresh = query.get('refresh');
  const noteId = query.get('noteId');
  const sort = query.get('sort') ?? 'latest';
  const limit = query.get('limit') ?? '10';
  if (refresh !== null && refresh !== '1') badQuery('refresh 只接受 1');
  if (noteId !== null && !xhsId.test(noteId)) badQuery('noteId 须为小红书公开作品 ID');
  if (!['latest', 'top'].includes(sort) || !/^(1\d|20)$/.test(limit)) badQuery('sort 仅支持 latest/top，limit 须为 10–20');
  return { refresh: refresh === '1', noteId: noteId?.toLowerCase() ?? null, sort, limit: Number(limit) };
}

export function linkAnalyticsNotes(notes, publishing) {
  const exact = new Map();
  const titles = new Map();
  const noteTotals = new Map();
  for (const n of notes) {
    if (n.title) noteTotals.set(n.title, (noteTotals.get(n.title) ?? 0) + 1);
  }
  for (const r of publishing) {
    if (r.noteId) exact.set(r.noteId, exact.has(r.noteId) ? null : r.id);
    if (r.title) titles.set(r.title, titles.has(r.title) ? null : r);
  }
  return notes.map(n => {
    const direct = exact.get(n.noteId);
    if (exact.has(n.noteId)) return { ...n, publishId: direct, linkedBy: direct ? 'noteId' : null };
    const same = noteTotals.get(n.title) === 1 ? titles.get(n.title) : null;
    const at = new Date(same?.publishedAt ?? same?.scheduledFor ?? '');
    const valid = same && (!same.noteId || !n.noteId) && Number.isFinite(at.getTime()) &&
      new Date(at.getTime() + 28_800_000).toISOString().slice(0,16).replace('T',' ') === n.platformTime;
    return { ...n, publishId: valid ? same.id : null, linkedBy: valid ? 'title-and-minute' : null };
  });
}

export function createXhsAnalyticsCache({ workspace, account, getPublished, collect, canRefresh,
  moderationDraft = async () => null, redactor = value => value }) {
  const file = path.join(workspace, 'analytics.json');
  let currentRequest = null;
  let error = null;
  const load = () => {
    try {
      const data = JSON.parse(fs.readFileSync(file,'utf8'));
      return data.account === account && Array.isArray(data.notes) ? data : null;
    } catch {
      return null;
    }
  };
  const write = data => {
    const stage = file + '.' + process.pid;
    try {
      fs.writeFileSync(stage, JSON.stringify(data), { mode: 0o600 });
      fs.renameSync(stage, file);
    } finally {
      fs.rmSync(stage, { force: true });
    }
  };
  function read(query) {
    const picked = options(query);
    const cached = load();
    const key = (picked.noteId ?? '') + '|' + picked.sort;
    if (picked.refresh && currentRequest && currentRequest !== key)
      throw Object.assign(Error('另一篇小红书样本正在刷新'), { status:409 });
    if (picked.refresh && !currentRequest) {
      if (!canRefresh()) throw Object.assign(Error('小红书另有操作正在运行'), { status:409 });
      currentRequest = key;
      error = null;
      void (async () => {
        try {
          const sampled = await collect({ noteId: picked.noteId, sort: picked.sort, limit: 20 });
          if (sampled?.error) throw Error(sampled.error);
          if (sampled?.account !== account || !Number.isFinite(Date.parse(sampled.fetchedAt)) ||
              !sampled.accountMetrics || !Array.isArray(sampled.notes)) throw Error('创作中心数据不完整或账号不匹配');
          const { commentSample, ...snapshot } = sampled;
          const prior = load();
          const priorDetails = new Map((prior?.notes ?? []).filter(n => n.noteId && isReviewRejected(n.status))
            .map(n => [n.noteId, n.moderationDetail]));
          const notes = await Promise.all(snapshot.notes.map(async note => {
            if (!isReviewRejected(note.status)) return note;
            const next = note.moderationDetail;
            const moderationDetail = note.noteId && next?.noteId === note.noteId
              ? locateModerationText(next, await moderationDraft(note.noteId))
              : priorDetails.get(note.noteId) ?? null;
            return { ...note, moderationDetail };
          }));
          const entries = Object.entries(prior?.commentSamples ?? {});
          if (commentSample?.noteId) entries.push([commentSample.noteId + '|' + picked.sort,
            { ...commentSample, fetchedAt: sampled.fetchedAt }]);
          write({ ...snapshot, notes, defaultNoteId: (picked.noteId ? prior?.defaultNoteId : commentSample?.noteId) ?? null,
            commentSamples: Object.fromEntries(entries.slice(-80)) });
        } catch (cause) {
          error = cause.killed ? '小红书采集超时，保留上次缓存' : redactor(String(cause.message).slice(0,450));
        } finally {
          currentRequest = null;
        }
      })();
    }
    const commentId = picked.noteId ?? cached?.defaultNoteId;
    const sample = commentId ? cached?.commentSamples?.[commentId + '|' + picked.sort] : null;
    const comments = sample ? { ...sample, stale: Date.now() - Date.parse(sample.fetchedAt) > defaultAgeMs,
      items: sample.items.slice(0,picked.limit) } : { noteId: commentId ?? null, status: commentId ? 'not_cached' : 'no_candidate', items: [] };
    const notes = cached ? linkAnalyticsNotes(cached.notes, getPublished()).map(note => {
      const sample = cached.commentSamples?.[note.noteId + '|top'];
      return sample ? { ...note, topComments: sample.items.slice(0, picked.limit),
        topCommentsStatus: sample.status, topCommentsFetchedAt: sample.fetchedAt } : note;
    }) : [];
    return { enabled: true, account, fetchedAt: cached?.fetchedAt ?? null, refreshing: currentRequest !== null, error,
      stale: !cached || Date.now() - Date.parse(cached.fetchedAt) > defaultAgeMs,
      accountMetrics: cached?.accountMetrics ?? null, contentAnalysis: cached?.contentAnalysis ?? null,
      contentCoverage: cached?.contentCoverage ?? null, managerCoverage: cached?.managerCoverage ?? null,
      notes, comments };
  }
  return { read, busy: () => currentRequest !== null };
}
