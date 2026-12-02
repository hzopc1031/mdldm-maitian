import assert from 'node:assert/strict';
import { commentUrl } from '../src/comment-service.mjs';
import { inReplyWindow, maxRepliesPerThread, notificationReply, notificationSource, readAllNotifications, readNotificationReply } from '../src/x-reply-notifications.mjs';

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
  author:first.authorHandle, original:first.content, postedAt:first.createdAt, ownReplyCount:0});
assert.deepEqual(resolve([root, first, prior, next]).candidate.followUp, {parentUrl:prior.url,parentContent:prior.content});
assert.equal(resolve([root, first, prior, next]).candidate.ownReplyCount,1);
assert.equal(resolve([card('other', 50, 0), prior, next]).status, 'unrelated');
assert.equal(resolve([root, first, next]).status, 'unrelated');
assert.equal(resolve([card('other', 90, 0)]).status, 'unrelated');
assert.equal(resolve([first]).status, 'incomplete');
assert.equal(resolve([root, first, prior, next], next, [1.5]).status, 'incomplete');
assert.equal(resolve([root, first, {...prior,isTruncated:true}, next]).status, 'incomplete');
assert.equal(resolve([root, first, prior]).status, 'incomplete');
assert.equal(resolve([root, {...first,ad:true}]).status, 'incomplete');
assert.equal(resolve([root, {...first,isTruncated:true}]).status, 'incomplete');

// Count only the account's replies leading to this focused comment, including manually posted replies.
const longThread = [root,...Array.from({length:11},(_,i) => card(i % 2 ? owner : 'reader',101+i,i+1))];
const wouldSkip = (cards, focus) => resolve(cards,focus).candidate.ownReplyCount >= maxRepliesPerThread;
assert.equal(maxRepliesPerThread,4);
assert.equal(resolve(longThread,longThread[7]).candidate.ownReplyCount,3);
assert.equal(wouldSkip(longThread,longThread[7]),false);
assert.equal(resolve(longThread,longThread[9]).candidate.ownReplyCount,4);
assert.equal(wouldSkip(longThread,longThread[9]),true);
assert.equal(wouldSkip(longThread,longThread[11]),true);
assert.equal(resolve(longThread,longThread[1]).candidate.ownReplyCount,0);
assert.equal(resolve(longThread,longThread[9],[3.5]).status,'incomplete');
assert.equal(resolve(longThread.slice(2),longThread[9]).status,'incomplete');
assert.equal(resolve(longThread.map(c=>({...c,cell:c.cell+1})),longThread[9],[0]).status,'incomplete');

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
const now = Date.UTC(2026,11,1,12);
const options = { now, wait:async () => {} };
const feed = await readAllNotifications(feedPage, owner, {headIds:[first.id], historyScan:{checkedAt:now,windowHours:72}}, options);
assert.deepEqual(feed.cards.map(c => c.id), [first.id,next.id]);
assert.equal(feed.reachedCheckpoint,true);
assert.deepEqual(feed.headIds,[first.id,next.id]);
await assert.rejects(readAllNotifications({goto:async()=>{},evaluate:async () => ({handle:'other'})}, owner, {}), {code:'IDENTITY'});

const hour = 3600_000;
assert.equal(inReplyWindow(new Date(now - 72 * hour).toISOString(), now),true);
assert.equal(inReplyWindow(new Date(now - 72 * hour - 1).toISOString(), now),false);
assert.equal(inReplyWindow(undefined,now),false);
assert.equal(inReplyWindow(new Date(now + 1).toISOString(),now),false);
const freshOnOldPost = resolve([{...root,createdAt:new Date(now - 15 * 24 * hour).toISOString()},first]);
assert.equal(inReplyWindow(freshOnOldPost.candidate.postedAt,now),true);
const historyCard = (id, hoursAgo) => card('reader', id, 0, {createdAt:new Date(now - hoursAgo * hour).toISOString()});
function historyPage(rows, loadingAtEnd = false) {
  let i = 0;
  return {
    async goto() { i = 0; },
    async evaluate(fn) {
      const c = rows[i];
      switch (fn.name) {
        case 'visibleXIdentity': return {handle:owner};
        case 'xReadView': return {url:'https://x.com/notifications', cards:[c]};
        case 'notificationPanel': return {all:true, rows:1, loading:loadingAtEnd && i === rows.length - 1, postIds:[c.id]};
        case 'scrollXRead': if (i === rows.length - 1) return false; i++; return true;
        default: throw Error('Unexpected page operation ' + fn.name);
      }
    },
  };
}
const oldRows = [0,0.5,80,2,3,4,30,71.9,72,72.1,75,80].map((age,i) => historyCard(300+i,age));
for (const history of [{}, {headIds:['301'],historyScan:{checkedAt:now}},
  {headIds:['301'],historyScan:{checkedAt:now-12*hour,windowHours:72}},
  {headIds:['ancient'],historyScan:{since:now-168*hour,pages:48}}]) {
  const recovery = await readAllNotifications(historyPage(oldRows),owner,history,options);
  assert.deepEqual(recovery.cards.map(c=>c.id),['300','301','303','304','305','306','307','308']);
  assert.equal(recovery.historyComplete,true);
  assert.equal(recovery.reachedCheckpoint,true);
  assert.deepEqual(recovery.historyScan,{checkedAt:now,windowHours:72});
}
const burst = Array.from({length:102},(_,i)=>historyCard(500+i,i < 99 ? i/2 : i));
const partial = await readAllNotifications(historyPage(burst),owner,{headIds:['501']},options);
assert.equal(partial.reachedCheckpoint,true);
assert.equal(partial.historyComplete,false);
assert.equal(partial.historyScan.since,now - 72*hour);
const resumed = await readAllNotifications(historyPage(burst),owner,partial,{...options,now:now + hour});
assert.equal(resumed.historyComplete,true);
assert.ok(resumed.cards.some(c=>c.id === '598'));
assert.ok(resumed.cards.every(c=>inReplyWindow(c.postedAt,now+hour)));
const short = [historyCard(700,1),historyCard(701,2)];
assert.equal((await readAllNotifications(historyPage(short),owner,{},options)).historyComplete,true);
assert.equal((await readAllNotifications(historyPage(short,true),owner,{},options)).historyComplete,false);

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
console.log('X NOTIFICATION REPLIES PASS: selected feed, checkpoint overlap, identity, direct replies, follow-ups, reply depth, gaps and late-loading detail.');
