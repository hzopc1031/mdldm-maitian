import {summarize} from '../web/topics.js';
import {lanes} from '../web/topic-channels.js';

const origin='http://127.0.0.1:18787';
const clip=(v,n)=>typeof v==='string'?v.replace(/\s+/g,' ').trim().slice(0,n):'';
const when=v=>typeof v==='string' && Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
const count=v=>Number.isFinite(v)&&v>=0?v:null;
const name=v=>typeof v==='string'&&/^[A-Za-z_0-9]{1,15}$/.test(v)?v:'';
const xLink=(link,author)=>{
  const match=typeof link==='string'&&/^https:\/\/x\.com\/([a-zA-Z0-9_]{1,15})\/status\/(\d{1,25})(?:[?#].*)?$/.exec(link);
  return match&&author&&match[1].toLowerCase()===author.toLowerCase()?'https://x.com/'+match[1]+'/status/'+match[2]:'';
};
const redLink=link=>{
  const id=typeof link==='string'&&/^https:\/\/www\.xiaohongshu\.com\/explore\/([a-z0-9]{16,32})(?:[?#].*)?$/i.exec(link);
  return id?'https://www.xiaohongshu.com/explore/'+id[1]:'';
};
const numbers=m=>({views:count(m?.views),likes:count(m?.likes),comments:count(m?.comments),saved:count(m?.favorites),shares:count(m?.shares)});
const labels={list:'X 列表',search_top:'热门搜索',search_latest:'最新搜索',review:'复扫',links:'指定链接',home_for_you:'推荐流',home_following:'关注流'};
const task=e=>({at:when(e.at),kind:Object.hasOwn(lanes,e.lane)?lanes[e.lane].name+(e.source==='review'?'复扫':'采集'):
  Object.hasOwn(labels,e.source)?labels[e.source]:'采样'});
const article=p=>({
  url:xLink(p.url,name(p.author)),author:name(p.author),text:clip(p.content,1500),created:when(p.createdAt),read:when(p.at),
  views:count(p.views),likes:count(p.likes),saved:count(p.bookmarks),comments:count(p.replies),shares:count(p.reposts),
  rate:count(p.speed?.rate),samples:count(p.samples),truncated:!!p.truncated||p.content?.length>1500
});

// Only already-published works, visible facts and computed topic labels cross this boundary.
// Never return a raw API object, user-written notes or custom titles from a draft.
export function trafficHistory(metrics,ids){
  const groups=new Map();
  for(const {day,platform,episode_id,views} of metrics){
    if(!ids.has(platform+'/'+episode_id)||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day)))continue;
    const key=platform+'/'+day;
    if(!groups.has(key))groups.set(key,{day,platform,items:new Map()});
    if(count(views)!=null)groups.get(key).items.set(episode_id,views);
  }
  return [...groups.values()].map(({day,platform,items})=>{
    const prior=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
    const last=groups.get(platform+'/'+prior)?.items;
    let total=0,matched=0,delta=0;
    for(const [id,value] of items){
      total+=value;
      if(last?.has(id)){matched++;delta+=value-last.get(id);}
    }
    return {day,platform,observed:items.size,total:items.size?total:null,matched,delta:matched?delta:null};
  }).sort((a,b)=>b.day.localeCompare(a.day)).slice(0,180);
}

export function projectBoard({accounts,account,overview,topics}){
  const {id,handle}=account;
  if(!name(handle)||!overview.localDashboard||overview.xAccountId!==id||topics.accountId!==id||topics.handle!==handle)
    throw Error('account');
  const plan=topics.plan||{},works=[],seen=new Set(),ids=new Set();
  for(const e of overview.episodes){
    for(const t of e.tasks){
      if(t.state!=='published'||!['x','xhs'].includes(t.platform))continue;
      const url=t.platform==='x'?xLink(t.url,handle):redLink(t.url);
      if(!url||seen.has(url))continue;
      seen.add(url);
      if(e.id!=null)ids.add(t.platform+'/'+e.id);
      works.push({url,platform:t.platform,title:clip(e.name,145),published:when(e.publishedAt),read:when(e.observedAt),...numbers(t.m)});
    }
  }
  const rows=[];
  for(const t of topics.topics){
    if(t.owner==='skip'||!t.posts.length)continue;
    const safePosts=t.posts.filter(p=>xLink(p.url,name(p.author)));
    if(!safePosts.length)continue;
    const r=summarize({posts:safePosts,title:'',note:''},[],plan);
    if(r.weak)continue;
    rows.push({title:clip(r.title,110),heat:Math.round(r.heat*10)/10,authors:r.authors,age:count(r.age),
      channel:r.channel||'main',today:!!r.isToday,news:!!r.news,angle:r.angle.map(x=>clip(x,170)),
      posts:r.posts.map(article)});
  }
  rows.sort((a,b)=>Number(b.today)-Number(a.today)||b.heat-a.heat);
  const xhs=overview.accountSummaries?.find(s=>s.platform==='xhs');
  const benchmark=plan.example,link=xLink(benchmark?.url,handle);
  return {at:new Date().toISOString(),account:handle,accounts:accounts.map(a=>name(a.handle)).filter(Boolean),
    xhs:clip(xhs?.account,40),sampled:when(topics.runs[0]?.at),works,rows,historyByDay:trafficHistory(overview.metrics||[],ids),
    schedule:{enabled:!!plan.enabled,running:!!plan.running,mixed:!!plan.mixed,
      next:(plan.next||[]).slice(0,2).map(task),recent:(plan.events||[]).slice(0,8).map(e=>({
        ...task(e),result:['ok','skip','error'].includes(e.result)?e.result:'unknown',
        added:count(e.added),updated:count(e.updated),missed:count(e.missed)}))},
    benchmark:link?{url:link,views:count(benchmark.views),created:when(benchmark.createdAt)}:null,
    tech:plan.tech?(topics.technical||[]).slice(0,6).map(p=>({url:xLink(p.url,name(p.author)),author:name(p.author),
      text:clip(p.excerpt,108),saved:count(p.bookmarks),views:count(p.views),created:when(p.createdAt)})).filter(p=>p.url):[]};
}

async function readOnly(path){
  const res=await fetch(origin+path,{headers:{Origin:origin},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error('source');
  return res.json();
}
export function createReader(read=readOnly){
  const snapshots=new Map();
  return async function view(handle){
    if(handle&&!name(handle))throw Error('account');
    const previous=snapshots.get(handle);
    if(previous&&Date.now()-previous.time<12000)return previous.promise;
    const promise=(async()=>{
      const {accounts,readOnly:allowed}=await read('/api/x-read/contract');
      if(!allowed)throw Error('source');
      const list=accounts.filter(a=>name(a.handle)&&/^x-[a-f0-9]{24}$/.test(a.id));
      const account=handle?list.find(a=>a.handle===handle):list[0];
      if(!account)throw Error('account');
      const [overview,topics]=await Promise.all([
        read('/api/overview?xAccount='+account.id),
        read('/api/x-topics?accountId='+account.id)
      ]);
      return projectBoard({accounts:list,account,overview,topics});
    })();
    if(snapshots.size>=12)snapshots.delete(snapshots.keys().next().value);
    snapshots.set(handle,{promise,time:Date.now()});
    try{return await promise;}catch(error){snapshots.delete(handle);throw error;}
  };
}
