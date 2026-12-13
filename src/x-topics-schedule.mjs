import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {xReadAccountId,xReadError} from './x-read.mjs';
import {present} from './x-topics.mjs';
import {rankTopic} from './web/topic-rank.js';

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
function nextSlots(ms,interval) {
  const slots=[];
  for(let t=Math.floor(ms/minute)*minute+minute;slots.length<2;t+=minute){
    const slot=topicSlot(t,interval);
    if(slot)slots.push(slot);
  }
  return slots;
}

// Keep room for strong new candidates even if the writer has many saved topics.
export function reviewTargets(state,now) {
  const rows=present(state).topics.filter(t=>t.owner!=='skip').map(t=>({...rankTopic(t,now),owner:t.owner}))
    .filter(({age,p,weak})=>!weak && age>=0 && age<=48 && p.views!=null &&
      now-Date.parse(p.at)>=75*minute && p.createdAt && now-Date.parse(p.createdAt)<=48*60*minute)
    .sort((a,b)=>b.heat-a.heat);
  const picks=[...rows.filter(t=>t.owner!=='open').slice(0,2),...rows.filter(t=>!t.p.speed).slice(0,2),...rows];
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
  let active=false;
  function read(){
    if(!fs.existsSync(file))return {enabled:false,revision:0,events:[]};
    const s=JSON.parse(fs.readFileSync(file,'utf8'));
    if(s.schema!==1||!xReadAccountId.test(s.accountId)||!s.handle||typeof s.enabled!=='boolean'||
       !Number.isSafeInteger(s.revision)||!Array.isArray(s.events)||!s.listUrl||!s.query||![1,2].includes(s.interval))
      throw xReadError('BAD_SCHEDULE','选题计划损坏，自动任务已停止',409);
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
    let s;
    try{s=read();}catch{return {blocked:'计划文件读取失败，已停止自动任务'};}
    if(s.accountId && s.accountId!==id)return {blocked:'本机计划已绑定其他 X 账号'};
    return {enabled:s.enabled,revision:s.revision,running:active,query:s.query,listUrl:s.listUrl,
      interval:s.interval??1,reason:s.reason,events:s.events.slice(0,8),next:s.enabled?nextSlots(clock(),s.interval):[]};
  }
  function configure(state,body) {
    const s=read();
    if(s.accountId && (s.accountId!==state.accountId || s.handle!==state.handle))
      throw xReadError('ACCOUNT_CHANGED','计划绑定的账号不匹配',409);
    if(body.scheduleRevision!==s.revision)throw xReadError('CONFLICT','计划刚刚变更，请读取本地记录后再操作',409);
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
      s.interval=body.interval??s.interval??1;
      if(![1,2].includes(s.interval))invalid('采集间隔只能为一小时或两小时');
      s.failures=0;
    }else if(!s.accountId)invalid('尚未设置计划');
    s.enabled=body.enabled;
    s.reason=body.enabled?'':'手动暂停';
    write(s);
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
      const postIds=reviewTargets(state,now);
      if(!postIds.length)return {result:'skip',message:'暂无间隔满 75 分钟的候选'};
      body={op:'review',postIds};
    }else{
      body={op:'scan',source,limit:20,...(source==='list'?{listUrl:s.listUrl,lang:'all'}:{query:s.query,lang:'zh'})};
    }
    if(!await portsFree())return {result:'skip',message:'专用浏览器已占用'};
    if(!read().enabled||busy()||lockReason(home,clock())||topicSlot(clock(),s.interval)?.at!==slot.at)
      return {result:'skip',message:'让出本轮，等待下个时段'};
    const captured=await run(body,state,true);
    const {scanned,added,updated,missed}=captured.runs[0];
    return {result:'ok',scanned,added,updated,missed,topicRevision:captured.revision};
  }
  async function tick(){
    if(active)return;
    const now=clock();
    if(!topicSlot(now))return;
    const s=read(),slot=topicSlot(now,s.interval);
    if(!s.enabled || !slot || (s.lastSlot && s.lastSlot>=slot.at))return;
    // Persist the reservation before any I/O with Chrome, including across a server restart.
    s.lastSlot=slot.at;
    write(s);
    active=true;
    try{
      let event;
      try{event=await execute(s,slot);}
      catch(error){
        const code=String(error.code||'READ_FAILED').replace(/[^A-Z0-9_]/g,'').slice(0,48);
        event=code==='BUSY'?{result:'skip',message:'有其他任务占用'}:{result:'error',message:code};
      }
      const latest=read();
      if(latest.accountId!==s.accountId || latest.lastSlot!==slot.at)return;
      if(event.result==='error'){
        latest.failures=(latest.failures||0)+1;
        if(stopCodes.has(event.message)||latest.failures>=3){
          latest.enabled=false;
          latest.reason=stopCodes.has(event.message)?'请核对账号、访问限制或互斥状态后恢复':'连续三次失败，已暂停';
        }
      }else if(event.result==='ok')latest.failures=0;
      latest.events=[{...slot,...event,finishedAt:iso(clock())},...latest.events].slice(0,64);
      write(latest);
      return latest.events[0];
    }finally{active=false;}
  }
  return {tick,status,configure};
}
