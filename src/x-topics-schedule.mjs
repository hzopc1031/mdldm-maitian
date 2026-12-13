import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {xReadAccountId,xReadError} from './x-read.mjs';
import {present} from './x-topics.mjs';
import {rankTopic} from './web/topic-rank.js';

import {channelQuery,mixedRank,lanes,techCandidates,isAwardPost} from './web/topic-channels.js';

const minute=60000;
const iso=ms=>new Date(ms).toISOString();
const local=ms=>new Date(ms+8*60*minute);
const stopCodes=new Set(['X_ACCOUNT_LOGIN_REQUIRED','X_LOGIN_REQUIRED','ACCOUNT_CHANGED','X_ACCOUNT_MISMATCH',
  'X_RATE_LIMITED','X_CHALLENGE','X_BROWSER_DISABLED','LOGIN_REQUIRED','X_LOCK_UNAVAILABLE']);
const invalid=msg=>{throw xReadError('INVALID_INPUT',msg);};

// Shanghai time. No catch-up queue. Allow exactly one attempt in each one-minute window.
export function topicSlot(ms,interval=1) {
  const d=local(ms),hour=d.getUTCHours(),m=d.getUTCMinutes();
  const index=(hour-7)/interval;
  if(index<0 || !Number.isInteger(index) || (m!==17 && m!==43))return null;
  const source=m===43?'review':index%2===0?'list':index%4===1?'search_top':'search_latest';
  return {at:iso(Math.floor(ms/minute)*minute),source};
}
// Fixed on purpose. Keep all primary slots and avoid Gemini's :22 posting hours.
const rotations=[
  [[7,'everyday'],[10,'awards'],[14,'moments'],[19,'shows']],
  [[8,'shows'],[11,'moments'],[15,'awards'],[20,'everyday']]
];
export function channelSlot(ms,index){
  const d=local(ms),h=d.getUTCHours(),m=d.getUTCMinutes();
  if(m!==19 && m!==45)return null;
  for(const [hour,lane] of rotations[index]||[]){
    const review=m===45;
    if(h!==hour+Number(review))continue;
    const source=review?'review':'search_top';
    return {at:iso(Math.floor(ms/minute)*minute),lane,source};
  }
  return null;
}
const slotFor=(ms,s)=>s.mixed?channelSlot(ms,s.index):topicSlot(ms,s.interval);
function nextSlots(ms,plan) {
  const slots=[];
  for(let t=Math.floor(ms/minute)*minute+minute;slots.length<2 && t<=ms+2*86400000;t+=minute){
    const slot=slotFor(t,plan);
    if(slot)slots.push(slot);
  }
  return slots;
}

export function reviewTargets(state,now,plan={},lane) {
  const rows=present(state).topics.filter(t=>t.owner!=='skip')
    .map(t=>({...(plan.mixed?mixedRank(t,plan,now):rankTopic(t,now)),owner:t.owner}))
    .filter(({age,p,weak,channel})=>!weak && channel!=='tech' && age>=0 && age<=48 && p.views!=null &&
      now-Date.parse(p.at)>=75*minute && p.createdAt && now-Date.parse(p.createdAt)<=48*60*minute)
    .sort((a,b)=>Number(b.isToday||false)-Number(a.isToday||false)||b.heat-a.heat);
  const matching=lane?rows.filter(t=>t.channel===lanes[lane].channel):rows;
  // Prioritize this round's category. Fill any open positions with other eligible posts.
  const picks=[...matching.filter(t=>t.owner!=='open').slice(0,2),...matching.filter(t=>!t.p.speed).slice(0,2),...matching,...rows];
  return [...new Set(picks.map(t=>t.p.id))].slice(0,6);
}

function lockReason(home,now) {
  const queue=path.join(home,'drive-x-queue');
  if(!fs.existsSync(queue))return '发布互斥目录不可用';
  if(fs.existsSync(path.join(queue,'send.lock')))return '发布或核验占用';
  if(fs.existsSync(path.join(home,'x-replies','run.lock')))return '回复任务占用';
  const batch=fs.statSync(path.join(queue,'batch.json'),{throwIfNoEntry:false});
  if(batch && now-batch.mtimeMs<3*minute)return '发布队列刚刚更新';
  // draft/send release the Chrome lock before public verification or Drive archiving ends.
  // Inspect only local receipt state. Never read the source Markdown or touch the queue.
  for(const entry of fs.readdirSync(queue,{withFileTypes:true})){
    if(!entry.isFile() || entry.name==='batch.json' || !entry.name.endsWith('.json'))continue;
    let receipt;
    try{receipt=JSON.parse(fs.readFileSync(path.join(queue,entry.name),'utf8'));}
    catch{return '发布记录暂不可读';}
    if(receipt?.driveFileId && !['archive_complete','withdrawn'].includes(receipt.stage))
      return '有草稿或发帖记录待核验、归档';
  }
  return '';
}

