import assert from 'node:assert/strict';
import { commentUrl } from '../src/comment-service.mjs';
import { notificationReply, notificationSource, readAllNotifications, readNotificationReply } from '../src/x-reply-notifications.mjs';

const owner = 'pursuit66666';
const card = (author, id, cell, changes = {}) => ({
  authorHandle:author, id:String(id), cell, url:'https://x.com/' + author + '/status/' + id,
  content:'body ' + id, createdAt:new Date(Date.UTC(2026, 11, 1, 0, cell)).toISOString(),
  conversation:true, isReply:cell > 0, isRetweet:false, ad:false, isTruncated:false, ...changes,
});
const root = card(owner, 10, 0), first = card('one', 11, 1), prior = card(owner, 12, 2), next = card('two', 13, 3);
const view = (cards, target = cards.at(-1), gaps = []) => ({url:target.url, cards, gaps});
const resolve = (cards, target = cards.at(-1), gaps = []) => notificationReply(view(cards, target, gaps), commentUrl(target.url), owner);
assert.deepEqual(resolve([root, first]).candidate, {source:notificationSource, id:first.id, targetUrl:first.url, rootUrl:root.url,
  author:first.authorHandle, original:first.content, postedAt:first.createdAt});
assert.deepEqual(resolve([root, first, prior, next]).candidate.followUp, {parentUrl:prior.url,parentContent:prior.content});
assert.equal(resolve([card('other', 50, 0), prior, next]).status, 'unrelated');
assert.equal(resolve([root, first, next]).status, 'unrelated');
assert.equal(resolve([card('other', 90, 0)]).status, 'unrelated');
assert.equal(resolve([first]).status, 'incomplete');
assert.equal(resolve([root, first, prior, next], next, [1.5]).status, 'incomplete');
assert.equal(resolve([root, first, {...prior,isTruncated:true}, next]).status, 'incomplete');
assert.equal(resolve([root, first, prior]).status, 'incomplete');
assert.equal(resolve([root, {...first,ad:true}]).status, 'incomplete');
assert.equal(resolve([root, {...first,isTruncated:true}]).status, 'incomplete');

const offFeed = card('other', 51, 0);
const ad = card('promoted', 52, 1, {ad:true}), repost = card('reposter', 53, 2, {isRetweet:true});
let pageIndex = 0;
const pages = [
  {cards:[first,root,offFeed,ad,repost],postIds:[first.id,root.id,ad.id,repost.id]},
  {cards:[first,next],postIds:[first.id,next.id]},
];
const feedPage = {
  async goto(url) { assert.equal(url,'https://x.com/notifications'); },
  async evaluate(fn) {
    const p = pages[pageIndex];
    switch (fn.name) {
      case 'visibleXIdentity': return {handle:owner};
      case 'xReadView': return {url:'https://x.com/notifications',cards:p.cards};
      case 'notificationPanel': return {all:true, rows:p.cards.length,postIds:p.postIds};
      case 'scrollXRead': pageIndex = Math.min(pageIndex + 1, pages.length - 1); return true;
      default: throw Error('Unexpected page operation ' + fn.name);
    }
  },
};
const feed = await readAllNotifications(feedPage, owner, {headIds:[first.id]});
assert.deepEqual(feed.cards.map(c => c.id), [first.id,next.id]);
assert.equal(feed.reachedCheckpoint,true);
assert.deepEqual(feed.headIds,[first.id,next.id]);
await assert.rejects(readAllNotifications({goto:async()=>{},evaluate:async () => ({handle:'other'})}, owner, {}), {code:'IDENTITY'});

let detailReads = 0;
const detailPage = {
  async goto(url) { assert.equal(url, first.url); },
  async evaluate(fn) {
    switch (fn.name) {
      case 'visibleXIdentity': return {handle:owner};
      case 'xReadView': return ++detailReads === 1 ? view([first]) : view([root,first]);
      case 'commentPageView': return {url:first.url,cards:[{id:first.id,handle:first.authorHandle,content:first.content}]};
      default: throw Error('Unexpected detail operation ' + fn.name);
    }
  },
};
assert.equal((await readNotificationReply(detailPage,owner,first.url)).candidate.rootUrl,root.url);
assert.equal(detailReads,2);
console.log('X NOTIFICATION REPLIES PASS: selected feed, checkpoint overlap, duplicates, identity, direct replies, follow-ups, other authors, gaps and late-loading detail.');
