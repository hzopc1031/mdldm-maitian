import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'maitian-x-read-'));
process.env.MAITIAN_HOME = home;
const { readX, normalizeXReadInput, confirmedParent, xReadMetrics, xReadError } = await import('../src/x-read.mjs');
const { createXReadHttp } = await import('../src/x-read-http.mjs');
const { createXAccount, bindXAccount } = await import('../src/x-accounts.mjs');
const { allowedXReadPage } = await import('../src/l1-browser.mjs');
const { visibleXIdentity } = await import('../src/l1-x-dom.mjs');
const { xReadView } = await import('../src/x-read-dom.mjs');
const db = new DatabaseSync(':memory:');
const row = bindXAccount(db, createXAccount(db,{ label: '样例账号' }).id, 'owner');
const actor = { runtime: 'other', name: 'Gemini', sessionId: 'fixture-x-read' };
const accountId = row.id;
const rootUrl = 'https://x.com/owner/status/101';
const publicUrl = 'https://x.com/other/status/102';
const parse = (op, payload) => normalizeXReadInput(op, { accountId, actor, ...payload });
const profilesInput = parse('profiles', { handles: ['@Other', 'missing', 'second', 'hidden', 'other'] });
assert.deepEqual(profilesInput.handles, ['other', 'missing', 'second', 'hidden']);
assert.equal(parse('profiles',{handles:Array.from({length:10},(_,i)=>'public'+i)}).handles.length,10);
for (const handles of [[], ['other/likes'], ['https://x.com/other'], ['logout'], ['o ther'], [25], Array(11).fill('other')]) {
  assert.throws(() => parse('profiles',{handles}),{code:'INVALID_INPUT'});
}
assert.throws(() => parse('metrics', { accountId: 'default', includeProfile: true }), { code: 'INVALID_INPUT' });
assert.throws(() => parse('metrics', { includeProfile: false }), { code: 'INVALID_INPUT' });
assert.throws(() => parse('post-replies', { postUrls: Array(11).fill(rootUrl) }), { code: 'INVALID_INPUT' });
assert.throws(() => parse('post-replies', { postUrls: [rootUrl, 'https://x.com/other/status/101'] }), { code: 'INVALID_INPUT' });
assert.throws(() => parse('feed', { source: 'list', listUrl: 'https://example.com/i/lists/12' }), { code: 'INVALID_INPUT' });
const query = parse('feed', { source: 'search_latest', query: '中文 & 路径' });
assert.equal(new URL(query.url).searchParams.get('q'), '中文 & 路径');
assert.equal(allowedXReadPage(query.url, 'owner'), true);
const nativeQuery = '  "中文 & 路径" since:2026-11-29  ';
const latestSearch = parse('feed', { source: 'search_latest', query: nativeQuery, limit: 2, lang: 'all', blueVerifiedOnly: false });
const topSearch = parse('feed', { source: 'search_top', query: nativeQuery, limit: 2, lang: 'all', blueVerifiedOnly: false });
assert.equal(new URL(latestSearch.url).searchParams.get('q'), nativeQuery.trim());
assert.equal(new URL(latestSearch.url).searchParams.get('f'), 'live');
assert.equal(new URL(topSearch.url).searchParams.get('q'), nativeQuery);
assert.equal(new URL(topSearch.url).searchParams.has('f'), false);
assert.equal(allowedXReadPage(topSearch.url, 'owner'), true);
assert.throws(() => parse('feed', { source: 'search_top', query: '  ' }), { code: 'INVALID_INPUT' });
assert.equal(allowedXReadPage('https://x.com/i/lists/777', 'owner'), true);
assert.equal(allowedXReadPage(publicUrl, 'owner'), true);
assert.equal(allowedXReadPage('https://x.com/Other','owner',profilesInput.handles),true);
assert.equal(allowedXReadPage('https://x.com/Other?x=1','owner',profilesInput.handles),false);
assert.equal(allowedXReadPage('https://x.com/unlisted','owner',profilesInput.handles),false);
for (const url of ['https://x.com.evil.com/home','https://x.com/compose/post','https://x.com/i/flow/login',
  'https://x.com/search?q=abc&src=typed_query&f=top','https://x.com/search?q=abc&src=typed_query&f=live&next=x',
  'https://x.com/search?q=abc&src=typed_query&next=x','https://x.com/search?q=abc&q=def&src=typed_query',
  'https://x.com/other','https://x.com/home?unexpected=1','http://x.com/home']) {
  assert.equal(allowedXReadPage(url,'owner'),false,url);
}
assert.deepEqual(xReadMetrics({ group: '1 reply, 2 likes, 45 views',
  controls: { reposts: ['', '0 reposts. Repost'], bookmarks: ['', 'Bookmark'] } }),
  { views: 45, likes: 2, replies: 1, reposts: 0, quotes: null, bookmarks: null });
