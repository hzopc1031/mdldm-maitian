function ownPostUrl(value, handle) {
  if (typeof value !== 'string') return null;
  const match = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/([1-9]\d{0,24})$/.exec(value);
  return match?.[1].toLowerCase() === handle ? `https://x.com/${handle}/status/${match[2]}` : null;
}

export function manualReplyPosts(cards, ledgers, existing, handle) {
  const recorded = new Set(ledgers.filter(row => row.account === handle)
    .flatMap(row => [row.verifiedUrl, row.candidateUrl].map(url => ownPostUrl(url, handle))));
  const posts = new Map(existing.map(row => [row.verifiedUrl, row]));
  for (const card of cards) {
    const url = ownPostUrl(card.url, handle);
    const postedAt = Date.parse(card.createdAt);
    if (!url || recorded.has(url) || posts.has(url) || card.authorHandle !== handle ||
        card.isReply !== false || card.isRetweet !== false || card.ad || !Number.isFinite(postedAt)) continue;
    posts.set(url, { verifiedUrl: url, publishedAt: new Date(postedAt).toISOString() });
  }
  return [...posts.values()];
}

export function replyRoots(ledgers, manual, handle) {
  const roots = new Map();
  const known = new Set();
  for (const row of ledgers) {
    if (row.account !== handle) continue;
    const url = ownPostUrl(row.verifiedUrl, handle);
    const candidateUrl = ownPostUrl(row.candidateUrl, handle);
    if (url) known.add(url);
    if (candidateUrl) known.add(candidateUrl);
    if (url && row.stage === 'archive_complete' && Number.isFinite(Date.parse(row.publishedAt))) {
      roots.set(url, { verifiedUrl: url, publishedAt: row.publishedAt, source: 'drive' });
    }
  }
  for (const row of manual) {
    const url = ownPostUrl(row.verifiedUrl, handle);
    if (url && !known.has(url) && Number.isFinite(Date.parse(row.publishedAt))) {
      roots.set(url, { verifiedUrl: url, publishedAt: row.publishedAt, source: 'manual' });
    }
  }
  return [...roots.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}
