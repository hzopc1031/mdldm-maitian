import assert from 'node:assert/strict';
import { commentUrl } from '../src/comment-service.mjs';
import { followUpAnchors, takeAfter, verifiedFollowUp } from '../src/x-reply-followups.mjs';
import { replyRootGroup } from '../src/x-reply-roots.mjs';

const status = (handle, id) => commentUrl('https://x.com/' + handle + '/status/' + id);
const owner = 'owner';
const root = status(owner, '10');
const firstComment = status('alice', '11');
const previousReply = status(owner, '12');
const newComment = status('alice', '13');
const laterReply = status(owner, '14');
const laterComment = status('bob', '15');
const otherBranch = status('bob', '16');
const manualReply = status(owner, '17');

const sent = (reply, source = root) => ({ state: 'sent', account: owner, root: source, url: reply.url });
const anchors = followUpAnchors(root, [
  sent(previousReply), sent(laterReply), { ...sent(manualReply), state: 'unknown' },
  { ...sent(otherBranch), account: 'bob' }, sent(status(owner, '20'), status(owner, '9')),
], [root, previousReply, manualReply, newComment]);
assert.deepEqual(anchors, [manualReply, laterReply, previousReply]);
assert.deepEqual(takeAfter(anchors, null, 1), [manualReply]);
assert.deepEqual(takeAfter(anchors, manualReply.id, 2), [laterReply, previousReply]);
assert.deepEqual(takeAfter(anchors, previousReply.id, 1), [manualReply]);
assert.deepEqual(takeAfter(anchors, '999', 1), [manualReply]);

const card = (post, index) => ({ ...post, authorHandle: post.handle, conversation: true, cell: index * 2,
  content: 'text ' + post.id, createdAt: new Date(Date.UTC(2026, 11, 1, 0, 0, index)).toISOString() });
const chain = [root, firstComment, previousReply, newComment, laterReply, laterComment].map(card);
const first = { url: newComment.url, cards: chain, gaps: [] };
assert.deepEqual(verifiedFollowUp(first, root, newComment, previousReply),
  { parentUrl: previousReply.url, parentContent: 'text 12' });
const next = { ...first, url: laterComment.url };
assert.equal(verifiedFollowUp(next, root, laterComment, laterReply)?.parentUrl, laterReply.url);
assert.equal(verifiedFollowUp(next, root, laterComment, previousReply), null);
assert.equal(verifiedFollowUp(first, root, newComment, root), null);
assert.equal(verifiedFollowUp(first, root, newComment, firstComment), null);
assert.equal(verifiedFollowUp({ ...first, gaps: [5] }, root, newComment, previousReply), null);
assert.equal(verifiedFollowUp({ ...first, cards: chain.slice(1) }, root, newComment, previousReply), null);
assert.equal(verifiedFollowUp({ ...first, cards: [...chain, chain[2]] }, root, newComment, previousReply), null);
assert.equal(verifiedFollowUp({ ...first, cards: chain.map((item, i) =>
  i === 2 ? { ...item, isTruncated: true } : item) }, root, newComment, previousReply), null);
assert.equal(verifiedFollowUp({ ...first, cards: [chain[0], chain[1], chain[2], card(otherBranch, 3), ...chain.slice(3)] },
  root, newComment, previousReply), null);
assert.equal(verifiedFollowUp({ ...first, url: otherBranch.url }, root, newComment, previousReply), null);

const registered = Array.from({ length: 12 }, (_, i) => ({ verifiedUrl: status(owner, String(100 - i)).url }));
const urls = rows => rows.map(row => row.verifiedUrl);
const firstGroup = replyRootGroup(registered, registered[9].verifiedUrl);
assert.deepEqual(firstGroup.selected, [...registered.slice(9), ...registered.slice(0, 2)]);
assert.equal(firstGroup.hasMore, true);
const extraGroup = replyRootGroup(registered, firstGroup.nextCursor, urls(firstGroup.selected));
assert.deepEqual(extraGroup.selected, registered.slice(2, 7));
assert.equal(extraGroup.nextCursor, registered[7].verifiedUrl);

const sevenRoots = registered.slice(0, 7);
const firstOfSeven = replyRootGroup(sevenRoots, registered[4].verifiedUrl);
const extraOfSeven = replyRootGroup(sevenRoots, firstOfSeven.nextCursor, urls(firstOfSeven.selected));
assert.deepEqual(extraOfSeven.selected, sevenRoots.slice(2, 4));
assert.equal(extraOfSeven.nextCursor, registered[4].verifiedUrl);
assert.equal(extraOfSeven.hasMore, false);
assert.equal(new Set(urls([...firstOfSeven.selected, ...extraOfSeven.selected])).size, sevenRoots.length);
assert.equal(replyRootGroup(registered.slice(0, 5)).hasMore, false);
assert.deepEqual(replyRootGroup([], undefined).selected, []);

console.log('x-reply-followups-selftest passed');