assert.equal(xReadMetrics({ group: '1.2万次观看，3个赞' }).views,12000);

const card = (handle,id,cell,day,extra={}) => ({ url: `https://x.com/${handle}/status/${id}`, id, authorHandle:handle,
  authorName:handle, cell, conversation:true, createdAt:`2026-11-${day}T00:00:00.000Z`, content:'中文内容',
  isBlueVerified:true, language:'zh', controls:{replies:['','1 Reply. Reply']}, ...extra });
const root = card('owner','101',0,28);
const reply = card('other','102',1,28);
const nested = card('owner','103',2,29,{ controls:{replies:['','0 Replies. Reply']} });
const rootInput = parse('post-replies', { postUrls: [rootUrl], limitPerPost: 2 }).postUrls[0];
assert.equal(confirmedParent({cards:[root,reply,nested],gaps:[]},rootInput,nested),reply.url);
assert.equal(confirmedParent({cards:[root,reply,nested],gaps:[1]},rootInput,nested),null);
assert.equal(confirmedParent({cards:[reply,nested],gaps:[]},rootInput,nested),null);
assert.equal(confirmedParent({cards:[root,reply,{...nested,conversation:false}],gaps:[]},rootInput,nested),null);
const homePage = 'https://x.com/home';
let fault, seen = [];
const browser = async (_scoped, fn, platform, options) => {
  assert.equal(platform,'x');
  assert.equal(options.xReadOnly,true);
  let url = '';
  let searchSnapshots = 0;
  return fn({
    async goto(target) { assert.ok(allowedXReadPage(target,'owner',options.xReadProfileHandles)); url=target; seen.push(url); },
    async evaluate(evaluate, targetHandle, source) {
      if (evaluate === visibleXIdentity) return { url, handle: fault==='wrong'?'wrong':fault==='login'?null:'owner', login:fault==='login' };
      if (evaluate !== xReadView) return false;
      if (source) return { selected:true };
      const attention = fault==='challenge'?'X_CHALLENGE':fault==='rate'?'X_RATE_LIMITED':null;
      const views = { url, attention, hasColumn:true, gaps:[], unavailable:fault==='page'||(fault==='removed' && url===rootUrl), selectedHome:'home_for_you',
        profile:url==='https://x.com/owner'?{handle:'owner',followers:'147 Followers',following:'124 Following',postsCount:'4 posts',isBlueVerified:true}:null };
      if (url===homePage) return { ...views, cards:[
        card('different','201',0,29,{conversation:false,language:'ja',content:'この帖'}),
        card('other','202',1,29,{conversation:false,language:'zh'}),
        card('someone','203',2,28,{conversation:false,language:'zh',isBlueVerified:null})
      ] };
      if (options.xReadProfileHandles) {
        assert.equal(url,'https://x.com/'+targetHandle);
        if (targetHandle==='missing') return { ...views, unavailable:true };
        return { ...views, profile: { handle:targetHandle, followers:'2.5K Followers', following:'0 Following',
          isBlueVerified:targetHandle==='other', isProtected:targetHandle==='hidden' } };
      }
      if (new URL(url).pathname === '/search') {
        const isLatest = new URL(url).searchParams.get('f') === 'live';
        // Both searches must wait for their own tab, even when another tab already shows cards.
        const selected = ++searchSnapshots > 1;
        return { ...views, listOrSearchReady: isLatest === selected, searchTopReady: isLatest !== selected,
          cards: selected ? [reply, nested] : [root] };
      }
      return { ...views, cards:[root,reply,nested] };
    }
  });
};
const replies = await readX('post-replies',parse('post-replies',{postUrls:[rootUrl],limitPerPost:2}),{},'owner',{browser});
assert.deepEqual(seen,[homePage,rootUrl,nested.url,reply.url]);
assert.deepEqual(replies.posts[0].replies.map(r=>[r.commentUrl,r.parentUrl,r.isSelf,r.alreadyRepliedByAccount]),
  [[nested.url,reply.url,true,false],[reply.url,rootUrl,false,true]]);
