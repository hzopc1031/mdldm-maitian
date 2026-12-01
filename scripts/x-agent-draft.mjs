// Local-only adapter for AI-authored X drafts. It never schedules or publishes.
import {readFile, mkdir, open, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {xWeightedCount} from '../src/platform-rules.mjs';

const base = 'http://127.0.0.1:18787';
const endpoint = '/api/prep/posts';
const fail = message => { throw Error(message); };
const clean = value => typeof value === 'string' ? value.trim() : '';

export function validate(input) {
  const {topics, pick, reason, content, account, column, sessionId} = input ?? {};
  if (!Array.isArray(topics) || topics.length !== 3 || topics.some(t=>!clean(t)||t.length>240)
      || new Set(topics.map(clean)).size !== 3) fail('请输入三个不同的候选话题。');
  if (!Number.isInteger(pick) || pick<1 || pick>3 || !clean(reason) || reason.length>240) fail('必须给出选题序号（1–3）和一句理由。');
  if (!clean(content) || !clean(column)) fail('缺少已选话题的 X 正文或麦田栏目。');
  if (xWeightedCount(clean(content))>280) fail('X 网页草稿仅试运行普通帖子：正文须在 280 加权字符内。');
  if (!/^@?[a-z0-9_]{1,15}$/i.test(clean(account))) fail('请明确指定 X 账号。');
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,159}$/.test(sessionId??'')) fail('请填真实会话 ID。');
  const runtime = input.runtime ?? 'other', name = input.agentName ?? 'Egg Agent';
  if (!['codex','dsh','grok','other'].includes(runtime) || !clean(name) || name.length>80 || /[\x00-\x1f\x7f]/.test(name)) fail('执行来源无效。');
  if (Object.hasOwn(input,'mode') || Object.hasOwn(input,'publish') || Object.hasOwn(input,'scheduledAt')) fail('本入口不接受发布、模式或排期参数。');
  return {topic:clean(topics[pick-1]), pick, reason:clean(reason), content:clean(content), account:clean(account).replace(/^@/,'').toLowerCase(), column:clean(column),
    actor:{runtime,name:clean(name),sessionId,basis:'declared'}};
}

async function request(path, payload) {
  const r = await fetch(base+path, {redirect:'error', ...(payload?{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(12500)});
  const j = await r.json();
  if (!r.ok || j.ok===false || j.error) fail([j.code??'HTTP '+r.status,j.error].filter(Boolean).join('：'));
  return j;
}

export async function run(input, {send=false, req=request, report=()=>{}, reserve, remember=async()=>{}, sleep=(ms)=>new Promise(r=>setTimeout(r,ms)), maxPoll=44}={}) {
  const x=validate(input);
  report('选题 '+x.pick+'：'+x.topic+'。理由：'+x.reason);
  const c=await req('/api/prep/contract');
  if(c.version!==4 || !c.fillModes?.includes('draft')) fail('当前麦田契约未确认支持草稿。');
  const hits=(c.xPublishAccounts??[]).filter(a=>clean(a.handle).replace(/^@/,'').toLowerCase()===x.account);
  if(hits.length!==1 || !hits[0].id) fail('麦田未确认该账号已登录，或账号匹配不唯一。');
  if(!c.columns?.some(it=>(it.name??it)===x.column)) fail('该栏目不在当前麦田列表中。');
  const accountId=hits[0].id;
  if(!send) return {state:'preview',account:'@'+x.account,topic:x.topic,mode:'draft',writes:0};
  if(typeof reserve!=='function') fail('缺少本机防重记录，未建稿。');
  const key=createHash('sha256').update(JSON.stringify([x.account,x.topic,x.content])).digest('hex');
  const marker='x-agent-draft:'+key;
  await reserve(key,marker);
  let id;
  const read=()=>req(endpoint+'/record?id='+encodeURIComponent(id));
  try {
    const created=await req(endpoint,{type:'create',accountId,column:x.column,
      scheduledAt:new Date(Date.now()+86400000).toISOString(),note:marker,
      input:{title:x.topic,content:x.content},actor:x.actor});
    id=created.post?.id;
    if(typeof id!=='string'||!id) fail('建稿未返回原稿 ID。');
    await remember(key,{id,state:'created',marker});
    const checked=await req(endpoint,{type:'check',id,platform:'x',actor:x.actor});
    if(checked.validation?.ok!==true || checked.post?.editions?.x?.state!=='prepared' || checked.post?.accountId!==accountId) fail('X 检查未通过或准备状态/目标账号不符，未存草稿。');
    const started=await req(endpoint,{type:'fill',id,platform:'x',mode:'draft',accountId,actor:x.actor});
    for(let n=0;n<=maxPoll;n++){
      const e=(n===0?started:await read()).post?.editions?.x;
      const p=e?.record?.evidence;
      if(e?.state==='draft_saved'){
        if(p?.savedAsDraft!==true || p?.submitted!==false) fail('草稿回执缺少未发布证明。');
        await remember(key,{id,state:'draft_saved',marker});
        return {id,state:'draft_saved',account:'@'+x.account,topic:x.topic,mode:'draft',submitted:false};
      }
      if(!['running','prepared'].includes(e?.state)) fail('平台结果：'+(e?.state??'unknown')+' '+(e?.record?.error??''));
      if(n<maxPoll) await sleep(2700);
    }
    fail('等待草稿结果超时。');
  } catch(error) {
    fail(error.message+' 保留原记录，勿自动重跑。'+(id?' 原稿 ID：'+id:' 查找麦田备注：'+marker));
  }
}

async function main() {
  const [, , file, opt, ...rest]=process.argv;
  if(!file || rest.length || (opt && opt!=='--save-draft')) fail('用法：node scripts/x-agent-draft.mjs <JSON文件> [--save-draft]');
  const input=JSON.parse(await readFile(file,'utf8'));
  const localDir=fileURLToPath(new URL('../data/x-agent-draft/',import.meta.url));
  const filename=key=>resolve(localDir,key+'.json');
  const result=await run(input,{send:opt==='--save-draft',report:console.log,
    reserve:async(key,marker)=>{
      await mkdir(localDir,{recursive:true,mode:0o700});
      let file;
      try { file=await open(filename(key),'wx',0o600); }
      catch(error) { if(error.code==='EEXIST') fail('已有本机防重记录，先核对原稿：'+filename(key)); throw error; }
      try { await file.writeFile(JSON.stringify({state:'starting',marker})+'\n'); } finally { await file.close(); }
    },
    remember:(key,value)=>writeFile(filename(key),JSON.stringify(value)+'\n',{mode:0o600})
  });
  console.log(JSON.stringify(result));
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) main().catch(error=>{ console.error(error.message);process.exitCode=1; });
