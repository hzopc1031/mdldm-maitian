import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
import {createTopicStore} from '../src/x-topics.mjs';
import {createTopicBoard} from '../src/x-topics-http.mjs';
import {reviewTargets,topicSlot} from '../src/x-topics-schedule.mjs';

const home=fs.mkdtempSync(path.join(os.tmpdir(),'maitian-topic-schedule-'));
const at=(h,m,s=0)=>Date.UTC(2026,11,13,h-8,m,s);
const iso=t=>new Date(t).toISOString();
const minute=60_000;
const id='x-'+'a'.repeat(24),other='x-'+'b'.repeat(24);
const acct={id,handle:'owner'},second={id:other,handle:'second'};
const listUrl='https://x.com/i/lists/20261213',query='(Claude OR Codex OR Gemini) lang:zh';
const queue=path.join(home,'drive-x-queue'),replies=path.join(home,'x-replies');
fs.mkdirSync(queue);fs.mkdirSync(replies);
const sendLock=path.join(queue,'send.lock'),replyLock=path.join(replies,'run.lock');
const store=createTopicStore(home);
let now=at(7,16),requests=[],busy=false,free=true,error=null,accounts=[acct,second],waitAtPort;
const post=(n,m,extra={})=>({url:'https://x.com/user'+n+'/status/'+n,authorHandle:'user'+n,
  createdAt:iso(at(4,0)),content:'独立样例 '+String.fromCharCode(65+n).repeat(10)+' '+(n**4)+' 工具记录',
  metrics:{views:m,likes:10,bookmarks:n},...extra});