export function createTopicScheduler({home,store,accounts,run,busy,portsFree,clock=Date.now}) {
  const file=path.join(home,'data','x-topics-schedule.json');
  let active=null;
  const find=(root,id)=>root.accountId===id?root:root.channels?.find(c=>c.accountId===id);
  const conflict=()=>{throw xReadError('CONFLICT','计划刚刚变更，请读取本地记录后再操作',409);};
  function read(){
    if(!fs.existsSync(file))return {enabled:false,revision:0,events:[]};
    const s=JSON.parse(fs.readFileSync(file,'utf8'));
    if(s.schema!==1||!xReadAccountId.test(s.accountId)||!s.handle||typeof s.enabled!=='boolean'||
       !Number.isSafeInteger(s.revision)||!Array.isArray(s.events)||!s.listUrl||!s.query||![1,2].includes(s.interval))
      throw xReadError('BAD_SCHEDULE','选题计划损坏，自动任务已停止',409);
    const channels=s.channels??[];
    if(!Array.isArray(channels) || channels.length>2 ||
       new Set([s.accountId,...channels.map(c=>c.accountId)]).size!==channels.length+1 ||
       channels.some((c,i)=>c.index!==i||!xReadAccountId.test(c.accountId)||!c.handle||c.mixed!==true||
         typeof c.tech!=='boolean'||typeof c.enabled!=='boolean'||!Array.isArray(c.events)))
      throw xReadError('BAD_SCHEDULE','副号计划无效，自动任务已停止',409);
    return s;
  }
  function write(s) {
    const tmp=file+'.'+randomUUID();
    fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
    try{
      s.revision++;
      fs.writeFileSync(tmp,JSON.stringify(s),{flag:'wx',mode:0o600,flush:true});
      fs.renameSync(tmp,file);
    }finally{fs.rmSync(tmp,{force:true});}
  }
  function status(id) {
    let root;
    try{root=read();}catch{return {blocked:'计划文件读取失败，已停止自动任务'};}
    const s=root.accountId?find(root,id):root;
    if(!s)return {blocked:'本账号未设置独立计划',revision:root.revision,canEnroll:(root.channels?.length??0)<2};
    const mode=s.mixed?{mixed:true,tech:s.tech,example:s.example,handle:s.handle,slots:rotations[s.index]}:{};
    return {...mode,enabled:s.enabled,revision:root.revision,running:active===id,query:s.query,listUrl:s.listUrl,
      interval:s.interval??1,reason:s.reason,events:s.events.slice(0,8),next:s.enabled?nextSlots(clock(),s):[]};
  }
  function technicalFeed(state){
    const root=read(),plan=find(root,state.accountId);
    if(!plan?.mixed||!plan.tech||plan.handle!==state.handle)return [];
    if(!accounts().some(a=>a.id===root.accountId&&a.handle===root.handle))return [];
    return techCandidates(present(store.load(root.accountId,root.handle)),clock());
  }
  function configure(state,body) {
    const root=read(),s=root.accountId?find(root,state.accountId):root;
    if(body.op==='channel'){
      if(!root.accountId||s||(root.channels?.length??0)>=2||typeof body.tech!=='boolean')
        invalid('仅支持两个独立副号，不能覆盖已配置的账号');
      if(body.scheduleRevision!==root.revision)conflict();
      const channels=root.channels??=[];
      const option={accountId:state.accountId,handle:state.handle,index:channels.length,
        mixed:true,tech:body.tech,enabled:true,events:[],failures:0};
      if(body.exampleId){
        const p=present(state).topics.flatMap(t=>t.posts).find(p=>p.id===body.exampleId);
        if(!p||p.author!==state.handle.toLowerCase()||p.views==null||p.reply||p.repost||!isAwardPost(p))
          invalid('参考样本须为本账号可核验的奖项原帖');
        option.example={kind:'award',url:p.url,at:p.at,createdAt:p.createdAt,views:p.views,likes:p.likes,
          replies:p.replies,excerpt:p.content.slice(0,120)};
      }
      channels.push(option);
      return write(root);
    }
    if(!s || (s.accountId&&s.handle!==state.handle))
      throw xReadError('ACCOUNT_CHANGED','计划绑定的账号不匹配',409);
    if(body.scheduleRevision!==root.revision)conflict();
    if(typeof body.enabled!=='boolean')invalid('请明确开启或暂停');
    if(body.enabled){
      if(active)throw xReadError('BUSY','上一轮采样还未结束',409);
      if(!s.accountId){
        const {listUrl,query}=body;
        if(!listUrl || !state.sources.some(x=>x.source==='list' && x.listUrl===listUrl) ||
           !query || !state.sources.some(x=>['search_top','search_latest'].includes(x.source) && x.query===query))
          invalid('请先成功采集一个列表和一个关键词搜索');
        Object.assign(s,{schema:1,accountId:state.accountId,handle:state.handle,listUrl,query});
      }
      if(!s.mixed){
        s.interval=body.interval??s.interval??1;
        if(![1,2].includes(s.interval))invalid('采集间隔只能为一小时或两小时');
      }
      s.failures=0;
    }else if(!s.accountId)invalid('尚未设置计划');
    s.enabled=body.enabled;
    s.reason=body.enabled?'':'手动暂停';
    write(root);
  }
  async function execute(s,slot){
    const now=clock();
    const reason=lockReason(home,now);
    if(reason||busy())return {result:'skip',message:reason||'工作台有在途任务'};
    const account=accounts().find(a=>a.id===s.accountId && a.handle===s.handle);
    if(!account)throw xReadError('ACCOUNT_CHANGED','自动采集账号需核对',409);
    const state=store.load(s.accountId,s.handle);
    const {source}=slot;
    let body;
    if(source==='review'){
      const postIds=reviewTargets(state,now,s,slot.lane);
      if(!postIds.length)return {result:'skip',message:'暂无间隔满 75 分钟的候选'};
      body={op:'review',postIds};
    }else if(s.mixed){
      body={op:'scan',source,limit:20,query:channelQuery(slot.lane,now),lang:'zh'};
    }else{
      body={op:'scan',source,limit:20,...(source==='list'?{listUrl:s.listUrl,lang:'all'}:{query:s.query,lang:'zh'})};
    }
    if(!await portsFree())return {result:'skip',message:'专用浏览器已占用'};
    if(!find(read(),s.accountId)?.enabled||busy()||lockReason(home,clock())||slotFor(clock(),s)?.at!==slot.at)
      return {result:'skip',message:'让出本轮，等待下个时段'};
    const captured=await run(body,state,true);
    const {scanned,added,updated,missed}=captured.runs[0];
    return {result:'ok',scanned,added,updated,missed,topicRevision:captured.revision};
  }
  async function tick(){
    if(active)return;
    const now=clock();
    if(!topicSlot(now)&&!channelSlot(now,0)&&!channelSlot(now,1))return;
    const root=read();
    const s=[root,...(root.channels??[])].find(p=>p.enabled&&slotFor(now,p));
    if(!s)return;
    const slot=slotFor(now,s);
    if(s.lastSlot && s.lastSlot>=slot.at)return;
    // Persist the reservation before any I/O with Chrome, including across a server restart.
    s.lastSlot=slot.at;
    write(root);
    active=s.accountId;
    try{
      let event;
      try{event=await execute(s,slot);}
      catch(error){
        const code=String(error.code||'READ_FAILED').replace(/[^A-Z0-9_]/g,'').slice(0,48);
        event=code==='BUSY'?{result:'skip',message:'有其他任务占用'}:{result:'error',message:code};
      }
      const nextRoot=read(),latest=find(nextRoot,s.accountId);
      if(latest?.accountId!==s.accountId || latest.lastSlot!==slot.at)return;
      if(event.result==='error'){
        latest.failures=(latest.failures||0)+1;
        if(stopCodes.has(event.message)||latest.failures>=3){
          latest.enabled=false;
          latest.reason=stopCodes.has(event.message)?'请核对账号、访问限制或互斥状态后恢复':'连续三次失败，已暂停';
        }
      }else if(event.result==='ok')latest.failures=0;
      latest.events=[{...slot,...event,finishedAt:iso(clock())},...latest.events].slice(0,64);
      write(nextRoot);
      return latest.events[0];
    }finally{active=null;}
  }
  return {tick,status,configure,technicalFeed};
}
