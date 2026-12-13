// Offline. No access to the live profile, account files or server.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {dashboardEnabled,createDashboard,withReceipts,runDashboardMidnight} from '../src/mac-dashboard.mjs';
import {runMidnight} from './l1-midnight.mjs';

const cfg = {web:{port:18787,localDashboard:true}};
assert(dashboardEnabled(cfg,'darwin'));
assert(!dashboardEnabled(cfg,'win32'));
assert(!dashboardEnabled({web:{port:8787,localDashboard:true}},'darwin'));
assert(!dashboardEnabled({web:{port:18787}},'darwin'));

const home = fs.mkdtempSync(path.join(os.tmpdir(),'maitian-dashboard-'));
process.env.MAITIAN_HOME = home;
process.env.MAITIAN_DB = ':memory:';
const {db,transaction,saveObservation} = await import('../src/l1-store.mjs');
try {
  db.exec('CREATE TABLE publish_posts (record TEXT); CREATE TABLE publish_preparations(record TEXT)');
  const note = 'a'.repeat(24), second = 'b'.repeat(24);
  const at = '2026-12-12T01:00:00.000Z';
  const account = 'Demo';
  const entry = {id:'abc',platform:'x',url:'https://x.com/demo/status/10',account:'demo',accountId:'first',
    evidence:{submitted:true},state:'published',finishedAt:at,title:'Post'};
  const add = r=>db.prepare('INSERT INTO publish_preparations VALUES(?)').run(JSON.stringify(r));
  add(entry);
  for(const patch of [{test:true},{state:'unknown'},{state:'draft_saved'},{accountId:'other'},
    {evidence:{}},{url:'https://x.com/other/status/300'}]) add({...entry,url:'https://x.com/demo/status/200',...patch});
  db.prepare('INSERT INTO publish_posts VALUES(?)').run(JSON.stringify({editions:{x:{preparationId:'abc',content:'Public text'}}}));
  const cache = {account,accountMetrics:{followers:0},fetchedAt:at,notes:[
    {noteId:note,status:'已发布',platformTime:'2026-12-12 08:10',views:0,title:'Note'},
    {noteId:second,status:'未通过',views:99,title:'Rejected'}
  ]};
  const publishing = {account,records:[
    {id:'x',noteId:note,state:'scheduled',account,scheduledFor:at},
    {id:'y',noteId:second,state:'published',account,publishedAt:at,title:'Rejected'},
    {id:'z',noteId:'c'.repeat(24),state:'scheduled',account,title:'Scheduled',scheduledFor:at},
    {id:'w',state:'withdrawn',account,scheduledFor:at}
  ]};
  const opts = {db,home,transaction,saveObservation,redact:String,accounts:()=>[{id:'first',handle:'demo'}],
    xhs:{read:()=>publishing,analytics:()=>cache}};
  const d=createDashboard(opts);
  d.sync(); d.sync(); createDashboard(opts).sync();
  const n = table=>db.prepare('SELECT count(*) n FROM '+table).get().n;
  assert.equal(n('episodes'),2);assert.equal(n('tasks'),2);
  assert.equal(n('metrics'),1);assert.equal(n('samples'),1);
  assert.equal(db.prepare("SELECT name FROM episodes WHERE id='external:x:10'").get().name,'Public text');
  assert.equal(db.prepare('SELECT total FROM followers').get().total,0);
  assert.equal(db.prepare('SELECT views FROM metrics').get().views,0);
  assert.equal(db.prepare('SELECT likes FROM metrics').get().likes,null);
  assert.equal(d.read().excluded.length,1);assert.equal(d.read().scheduled.length,1);
  const summary = withReceipts({platform:'x',account:'demo',date:'2026-12-12',freshness:{label:''},observedWorks:0},
    [{publishedAt:at,tasks:[{platform:'x',state:'published',m:null}]}]);
  assert.equal(summary.publishedToday.count,1);assert.equal(summary.publishedToday.metrics.views,null);
  transaction(()=>saveObservation({platform:'x',account:'demo',captured_at:at,source:'chrome/page',
    posts:[{id:'10',url:entry.url,text:'Public text',created_at:at,views:12}]}));
  add({...entry,id:'new',url:'https://x.com/demo/status/11'});
  d.sync();assert.equal(n('tasks'),3);assert.equal(n('metrics'),2);
  cache.fetchedAt='2026-12-13T01:00:00Z';
  cache.notes[0].status='未通过';
  cache.notes[1].status='已发布';
  createDashboard(opts).sync();
  assert.equal(db.prepare("SELECT state FROM tasks WHERE episode_id=?").get('external:xhs:'+note).state,'review_rejected');
  assert.equal(db.prepare("SELECT count(*) n FROM tasks WHERE platform='xhs' AND state='published'").get().n,1);

  const requests = [];
  const services = {getStatus:()=>({platforms:{xhs:{selected:true},wechat:{selected:true},x:{selected:true}},
    xAccounts:[{id:'default'},{id:'first',handle:'demo',status:{identity:{account:'demo',confirmedAt:at}}}]}),
    startCollection:a=>{requests.push(a);return {...a,done:true,ok:true,startedAt:at,endedAt:at};}};
  const run = await runDashboardMidnight({now:new Date('2026-12-12T16:01:00Z'),services,runMidnight,
    onProgress:()=>{},busy:()=>false,startNotes:async()=>({ok:true,collection:{count:1}})});
  assert.deepEqual(requests,[{type:'collect',date:'2026-12-12',platform:'x',accountId:'first'}]);
  assert(run.ok && run.platforms.xhs.ok && run.platforms['x:first'].ok);
  console.log('PASS: scope, receipts, deduplication, moderation, missing vs zero, scheduled selection and account isolation');
} finally {
  db.close();
  fs.rmSync(home,{recursive:true,force:true});
}
