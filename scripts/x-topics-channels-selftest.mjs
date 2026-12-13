import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createTopicStore,present} from '../src/x-topics.mjs';
import {channelSlot,topicSlot,createTopicScheduler,reviewTargets} from '../src/x-topics-schedule.mjs';
import {channelQuery,lanes,mixedRank,techCandidates} from '../src/web/topic-channels.js';
import {summarize} from '../src/web/topics.js';
import {rankTopic} from '../src/web/topic-rank.js';

const day=Date.UTC(2026,11,12,16);
const minute=60000,at=(h,m)=>day+(h*60+m)*minute;
const iso=ms=>new Date(ms).toISOString();
const home=fs.mkdtempSync(path.join(os.tmpdir(),'maitian-x-channels-'));
const queue=path.join(home,'drive-x-queue');
const accounts=['main','first','second'].map((handle,i)=>({id:'x-'+String(i+1).repeat(24),handle}));
const store=createTopicStore(home);
const state=i=>store.load(accounts[i].id,accounts[i].handle);
let now=at(6,30),fail=false;
const runs=[];
const post=(id,content,author='author',views=1024)=>({authorHandle:author,content,url:'https://x.com/'+author+'/status/'+id,metrics:{views,bookmarks:40,likes:10,replies:2,reposts:7},createdAt:iso(at(5,0))});
const capture=(i,posts,source)=>store.capture({accountId:accounts[i].id,handle:accounts[i].handle,ok:true,posts,sampledAt:iso(now)},source);
const scheduler=()=>createTopicScheduler({home,accounts:()=>accounts,store,clock:()=>now,busy:()=>false,portsFree:async()=>true,
  async run(body,s,automatic){
    assert(automatic);
    runs.push([body,s.accountId]);
    if(fail)throw Object.assign(Error(),{code:'X_CHALLENGE'});
    return {...s,runs:[{scanned:1,added:1,updated:0}]};
  }});