const metric = await readX('metrics',parse('metrics',{postUrls:[rootUrl],includeProfile:true}),{},'owner',{browser});
assert.equal(metric.profile.postsCount,4);
assert.equal(metric.posts[0].replies,1);
const expectedProfiles = [
  {handle:'other', followers:2500, following:0, isBlueVerified:true},
  {handle:'missing', followers:null, following:null, isBlueVerified:null},
  {handle:'second', followers:2500, following:0, isBlueVerified:false},
  {handle:'hidden', followers:null, following:null, isBlueVerified:null},
];
const profiles = await readX('profiles',profilesInput,{},'owner',{browser});
assert.deepEqual(profiles.profiles,expectedProfiles);
assert.deepEqual(seen.slice(-5),[homePage,...profilesInput.handles.map(handle=>'https://x.com/'+handle)]);
const feed = await readX('feed',parse('feed',{source:'home_for_you',limit:2}),{},'owner',{browser});
assert.deepEqual(feed.posts.map(p=>p.url),['https://x.com/other/status/202']);
const list = await readX('feed',parse('feed',{source:'list',listUrl:'https://x.com/i/lists/777',limit:1}),{},'owner',{browser});
assert.equal(list.posts[0].url,nested.url);
assert.equal(seen.at(-1),'https://x.com/i/lists/777');
const topFeed = await readX('feed',topSearch,{},'owner',{browser});
assert.equal(seen.at(-1),topSearch.url);
const latestFeed = await readX('feed',latestSearch,{},'owner',{browser});
assert.equal(seen.at(-1),latestSearch.url);
assert.equal(topFeed.source,'search_top');
assert.deepEqual(topFeed.posts.map(p=>p.url),[reply.url,nested.url]);
assert.deepEqual(latestFeed.posts.map(p=>p.url),[nested.url,reply.url]);
assert.deepEqual({ ...topFeed, source: latestFeed.source, sampledAt: latestFeed.sampledAt, posts: topFeed.posts.toReversed() },latestFeed);
for (const [f,code] of [['wrong','X_ACCOUNT_MISMATCH'],['login','X_LOGIN_REQUIRED'],
  ['challenge','X_CHALLENGE'],['rate','X_RATE_LIMITED'],['page','X_PAGE_UNAVAILABLE']]) {
  fault=f;
  await assert.rejects(readX('metrics',parse('metrics',{}),{},'owner',{browser}),{code,needsAttention:true});
}
fault=null;

// Background reviews may omit a removed post, never an identity or rate error.
fault='removed';
const autoInput=parse('metrics',{includeProfile:false,postUrls:[rootUrl,reply.url]});
const partial=await readX('metrics',autoInput,{},'owner',{topicCards:true,automatic:true,
  browser:async(...args)=>{assert.equal(args[3].requireIdle,true);return browser(...args);}});
assert.equal(partial.missed,1);
assert.equal(partial.posts[0].url,reply.url);
await assert.rejects(readX('metrics',autoInput,{},'owner',{browser,topicCards:true}),{code:'X_PAGE_UNAVAILABLE'});
fault='rate';
await assert.rejects(readX('metrics',autoInput,{},'owner',{browser,topicCards:true,automatic:true}),{code:'X_RATE_LIMITED'});
fault=null;

const lockFolder=path.join(home,'drive-x-queue');
fs.mkdirSync(lockFolder);
const lockPath=path.join(lockFolder,'send.lock');
let busy=false, begin, release, readError;
const entered = new Promise(resolve => { begin=resolve; });
const blocked = new Promise(resolve => { release=resolve; });
let hold=false;
const available = {id:accountId,label:'样例账号',handle:'owner'};
const send = (res,status,data) => { res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data)); };
const service=createXReadHttp({db,home,config:{},accounts:()=>[{id:'default',handle:'old'},available],isBusy:()=>busy,send,
  read:async (op,input,config,handle)=>{
    assert.equal(config._xAccountRoute.id,accountId);
    assert.equal(handle,'owner');
    assert.equal(fs.readFileSync(lockPath,'utf8'),String(process.pid));
    if(readError)throw readError;
    if(hold){begin();await blocked;}
    if (op==='profiles') return readX(op,input,config,handle,{browser});
    return {posts:[],sampledAt:'2026-11-29T00:00:00Z'};
  }});
