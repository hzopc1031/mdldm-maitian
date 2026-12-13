import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {createReader,trafficHistory} from '../src/remote-view/data.mjs';
import {createViewer} from '../src/remote-view/service.mjs';

const daily=trafficHistory([[1,'a',2],[2,'a',7],[2,'b',400],[2,'c',null],[2,'private',999],[4,'a',9]].map(([d,id,views])=>({
  day:'2026-12-0'+d,episode_id:id,views,platform:'x'})),new Set(['x/a','x/b','x/c']));
assert.equal(daily[0].delta,null);
assert.deepEqual(daily[1],{day:'2026-12-02',platform:'x',observed:2,total:407,matched:1,delta:5});
assert.equal(daily[2].delta,null);
const key=randomBytes(24).toString('base64url');
const accounts=['first','second','third'].map((handle,i)=>({handle,id:'x-'+String(i+1).repeat(24)}));
const paths=[];
const marker='MUST_NOT_LEAVE_WORKBENCH';
const time=new Date().toISOString();
const read=createReader(async path=>{
  paths.push(path);
  if(path==='/api/x-read/contract')return {readOnly:true,accounts};
  const {handle,id}=accounts.find(a=>path.endsWith('='+a.id));
  if(path==='/api/overview?xAccount='+id){
    const episode=(platform,state,url,n,ok=false)=>({name:ok?'公开标题':marker,dir:marker,publishedAt:time,observedAt:time,tasks:[
      {platform,state,url,detail:marker,m:{likes:0,views:n,extra:marker}}]});
    return {xAccountId:id,localDashboard:{account:marker},publishPrep:marker,episodes:[
      episode('x','published','https://x.com/'+handle+'/status/10101',0,true),
      episode('x','published','https://x.com/notthisaccount/status/10102',10),
      episode('x','scheduled','https://x.com/'+handle+'/status/10103',100),
      episode('x','draft','https://x.com/'+handle+'/status/10104',110),
      episode('x','published','file:///'+marker,130),
      episode('xhs','published','https://www.xiaohongshu.com/explore/'+'a'.repeat(24)+'?private='+marker,null,true)
    ]};
  }
  assert.equal(path,'/api/x-topics?accountId='+id);
  const p={url:'https://x.com/author/status/1001',author:'author',content:'AI 开源模型的真实编程任务实测与失败记录',createdAt:time,views:123,likes:0,bookmarks:null,profile:marker,history:[marker]};
  return {accountId:id,handle,plan:{query:marker,enabled:true,events:[{source:'list',result:'error',message:marker,at:time}]},
    topics:[{title:marker,note:marker,owner:'mine',posts:[p]},{title:marker,owner:'skip',posts:[{...p,content:marker}]}],runs:[{at:time}]};
});
let now=Date.now();
const cloud='https://view.example.org';
const service=createViewer({secret:key,read,publicOrigin:cloud,clock:()=>now});
service.listen(0,'127.0.0.1');
await once(service,'listening');
const base='http://127.0.0.1:'+service.address().port;
const call=(path,options={})=>fetch(base+path,options);
const login=(password=key,origin=base)=>call('/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({key:password})});
const session=async()=>{const r=await login();assert.equal(r.status,200);return {Authorization:'Bearer '+(await r.json()).token};};
try{
  const front=await call('/');
  assert.equal(front.status,200);assert.match(front.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal((await call('/view')).status,401);
  assert.equal((await login(key,cloud)).status,403);
  assert.equal((await login('no')).status,401);
  assert.equal(paths.length,0);
  const headers=await session();
  for(const path of ['/api/overview','/api/x-topics','/api/prep/posts','/api/l1/status','/api/x-read/feed','/view?account=first&source=scan','/view?account=f%2Fo','/view?account=first&account=second','/data/viewer.key','/service.mjs','/data.mjs']){
    for(const method of ['GET','POST'])assert.equal((await call(path,{method,headers})).status,404);
  }
  for(const method of ['POST','PUT','PATCH','DELETE','OPTIONS'])assert.equal((await call('/view',{method,headers})).status,404);
  assert.equal(paths.length,0);
  for(const a of accounts){
    const r=await call('/view?account='+a.handle,{headers});assert.equal(r.status,200);
    assert.match(r.headers.get('cache-control'),/no-store/);
    const body=await r.text();assert(!body.includes(marker));assert(!body.includes(a.id));
    const data=JSON.parse(body);assert.equal(data.account,a.handle);assert.equal(data.works.length,2);
    assert.equal(data.works[0].views,0);assert.equal(data.works[1].views,null);
    assert.equal(data.rows.length,1);assert.equal(data.rows[0].posts[0].saved,null);
  }
  assert.equal(paths.length,9);
  assert.equal((await call('/view?account=first',{headers})).status,200);
  assert.equal(paths.length,9);
  assert.equal((await call('/view?account=unknown',{headers})).status,503);
  assert.equal((await call('/logout',{method:'POST',headers:{...headers,Origin:base}})).status,200);
  assert.equal((await call('/view',{headers})).status,401);
  const expired=await session();now+=30*60000;
  assert.equal((await call('/view',{headers:expired})).status,401);
  for(let i=0;i<8;i++)assert.equal((await login('invalid')).status,401);
  assert.equal((await login()).status,429);now+=301000;assert.equal((await login()).status,200);
  console.log('VIEW PASS: independent auth, session expiry, throttling, strict paths, GET-only data, all accounts, filters, zero and missing metrics, cache and logout');
}finally{service.close();}
