import { commentUrl } from './comment-service.mjs';
import { confirmedParent } from './x-read.mjs';

export function followUpAnchors(root, records, cards) {
  const owned = new Map();
  const add = value => {
    if (!value) return;
    const reply = commentUrl(value);
    if (reply.handle === root.handle && reply.id !== root.id) owned.set(reply.id, reply);
  };
  for (const record of records) {
    if (record.state === 'sent' && record.account?.toLowerCase() === root.handle &&
        record.root?.url === root.url) add(record.url);
  }
  for (const card of cards) {
    if (card.handle === root.handle) add(card.url);
  }
  return [...owned.values()].sort((a, b) => b.id.length - a.id.length || b.id.localeCompare(a.id));
}

// Advance by ID so a disappearing item does not invalidate the saved rotation.
export function takeAfter(items, lastId, count) {
  if (!items.length) return [];
  const start = items.findIndex(item => item.id === lastId) + 1;
  return [...items.slice(start), ...items.slice(0, start)].slice(0, count);
}

export function verifiedFollowUp(view, root, target, parent) {
  if (view.url?.toLowerCase() !== target.url || parent.handle !== root.handle ||
      parent.id === root.id || target.handle === root.handle) return null;
  const focus = view.cards.find(card => card.id === target.id && card.authorHandle === target.handle &&
    card.conversation && Number.isInteger(card.cell) && !card.ad);
  if (!focus || confirmedParent(view, root, focus)?.toLowerCase() !== parent.url) return null;
  const previous = view.cards.find(card => card.id === parent.id && card.authorHandle === parent.handle);
  if (!previous?.content || previous.isTruncated || !Number.isFinite(Date.parse(previous.createdAt)) ||
      !(Date.parse(focus.createdAt) >= Date.parse(previous.createdAt))) return null;
  return { parentUrl: parent.url, parentContent: previous.content };
}