const server=http.createServer((req,res)=>void service.handle(req,res,new URL(req.url,'http://local')));
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
const post = (op,payload,headers={origin:base}) => fetch(base+'/api/x-read/'+op,{method:'POST',
  headers:{'content-type':'application/json',...headers},body:JSON.stringify({accountId,actor,...payload})});
try {
  assert.equal((await fetch(base+'/api/x-read/contract')).status,403);
  const contract=await fetch(base+'/api/x-read/contract',{headers:{origin:base}}).then(r=>r.json());
  assert.deepEqual(contract.accounts,[available]);
  assert.ok(contract.feedSources.includes('search_top'));
  assert.equal(contract.endpoints['post-replies'].method,'POST');
  assert.deepEqual(contract.endpoints.profiles,{method:'POST',path:'/api/x-read/profiles'});
  assert.equal(contract.limits.profileHandles,10);
  assert.equal((await post('profiles',{handles:[]})).status,400);
  assert.equal((await post('metrics',{}, {origin:'https://x.com'})).status,403);
  assert.equal((await post('metrics',{accountId:'x-'+'9'.repeat(24)})).status,409);
  assert.equal((await post('post-replies',{postUrls:[publicUrl]})).status,422);
  busy=true;
  assert.equal((await post('metrics',{}).then(r=>r.json())).code,'BUSY');
  busy=false;
  fs.writeFileSync(lockPath,'1234',{flag:'wx'});
  assert.equal((await post('metrics',{}).then(r=>r.json())).code,'BUSY');
  assert.equal(fs.readFileSync(lockPath,'utf8'),'1234');
  fs.unlinkSync(lockPath);
  const autoRead=()=>service.collect({accountId,actor,source:'search_top',query:'test'},{automatic:true});
  const repliesDir=path.join(home,'x-replies');
  fs.mkdirSync(repliesDir);
  fs.writeFileSync(path.join(repliesDir,'run.lock'),'other');
  await assert.rejects(autoRead(),{code:'BUSY'});
  fs.unlinkSync(path.join(repliesDir,'run.lock'));
  fs.rmdirSync(lockFolder);
  await assert.rejects(autoRead(),{code:'X_LOCK_UNAVAILABLE'});
  fs.mkdirSync(lockFolder);
  fs.writeFileSync(lockPath,'gemini');
  await assert.rejects(autoRead(),{code:'BUSY'});
  assert.equal(fs.readFileSync(lockPath,'utf8'),'gemini');
  fs.unlinkSync(lockPath);
  await autoRead();
  assert.equal(fs.existsSync(lockPath),false);
  hold=true;
  const first=post('profiles',{handles:profilesInput.handles});
  await entered;
  assert.equal(service.busy(),true);
  const second=await post('metrics',{});
  assert.equal(second.status,409);
  assert.equal((await second.json()).code,'BUSY');
  release();
  const response=await first;
  assert.equal(response.status,200);
  const profileResult=await response.json();
  assert.equal(profileResult.handle,'owner');
  assert.deepEqual(profileResult.profiles,expectedProfiles);
  assert.equal(service.busy(),false);
  assert.equal(fs.existsSync(lockPath),false);
  readError=xReadError('X_RATE_LIMITED','X 返回访问频次限制',429,true);
  const limited=await post('metrics',{});
  assert.equal(limited.status,429);
  assert.deepEqual(await limited.json(),{code:'X_RATE_LIMITED',error:'X 返回访问频次限制',needsAttention:true});
  assert.equal(fs.existsSync(lockPath),false);
} finally {
  await new Promise(resolve=>server.close(resolve));
  db.close();
  fs.rmSync(home,{recursive:true,force:true});
}
console.log('X READ PASS: explicit managed slot, same origin, URL/cap bounds, real HTTP lock, error propagation, metrics, verified direct/nested parents. Browser mocked.');
