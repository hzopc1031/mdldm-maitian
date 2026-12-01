import assert from 'node:assert/strict';
import { commentUrl } from '../src/comment-service.mjs';
import { followUpAnchors, takeAfter, verifiedFollowUp } from '../src/x-reply-followups.mjs';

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
console.log('x-reply-followups-selftest passed');
