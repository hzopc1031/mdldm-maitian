import assert from 'node:assert/strict';
import {once} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createTopicStore, present, velocity} from '../src/x-topics.mjs';
import {createTopicBoard} from '../src/x-topics-http.mjs';
import {summarize} from '../src/web/topics.js';
import {dashboardEnabled} from '../src/mac-dashboard.mjs';

const home=fs.mkdtempSync(path.join(os.tmpdir(),'mt-topic-test-'));
const accountId='x-'+'a'.repeat(24), second='x-'+'b'.repeat(24);
const at=n=>new Date(Date.UTC(2026,9,12,0,n)).toISOString();
const card=(id,content,views=40)=>({
  url:'https://x.com/test'+id+'/status/'+id,authorHandle:'test'+id,createdAt:at(0),
  content,metrics:{views,likes:0,bookmarks:null,replies:3,reposts:2}
});
const sample=(posts,m=0)=>({accountId,handle:'first',ok:true,sampledAt:at(m),posts});
const source={source:'search_top',query:'tool'};
const candidates=[
  card(1,'Model-3.2 升级后要更新文件 AGENTS.md，保留哪些设置？'),
  card(2,'版本 Model 3.2 换代，如何迁移 agents.md 的项目规则？'),
  card(3,'Model-3.2 支持新特性，如何用这个工具编写代码？'),
  card(4,'好啊'),
  {...card(5,'投放'),ad:true}
];
let requestCount=0;
let collectMode='ok';
const service=createTopicBoard({home,accounts:()=>[{id:accountId,handle:'first'},{id:second,handle:'second'}],
  send:(res,n,data)=>{res.writeHead(n,{'content-type':'application/json'});res.end(JSON.stringify(data));},redact:v=>v,
  collect:async input=>{
    requestCount++;
    assert.equal(input.accountId,accountId);
    if(collectMode==='busy')throw Object.assign(Error('busy'),{code:'BUSY',status:409});
    if(collectMode==='mismatch')return {...sample([]),accountId:second};
    return sample(input.postUrls?[card(3,'Model-3.2 支持新特性，如何用这个工具编写代码？',140)]:candidates,240);
  }});
const server=http.createServer((req,res)=>void service(req,res,new URL(req.url,'http://localhost')));
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
const call=async(body,origin=base)=>{
  const res=await fetch(base+'/api/x-topics?accountId='+accountId,body?{
    method:'POST',headers:{Origin:origin,'content-type':'application/json'},body:JSON.stringify({accountId,...body})}:{});
  return {status:res.status,...await res.json()};
};
try {
  const config={web:{port:18787,localDashboard:true}};
  assert(dashboardEnabled(config,'darwin'));
  assert(!dashboardEnabled(config,'win32'));
  assert(!dashboardEnabled({web:{...config.web,port:8787}},'darwin'));
  const store=createTopicStore(home);
  const s=store.capture(sample([...candidates,candidates[0]]),source);
  assert.equal(s.topics.length,3);
  assert.equal(s.topics[0].posts.length,2);
  assert.equal(store.load(second,'second').topics.length,0);
  assert.throws(()=>store.load(accountId,'second'),/身份/);
  assert.equal(present(s).topics[0].posts[0].likes,0);
  assert.equal(present(s).topics[0].posts[0].bookmarks,null);
  assert.equal(present(s).topics[0].posts[0].speed,null);
  assert.equal(summarize(present(s).topics[0]).authors,2);
  assert.equal(summarize(present(s).topics[2]).weak,true);
  for (const [n,views,rate] of [[2,400,null],[15,40,0],[120,100,30],[80,100,45],[121,0,null],[130,null,null],[1480,180,null]]) {
    const speed=velocity([{at:at(0),views:40},{at:at(n),views}]);
    assert.equal(speed?.rate??null,rate);
  }
  const short=structuredClone(s);
  short.topics[0].posts[0].history.push({at:at(5),views:43});
  assert.deepEqual(present(short).topics[0].posts[0].short,{minutes:5,delta:3});
  assert.equal((await call()).revision,1);
  assert.equal(requestCount,0);
  const save={op:'save',topicId:'1',revision:1,title:'自留',note:'<img> 不执行',owner:'mine'};
  assert.equal((await call(save,'http://other.local')).status,403);
  assert.equal((await call({...save,accountId:second})).status,409);
  assert.equal((await call({...save,owner:'publish'})).status,400);
  assert.equal((await call(save)).topics[0].owner,'mine');
  assert.equal((await call({...save,owner:'gemini'})).status,409);
  assert.equal((await call({op:'merge',revision:2,topicId:'3',otherId:'1'})).status,400);
  assert.equal((await call({op:'merge',revision:2,topicId:'1',otherId:'4'})).topics.length,2);
  assert.equal((await call({op:'split',topicId:'1',postId:'4',revision:3})).topics.length,3);
  assert.equal((await call({op:'review',postIds:['9']})).status,400);
  assert.equal((await call({op:'scan',source:'links',links:['https://example.org/1']})).status,400);
  assert.equal((await call({op:'scan',source:'list',listUrl:'https://example.org'})).status,400);
  assert.equal(requestCount,0);
  collectMode='busy';
  assert.equal((await call({op:'scan',...source})).status,409);
  collectMode='mismatch';
  assert.equal((await call({op:'scan',...source})).status,409);
  assert.equal((await call()).revision,4);
  collectMode='ok';
  const r=await call({op:'review',postIds:['3']});
  assert.equal(r.topics.find(t=>t.id==='3').posts[0].speed.rate,25);
  assert.equal(r.topics[0].note,save.note);
  assert.equal((await call({op:'scan',source:'links',links:['https://x.com/test3/status/3?s=20']})).status,200);
  assert.equal((await call({op:'scan',...source})).status,200);
  assert.equal((await call()).topics[0].owner,'mine');
  const empty=store.capture(sample([card(9,'')],300),{source:'links'});
  assert.equal(summarize(present(empty).topics.at(-1)).weak,true);
  const filled=store.capture(sample([{...card(9,'短标题 正文节选'),articleTitle:'短标题',isTruncated:true}],330),{source:'review'});
  const article=summarize(present(filled).topics.at(-1));
  assert.equal(article.weak,false);
  assert.equal(article.title,'短标题');
  assert.equal(article.p.samples,2);
  assert.deepEqual(fs.readdirSync(home),['data']);
  assert.deepEqual(fs.readdirSync(path.join(home,'data')),['x-topics']);
  console.log('TOPICS PASS · offline HTTP, account isolation, local origin, dedupe, rate, merge, split, assignment, stale updates, busy lock, input limits, Mac gating');
} finally {
  server.close();
  fs.rmSync(home,{recursive:true,force:true});
}
