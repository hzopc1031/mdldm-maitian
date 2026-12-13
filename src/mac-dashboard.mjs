// Local opt-in. Only verified receipts create works. Only real observations create metrics.
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {beijingDay} from './l1-config.mjs';

export function dashboardEnabled(config, platform = process.platform) {
  return platform === 'darwin' && config.web?.port === 18787 && config.web.localDashboard === true;
}

const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const noteId = value => /^[a-f0-9]{24}$/i.test(value || '') ? value.toLowerCase() : null;
const noteUrl = id => 'https://www.xiaohongshu.com/explore/' + id;
const fields = ['views','likes','comments','favorites','shares'];
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const parse = text => { try { return JSON.parse(text); } catch { return null; } };

function noteTime(value) {
  const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d)(?::(\d\d))?$/.exec(value);
  if (!m) return null;
  const at = m[1]+'T'+m[2]+':'+(m[3] || '00')+'+08:00';
  return validTime(at) && beijingDay(at) === m[1] ? at : null;
}

// Keep the normal external:<platform>:<id> keys so later L1 observations enrich
// the same work. Do not invent a zero-view observation at publication time.
function receiptWriter(db) {
  const insert = db.prepare("INSERT OR IGNORE INTO episodes(id,name,dir,created_at) VALUES(?,?,'',?)");
  const task = db.prepare("INSERT INTO tasks(episode_id,platform,state,detail,url,updated_at) VALUES(?,?,'published','本机发布回执',?,?)");
  const snapshot = db.prepare('INSERT INTO snapshots(episode_id,taken_at,project) VALUES(?,?,?)');
  const known = new Set(db.prepare("SELECT url FROM tasks WHERE platform IN ('x','xhs') AND url IS NOT NULL").all()
    .map(r=>r.url.replace(/\/$/,'').replace('://twitter.com/', '://x.com/').toLowerCase()));
  return (platform,account,id,url,text,at) => {
    if (!validTime(at) || typeof text!=='string' || !text || known.has(url.toLowerCase())) return;
    const key = 'external:'+platform+':'+id;
    const title = Array.from(text.replace(/\s+/g,' ').trim()).slice(0,100).join('');
    if (!insert.run(key,title,at).changes) return;
    task.run(key,platform,url,at);
    snapshot.run(key,at,JSON.stringify({account,source:'local-publish-receipt',postId:id,text,created_at:at,
      platforms:{[platform]:{id,title,text,url,created_at:at,dateAccuracy:'time'}}}));
    known.add(url.toLowerCase());
  };
}

function importX(db,accounts,write) {
  const handles = new Map(accounts.filter(a=>a.handle).map(a=>[a.id,a.handle.toLowerCase()]));
  const editions = new Map();
  for (const {record} of db.prepare('SELECT record FROM publish_posts').iterate()) {
    const x = parse(record)?.editions?.x;
    if (x?.preparationId) editions.set(x.preparationId,x.content);
  }
  for (const {record} of db.prepare('SELECT record FROM publish_preparations').iterate()) {
    const r = parse(record);
    if (r?.platform !== 'x' || r.test || r.state !== 'published' || !r.evidence?.submitted) continue;
    const match = /^https:\/\/(?:x|twitter)\.com\/(\w{1,15})\/status\/(\d+)\/?$/i.exec(r.url);
    if (!match || handles.get(r.accountId) !== match[1].toLowerCase() ||
        r.account?.toLowerCase() !== match[1].toLowerCase() || (r.evidence.url && r.evidence.url !== r.url)) continue;
    write('x',r.account,match[2],'https://x.com/'+r.account+'/status/'+match[2],
      editions.get(r.id) || r.title, r.publishedAt || r.finishedAt);
  }
}

