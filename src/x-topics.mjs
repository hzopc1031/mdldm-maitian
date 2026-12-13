import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { commentUrl } from './comment-service.mjs';
import { xReadAccountId, xReadError } from './x-read.mjs';

const hour = 3600000;
const bad = msg => { throw xReadError('INVALID_INPUT', msg); };
const conflict = () => { throw xReadError('STALE', '选题已在别处更新，请刷新后再操作', 409); };
const dates = x => typeof x === 'string' && Number.isFinite(Date.parse(x)) ? new Date(x).toISOString() : null;
const text = (s, max) => typeof s === 'string' ? s.trim().slice(0, max) : '';
const stats = ['views', 'likes', 'bookmarks', 'reposts', 'replies'];
const clean = s => s.normalize('NFKC').toLowerCase().replace(/https?:\/\/\S+|@[a-z0-9_]+/gi,'')
  .replace(/[^\p{L}\p{N}]/gu,'');
const pairs = s => new Set(Array.from(s.slice(0,-1), (_,i) => s.slice(i,i+2)));

// Conservative near-duplicate detection. A common product or author alone is not an event.
function features(s) {
  const raw=s.slice(0,300).normalize('NFKC').toLowerCase();
  const version=raw.match(/\b[a-z]{2,}[ -]?\d+\.\d+\b/)?.[0]?.replace(/[ -]/g,'');
  const asset=raw.match(/\b[\w-]+\.(?:md|json|yaml|toml|txt)\b|github\.com\/[\w-]+\/[\w.-]+/)?.[0];
  return {key:clean(raw),pair:version&&asset&&version+':'+asset};
}
function similar(x1,x2) {
  if (x1.pair && x1.pair===x2.pair) return true;
  const a=x1.key,b=x2.key;
  if (a.length < 8 || b.length < 8) return false;
  if (a === b) return true;
  const x=pairs(a), y=pairs(b);
  if (Math.min(x.size,y.size)<15) return false;
  let hits=0;
  for (const item of x) if (y.has(item)) hits++;
  return hits * 2 / (x.size + y.size) >= 0.72 ||
    (hits >= 28 && hits / Math.min(x.size,y.size) >= 0.88);
}