const api=scheduler(),status=i=>api.status(accounts[i].id);
const configure=(i,opts)=>api.configure(state(i),{scheduleRevision:status(i).revision,...opts});
try {
  fs.mkdirSync(queue);
  const plan={listUrl:'https://x.com/i/lists/303393',query:'Claude OR Gemini'};
  capture(0,[post(1,'Claude 官方源码分析与 Agent SDK 调试记录')],{source:'search_latest',query:plan.query});
  capture(0,[post(2,'Codex 实测十个不同的提示词和调试建议')],{source:'list',listUrl:plan.listUrl});
  const news=post(4,'一部新电影定档并公布了首映礼的时间和票价');
  const life=post(5,'地铁上看见一只小猫，吃完早饭跟着主人一路蹦跳');
  capture(1,[news,life],{source:'search_top',query:'电影'});
  capture(1,[post(6,'Gemini 开源推理框架的工程化与编程实测', 'dev',900000)],{source:'links'});
  capture(2,[news,life,post(7,'这一届电影节的最佳影片，到底好在哪里','second'),post(8,'金马奖影帝回顾和几段获奖的采访')],{source:'links'});
  configure(0,{op:'schedule',enabled:true,...plan});
  assert.equal(status(1).canEnroll,true);
  configure(1,{op:'channel',tech:true});
  assert.throws(()=>configure(1,{op:'channel',tech:true}));
  assert.throws(()=>configure(2,{op:'channel',tech:false,scheduleRevision:0}));
  assert.throws(()=>configure(2,{op:'channel',tech:false,exampleId:'8'}));
  configure(2,{op:'channel',tech:false,exampleId:'7'});
  assert.equal(status(2).example.views,1024);
  assert.equal(status(0).query,plan.query);
  assert.equal(status(0).interval,1);
  assert.equal(status(1).next[0].lane,'everyday');
  assert.equal(status(2).next[0].lane,'shows');
  const visible=present(state(0));
  visible.topics[0].note='private';
  const [tech]=techCandidates(visible,now);
  assert.deepEqual(Object.keys(tech).sort(),['author','bookmarks','createdAt','excerpt','url','views']);
  assert.equal(api.technicalFeed(state(1)).length,1);
  assert.deepEqual(api.technicalFeed(state(2)),[]);
  assert.deepEqual(techCandidates(visible,now+73*3600000),[]);
  const [ent,ordinary,hard]=present(state(1)).topics;
  assert.equal(mixedRank(ent,status(1),now).news,true);
  assert.equal(mixedRank(ordinary,status(1),now).channel,'life');
  assert.equal(mixedRank(hard,status(1),now).channel,'tech');
  assert.equal(mixedRank(hard,status(2),now).weak,true);
  assert.equal(summarize(hard,[],status(1)).angle[0],'硬核 AI');
  assert.equal(mixedRank(present(state(2)).topics[2],status(2),now).weak,true);
  const award=present(state(2)).topics[3];
  assert(mixedRank(award,status(2),now).historyMatch);
  assert(!mixedRank(award,status(1),now).historyMatch);
  const test=structuredClone(ent);
  test.posts[0].createdAt=iso(at(6,30));
  test.posts[0].content='绝美的 Banana 3，创作一部电影今天上映';
  assert(mixedRank(test,status(1),now).weak);
  test.posts[0].content='电影节颁奖典礼正式公布了入围名单';
  assert(mixedRank(test,status(2),now).isToday);
  assert(!mixedRank(test,status(2),now+86400000).isToday);
  assert(Math.abs(mixedRank(test,status(2),now).heat-rankTopic(test,now).heat-7*Math.log10(3)-6*Math.log10(8)-15)<1e-8);
  assert(Math.abs(mixedRank(test,status(2),now+16*3600000).heat*2-mixedRank(test,status(2),now).heat)<1e-8);
  assert.equal(channelQuery('awards',at(0,0)).split('since:')[1],'2026-12-12');
  assert.deepEqual(reviewTargets(state(1),at(8,0),status(1),'everyday'),['5','4']);
  const counts=[[],[],[]];
  for(let i=0;i<1440;i++){
    now=at(0,i);
    const slots=[topicSlot(now),channelSlot(now,0),channelSlot(now,1)];
    assert(slots.filter(Boolean).length<=1);
    for(const [index,slot] of slots.entries()){
      if(!slot)continue;
      counts[index].push(slot);
      if(index===0)continue;
      const r=await api.tick();
      assert.equal(r.result,'ok');
      assert.equal(await scheduler().tick(),undefined);
      const [body,actor]=runs.at(-1);
      assert.equal(actor,accounts[index].id);
      if(slot.source==='review'){
        assert.equal(body.op,'review');
        assert.equal(channelSlot(now-86*minute,index-1).lane,slot.lane);
      }else{
        assert.equal(body.limit,20);
        assert.equal(body.source,'search_top');
        assert.equal(body.query,channelQuery(slot.lane,now));
      }
    }
  }
  assert.deepEqual(counts.map(s=>s.length),[34,8,8]);
  for(const slots of counts.slice(1)){
    for(const channel of ['life','entertainment'])assert.equal(slots.filter(s=>s.source!=='review'&&lanes[s.lane].channel===channel).length,2);
  }
  assert.equal(runs.length,16);
  now=at(31,19);
  fs.writeFileSync(path.join(queue,'send.lock'),'published');
  assert.equal((await api.tick()).result,'skip');
  fs.unlinkSync(path.join(queue,'send.lock'));
  assert.equal(runs.length,16);
  fail=true;
  now=at(32,19);
  assert.equal((await api.tick()).result,'error');
  assert(!status(2).enabled&&status(1).enabled&&status(0).enabled);
  configure(2,{op:'schedule',enabled:true});
  assert(status(2).enabled&&status(2).mixed);
  console.log('OK 50 unique slots, 16 side requests, roles, read-only projections, historical sample, ranking, lock and independent pause');
}finally{
  fs.rmSync(home,{recursive:true,force:true});
}