function importNotes(db,cache,publishing,write,saveObservation) {
  const {account,fetchedAt,notes} = cache;
  if (!account || publishing.account !== account) throw Error('本机小红书账号不匹配');
  const key = 'dashboard:xhs:'+account;
  const prior = db.prepare('SELECT value FROM meta WHERE key=?').get(key)?.value;
  const changed = validTime(fetchedAt) && (!prior || Date.parse(fetchedAt) > Date.parse(prior));
  const posts = [], excluded = [], scheduled = [], covered = new Set(), linked = new Set();
  const suppress = db.prepare("UPDATE tasks SET state='review_rejected',detail='创作中心未通过',updated_at=? WHERE episode_id=? AND platform='xhs' AND state='published' AND julianday(updated_at)<=julianday(?)");
  const owner = db.prepare('SELECT project FROM snapshots WHERE episode_id=?');
  for (const n of notes) {
    const id = noteId(n.noteId);
    if (n.publishId) linked.add(n.publishId);
    if (id && covered.has(id)) continue;
    if (id) covered.add(id);
    const title = String(n.title || id || '未命名笔记');
    if (n.status !== '已发布' || !id) {
      if (changed && id && n.status==='未通过') {
        const key = 'external:xhs:'+id;
        const old = parse(owner.get(key)?.project);
        if (old?.account===account && ['creator-analytics','local-publish-receipt'].includes(old.source))
          suppress.run(fetchedAt,key,fetchedAt);
      }
      excluded.push({title,status:n.status || '状态待核实',time:n.platformTime});
      continue;
    }
    if (changed) {
      const old = parse(owner.get('external:xhs:'+id)?.project);
      if (old?.account && old.account !== account) throw Error('小红书笔记账号归属冲突');
    }
    posts.push({id,text:title,url:noteUrl(id),created_at:noteTime(n.platformTime),dateAccuracy:'time',
      ...Object.fromEntries(fields.map(k=>[k,count(n[k])]))});
  }
  if (changed) {
    saveObservation({platform:'xhs',account,captured_at:fetchedAt,source:'creator-analytics',
      posts,followers:count(cache.accountMetrics?.followers)});
    db.prepare('INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)').run(key,fetchedAt);
  }
  for (const r of publishing.records) {
    if (r.account !== account || linked.has(r.id)) continue;
    const id = noteId(r.noteId) || noteId(/\/explore\/([a-f0-9]{24})(?:$|[?#])/i.exec(r.url)?.[1]);
    if (id && covered.has(id)) continue;
    if (id && ['published','creator_published'].includes(r.state)) {
      write('xhs',account,id,noteUrl(id),r.title,r.publishedAt);
    } else if (r.state === 'scheduled' && validTime(r.scheduledFor)) {
      scheduled.push({id:r.id,nick:r.title,name:r.title,schedule:r.scheduledFor,covers:[],tasks:[{platform:'xhs',state:'scheduled'}]});
    }
    if (id && ['scheduled','published','creator_published'].includes(r.state)) covered.add(id);
  }
  return {account,fetchedAt,published:posts.length,excluded,scheduled};
}

export function createDashboard({db,home,accounts,xhs,transaction,saveObservation,redact}) {
  const file = path.join(home,'data','xhs-publishing','analytics.json');
  const version = db.prepare('SELECT total_changes() AS writes, data_version AS revision FROM pragma_data_version');
  const stamp = () => {
    const {writes,revision} = version.get();
    const f = fs.statSync(file,{throwIfNoEntry:false});
    return [writes,revision,f?.mtimeMs,f?.size].join('/');
  };
  let previous, info = {}, failure = null;
  function sync() {
    const current = stamp();
    if (current === previous) return;
    try {
      const cache = xhs.analytics(new URLSearchParams());
      const publishing = xhs.read();
      const routes = accounts();
      info = transaction(()=>{
        const write = receiptWriter(db);
        importX(db,routes,write);
        return importNotes(db,cache,publishing,write,saveObservation);
      });
      failure = null;
      // Detect other writers and an atomic cache replacement during import.
      const after = stamp().split('/');
      previous = [after[0],...current.split('/').slice(1)].join('/');
    } catch (error) {
      failure = redact(error.message);
      throw error;
    }
  }
  async function refresh() {
    const before = xhs.analytics(new URLSearchParams());
    if (before.refreshing) throw Error('小红书正在刷新');
    let data = xhs.analytics(new URLSearchParams('refresh=1'));
    while (data.refreshing) {
      await sleep(500);
      data = xhs.analytics(new URLSearchParams());
    }
    if (data.error || !validTime(data.fetchedAt) || data.fetchedAt === before.fetchedAt)
      throw Error(data.error || '没有取得新的小红书观测');
    sync();
    return {account:info.account,capturedAt:info.fetchedAt,count:info.published,coverage:'creator-analytics'};
  }
  return {sync,refresh,read:()=>({...info,error:failure})};
}

// Work counts and measured cohorts are distinct when new receipts predate collection.
export function withReceipts(summary,episodes) {
  if (!['x','xhs'].includes(summary.platform) || !summary.account) return summary;
  const works = episodes.filter(e=>e.tasks.some(t=>t.platform===summary.platform && t.state==='published'));
  const today = works.filter(e=>validTime(e.publishedAt) && beijingDay(e.publishedAt)===summary.date);
  const cohort = (rows,original) => {
    if (!rows.length) return original;
    const metrics = rows.map(e=>e.tasks.find(t=>t.platform===summary.platform)?.m);
    return {...original,count:rows.length,metrics:Object.fromEntries(fields.map(k=>[k,
      metrics.every(m=>Number.isFinite(m?.[k])) ? metrics.reduce((s,m)=>s+m[k],0) : null]))};
  };
  if (!works.length) return summary;
  return {...summary,publishedToday:cohort(today,summary.publishedToday),
    currentWorks:cohort(works,summary.currentWorks),
    freshness:{...summary.freshness,label:'已发布 '+works.length+' 篇，已采集 '+summary.observedWorks+' 篇 · '+summary.freshness.label}};
}

// The dedicated 9333 workflow verifies its own account. Never substitute a
// fabricated login in the generic 9340 slot. Serialize it with the other L1 jobs.
export async function runDashboardMidnight({now,onProgress,services,runMidnight,busy,startNotes}) {
  const status = () => {
    const {platforms,xAccounts,...rest} = services.getStatus();
    const bound = xAccounts.filter(a=>a.handle);
    return {...rest,xAccounts:bound,platforms:Object.fromEntries(Object.entries(platforms).filter(([p,s])=>
      p!=='xhs' && (p==='x' ? bound.length>0 : !!s.identity?.confirmedAt)))};
  };
  const result = await runMidnight({now,onProgress,services:{...services,getStatus:id=>id ? services.getStatus(id) : status()}});
  if (!services.getStatus().platforms.xhs?.selected) return result;
  delete result.skipped;
  delete result.reason;
  const startedAt = new Date().toISOString();
  result.platforms.xhs = {state:'running',startedAt};
  onProgress(result);
  try {
    const deadline = Date.now()+1200000;
    while (busy() && Date.now()<deadline) await sleep(5000);
    if (busy()) throw Error('工作台忙，未启动小红书更新');
    const record = await startNotes();
    result.platforms.xhs = {...record.collection,startedAt:record.startedAt,endedAt:record.endedAt,ok:record.ok,error:record.error};
  } catch(error) {
    result.platforms.xhs = {startedAt,ok:false,error:error.message};
  }
  result.ok = Object.values(result.platforms).every(p=>p.ok);
  result.endedAt = new Date().toISOString();
  onProgress(result);
  return result;
}