export function createTopicStore(home) {
  const folder = path.join(home,'data','x-topics');
  function file(accountId) {
    if (!xReadAccountId.test(accountId)) bad('请选择已登录的 X 账号');
    return path.join(folder,accountId+'.json');
  }
  function load(id,handle) {
    const filename=file(id);
    if (!fs.existsSync(filename)) return {schema:1,accountId:id,handle,revision:0,topics:[],runs:[],sources:[]};
    const state=JSON.parse(fs.readFileSync(filename,'utf8'));
    if (state.schema!==1 || state.accountId!==id || state.handle.toLowerCase()!==handle.toLowerCase())
      throw xReadError('ACCOUNT_CHANGED','本地选题与当前 X 身份不匹配，已停止读取',409);
    return state;
  }
  function write(state) {
    const filename=file(state.accountId);
    fs.mkdirSync(folder,{recursive:true,mode:0o700});
    const tmp=filename+'.'+randomUUID();
    try {
      state.revision++;
      fs.writeFileSync(tmp,JSON.stringify(state),{flag:'wx',mode:0o600,flush:true});
      fs.renameSync(tmp,filename);
    } finally { fs.rmSync(tmp,{force:true}); }
    return state;
  }
  function capture(response, source, {automatic=false}={}) {
    const {accountId,handle,posts}=response;
    const state=load(accountId,handle);
    const at=dates(response.sampledAt);
    if (!response.ok || !at || !Array.isArray(posts)) bad('未取得可靠的 X 采样结果');
    const existing=new Map(), keys=[];
    for (const topic of state.topics) for (const p of topic.posts) {
      existing.set(p.id,p);
      if (!topic.separate) keys.push([features(p.content),topic,p.createdAt]);
    }
    let added=0, merged=0, updated=0;
    const seen=new Set();
    for (const row of posts) {
      const {url,handle:author,id}=commentUrl(row.url);
      if (seen.has(id) || row.ad || author!==row.authorHandle?.toLowerCase()) continue;
      seen.add(id);
      let post=existing.get(id);
      const content=text(row.content,4500);
      const createdAt=dates(row.createdAt);
      const observedAt=dates(row.observedAt)||at;
      if (!post) {
        if (!content && !row.hasMedia && source.source!=='links') continue;
        post={id,url,author,createdAt,content,history:[],via:[]};
        const k=features(content);
        const match=keys.find(([key,,date])=>date && createdAt &&
          Math.abs(Date.parse(createdAt)-Date.parse(date))<=48*hour && similar(key,k));
        let topic=match?.[1];
        if (!topic) {
          topic={id,owner:'open',note:'',title:'',posts:[]};
          state.topics.push(topic);
        } else merged++;
        topic.posts.push(post);
        keys.push([k,topic,createdAt]);
        added++;
      } else {
        if (post.author!==author || observedAt<=post.history.at(-1).at) continue;
        updated++;
      }
      if (content && (!row.isTruncated || content.length>=post.content.length)) {
        post.content=content;
        post.articleTitle=text(row.articleTitle,200);
        post.truncated=!!row.isTruncated || row.content.trim().length>content.length;
      }
      post.createdAt ||= createdAt;
      post.media=!!row.hasMedia;
      post.reply=!!row.isReply;
      post.repost=!!row.isRetweet;
      if (source.source!=='review' && !post.via.includes(source.source)) post.via.push(source.source);
      const sample={at:observedAt};
      for (const field of stats) {
        const n=row.metrics?.[field];
        sample[field]=Number.isSafeInteger(n)&&n>=0?n:null;
      }
      post.history.push(sample);
      if (post.history.length>32) post.history.splice(1,1);
    }
    if (!automatic && !['links','review'].includes(source.source) && (added||updated)) {
      state.sources=[source,...state.sources.filter(s=>s.source!==source.source ||
        s.query!==source.query || s.listUrl!==source.listUrl)].slice(0,8);
    }
    state.runs.unshift({at,source:source.source,...(automatic?{automatic:true,missed:response.missed||0}:{}),scanned:response.scanned??posts.length,added,merged,updated});
    state.runs.length=Math.min(state.runs.length,50);
    // Only expire old unassigned material. Never discard kept topics, manual groups or notes.
    state.topics=state.topics.filter(t=>t.owner!=='open'||t.note||t.title||t.separate||t.manual||
      t.posts.some(p=>Date.parse(at)-Date.parse(p.history.at(-1).at)<30*24*hour));
    return write(state);
  }
  function change(id,handle,body) {
    const state=load(id,handle);
    // A new sample can arrive during an edit. A newer human edit must still win.
    const samplingOnly=body.op==='save' && Number.isSafeInteger(body.revision) && body.revision>=0 &&
      body.revision<state.revision && body.editRevision===(state.editRevision??0);
    if (body.revision!==state.revision && !samplingOnly) conflict();
    const t=state.topics.find(t=>t.id===body.topicId);
    if (!t) conflict();
    if (body.op==='save') {
      if (!['open','mine','gemini','skip'].includes(body.owner) ||
          typeof body.note!=='string'||body.note.length>1500||
          typeof body.title!=='string'||body.title.length>120) bad('请检查选题归属、标题和笔记');
      Object.assign(t,{title:body.title.trim(),note:body.note.trim(),owner:body.owner});
    } else if (body.op==='merge') {
      const other=state.topics.find(t=>t.id===body.otherId);
      if (!other || other===t || other.owner!=='open' || other.note || other.title)
        bad('只能并入未分配且没有自填标题和笔记的候选');
      t.posts.push(...other.posts);
      t.manual=true;
      state.topics.splice(state.topics.indexOf(other),1);
    } else if (body.op==='split') {
      const i=t.posts.findIndex(p=>p.id===body.postId);
      if (i<0 || t.posts.length===1 || t.posts[i].id===t.id) bad('请保留原始主帖');
      const [post]=t.posts.splice(i,1);
      state.topics.push({id:post.id,title:'',note:'',owner:'open',posts:[post],separate:true});
    } else bad('未知选题操作');
    state.editRevision=(state.editRevision??0)+1;
    return write(state);
  }
  return {load,capture,change};
}

// Use an actual interval. A first sample, missing readings or a counter reset is never a zero.
export function velocity(history) {
  const last=history.at(-1);
  if (last.views==null) return null;
  const candidates=history.slice(0,-1).map(p=>({p,ms:Date.parse(last.at)-Date.parse(p.at)}))
    .filter(x=>x.ms>=hour/4 && x.ms<=24*hour && x.p.views!=null)
    .sort((a,b)=>Math.abs(a.ms-2*hour)-Math.abs(b.ms-2*hour));
  const first=candidates[0];
  if (!first || last.views<first.p.views) return null;
  const delta=last.views-first.p.views;
  return {from:first.p.at,to:last.at,delta,rate:Math.round(delta*hour/first.ms*10)/10};
}
function shortInterval(history) {
  const last=history.at(-1),first=history[0];
  const ms=Date.parse(last.at)-Date.parse(first.at);
  if (ms<60000||ms>=hour/4||last.views==null||first.views==null||last.views<first.views) return null;
  return {minutes:Math.floor(ms/60000),delta:last.views-first.views};
}
export function present(state) {
  return {...state,topics:state.topics.map(t=>({...t,posts:t.posts.map(({history,...p})=>
    ({...p,...history.at(-1),samples:history.length,speed:velocity(history),short:shortInterval(history)}))}))};
}