const sample=(posts,t=now)=>({ok:true,accountId:id,handle:'owner',sampledAt:iso(t),posts});
const first=store.capture(sample([post(1,1000)],at(5,0)),{source:'list',listUrl});
store.capture(sample([post(2,12)],at(5,0)),{source:'search_top',query});
const board=()=>createTopicBoard({home,accounts:()=>accounts,
  scheduling:{busy:()=>busy,portsFree:async()=>{if(waitAtPort)await waitAtPort;return free;},clock:()=>now},
  collect:async(input,{automatic})=>{
    requests.push(input);
    assert(automatic);assert.equal(input.accountId,id);
    if(error)throw Object.assign(new Error('private'),{code:error});
    if(input.postUrls)return sample(input.postUrls.map(url=>post(+url.split('/').pop(),1783)));
    return sample([post(1,1500)]);
  },
  redact:v=>v,send:(res,status,data)=>{res.writeHead(status);res.end(JSON.stringify(data));}
});
let api=board();
const server=http.createServer((req,res)=>api(req,res,new URL(req.url,'http://localhost')));
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
async function call(body,accountId=id,origin=base) {
  const res=await fetch(base+'/api/x-topics?accountId='+accountId,body?{
    method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({accountId,...body})}:{});
  return {status:res.status,...await res.json()};
}
async function toggle(enabled,extra={},accountId=id,origin=base) {
  const {plan}=await call(null,accountId);
  return call({op:'schedule',enabled,query,listUrl,scheduleRevision:plan.revision,...extra},accountId,origin);
}
try{
  const windows={list:0,search_top:0,search_latest:0,review:0};
  for(let m=0;m<1440;m++){
    const slot=topicSlot(at(0,m));
    if(!slot)continue;
    windows[slot.source]++;
    assert(m>=420 && [17,43].includes(m%60));
    for(const gemini of [0,3,5,8,10,12,22,25,30,38,48,50,52])
      assert(Math.abs(m%60-gemini)>=5);
  }
  assert.deepEqual(windows,{list:9,search_top:4,search_latest:4,review:17});
  const slow=Array.from({length:24},(_,h)=>topicSlot(at(h,17),2)).filter(Boolean);
  assert.deepEqual(slow.map(t=>t.source),['list','search_top','list','search_latest','list','search_top','list','search_latest','list']);
  assert.equal(topicSlot(at(8,43),2),null);
  assert.equal(topicSlot(at(23,43),2).source,'review');
  now=at(7,17);
  await api.tick();
  assert.equal(requests.length,0);
  now=at(7,16);
  assert.equal((await toggle(true,{},id,'http://other.invalid')).status,403);
  assert.equal((await toggle(true,{query:'unseen'})).status,400);
  assert.equal((await toggle(true,{interval:0})).status,400);
  const enabled=await toggle(true);
  assert.equal(enabled.plan.enabled,true);
  assert.equal(enabled.plan.next[0].at,iso(at(7,17)));
  assert((await call(null,other)).plan.blocked);
  assert.equal((await toggle(true,{},other)).status,409);
  const before=await call();
  now=at(7,17,9);
  const events=await Promise.all([api.tick(),api.tick(),api.tick()]);
  assert.equal(events.filter(Boolean).length,1);
  assert.equal(events[0].result,'ok');
  assert.equal(requests.length,1);assert.equal(requests[0].source,'list');
  assert.equal(requests[0].limit,20);assert.equal(requests[0].lang,'all');
  api=board();await api.tick();
  now=at(7,18);await api.tick();
  assert.equal(requests.length,1);
  const after=await call();
  assert.equal(after.runs[0].automatic,true);
  assert.deepEqual(before.sources,after.sources);
  assert.equal(after.topics[0].posts[0].samples,2);
  assert.equal((await toggle(false,{scheduleRevision:enabled.plan.revision})).status,409);
  const save={op:'save',topicId:'1',revision:before.revision,editRevision:0,owner:'mine',title:'试写',note:'采样期间编辑'};
  assert.equal((await call(save)).status,200);
  assert.equal((await call({...save,note:'旧窗口'})).status,409);
  now=at(7,43);
  assert.equal((await api.tick()).result,'ok');
  assert.deepEqual(requests[1].postUrls,[post(2).url]);
  assert.equal(requests[1].includeProfile,false);
  assert.equal((await call()).topics[0].note,save.note);
  now=at(8,17);await api.tick();
  assert.equal(requests.at(-1).source,'search_top');assert.equal(requests.at(-1).query,query);
  assert.equal(requests.at(-1).lang,'zh');
  now=at(10,17);await api.tick();
  assert.equal(requests.at(-1).source,'search_latest');
  assert.equal(requests.length,4); // no backfill of missed slots
  for(const [h,lock] of [[11,sendLock],[12,replyLock]]){
    now=at(h,17);fs.writeFileSync(lock,'other');
    assert.equal((await api.tick()).result,'skip');
    assert.equal(fs.readFileSync(lock,'utf8'),'other');fs.unlinkSync(lock);
  }
  now=at(13,17);busy=true;assert.equal((await api.tick()).result,'skip');busy=false;
  now=at(14,17);free=false;assert.equal((await api.tick()).result,'skip');free=true;
  now=at(15,17);
  const batch=path.join(queue,'batch.json');
  fs.writeFileSync(batch,'{}');fs.utimesSync(batch,new Date(now),new Date(now));
  assert.equal((await api.tick()).result,'skip');
  const receipt=path.join(queue,'receipt.json');
  fs.writeFileSync(receipt,JSON.stringify({driveFileId:'test',stage:'draft_unknown'}));
  now=at(15,43);
  assert.match((await api.tick()).message,/待核验/);
  fs.writeFileSync(receipt,JSON.stringify({driveFileId:'test',stage:'archive_complete'}));
  now=at(16,17);
  let release;
  waitAtPort=new Promise(resolve=>{release=resolve;});
  const waiting=api.tick();
  assert.equal((await toggle(false)).plan.enabled,false);
  release();assert.equal((await waiting).result,'skip');waitAtPort=null;
  assert.equal(requests.length,4);
  now=at(17,17);await api.tick();assert.equal(requests.length,4);
  await toggle(true);
  error='BUSY';now=at(18,17);assert.equal((await api.tick()).result,'skip');
  error='X_RATE_LIMITED';now=at(19,17);assert.equal((await api.tick()).result,'error');
  assert.equal((await call()).plan.enabled,false);
  now=at(20,17);await api.tick();assert.equal(requests.length,6);
  error='X_FEED_UNAVAILABLE';await toggle(true);
  for(let h=21;h<=23;h++){now=at(h,17);assert.equal((await api.tick()).result,'error');}
  assert.equal((await call()).plan.enabled,false);
  error=null;await toggle(true);
  now=at(24,0);assert.equal(await api.tick(),undefined);
  now=at(31,17);accounts=[second];
  assert.equal((await api.tick()).message,'ACCOUNT_CHANGED');
  accounts=[acct,second];assert.equal((await call()).plan.enabled,false);
  assert.equal((await call(null,other)).topics.length,0);
  assert(!JSON.stringify((await call()).plan.events).includes('private'));
  const light=await toggle(true,{interval:2});
  assert.equal(light.plan.interval,2);
  now=at(32,17);assert.equal(await api.tick(),undefined);
  assert.equal((await call()).plan.next[0].at,iso(at(33,17)));
  const model=structuredClone(first);
  model.topics=Array.from({length:15},(_,i)=>{
    const t=structuredClone(first.topics[0]);
    const p=t.posts[0];t.id=p.id=String(i);p.history[0].views=1000+i*100;
    if(i===0)t.owner='mine';
    if(i===14)t.owner='skip';
    if(i===13)p.repost=true;
    if(i===12)p.history[0].at=iso(at(9,30));
    if(i===11)p.history[0].views=null;
    if(i===10)p.createdAt=iso(at(-40,0));
    return t;
  });
  const picks=reviewTargets(model,at(10,0));
  assert.equal(picks.length,6);assert(picks.includes('0'));assert(!picks.some(id=>Number(id)>=10));
  assert.deepEqual(reviewTargets(model,at(60,0)),[]);
  console.log('TOPIC SCHEDULE PASS · 34 Shanghai windows, 3 sources, review eligibility, simultaneous ticks, restart, pause, stale edits, send/reply locks, staging, browser, account isolation, rate limits and failure stop');
}finally{
  server.close();server.closeAllConnections();
  fs.rmSync(home,{recursive:true,force:true});
}
