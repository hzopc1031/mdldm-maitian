import {createTopicScheduler} from './x-topics-schedule.mjs';
import { randomUUID } from 'node:crypto';
import { localRequestAllowed } from './web-auth.mjs';
import { xReadError, xReadAccountId, normalizeXReadInput } from './x-read.mjs';
import { createTopicStore, present } from './x-topics.mjs';

const invalid=msg=>{ throw xReadError('INVALID_INPUT',msg); };
async function parse(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) invalid('请提交 JSON');
  const chunks=[];
  let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    if (size>24576) throw xReadError('TOO_LARGE','请求过长',413);
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { invalid('请求格式无效'); }
}

function request(body,state,automatic) {
  const input={accountId:state.accountId,actor:{runtime:'other',name:automatic?'麦田选题中心 · 自动采样':'麦田选题中心 · 手动采样',sessionId:'topics-'+randomUUID()}};
  let source;
  if (body.op==='review') {
    const ids=body.postIds;
    if (!Array.isArray(ids)||!ids.length||ids.length>10) invalid('一次复扫 1–10 条');
    const posts=new Map(state.topics.flatMap(t=>t.posts.map(p=>[p.id,p.url])));
    if (!ids.every(id=>posts.has(id))) invalid('复扫仅支持本账号已收录的帖子');
    input.postUrls=ids.map(id=>posts.get(id));
    input.includeProfile=false;
    source={source:'review'};
  } else if (body.source==='links') {
    if (!Array.isArray(body.links)||!body.links.length||body.links.length>10) invalid('请粘贴 1–10 条 X 原帖链接');
    input.postUrls=body.links.map(link=>{
      if (typeof link!=='string') invalid('原帖链接无效');
      return link.trim().split(/[?#]/)[0].replace(/\/$/,'');
    });
    input.includeProfile=false;
    source={source:'links'};
  } else {
    source={source:body.source,lang:body.lang??'zh',limit:body.limit??30,blueVerifiedOnly:false};
    if (body.source==='list') source.listUrl=body.listUrl;
    if (['search_top','search_latest'].includes(body.source)) source.query=body.query;
    Object.assign(input,source);
  }
  try { normalizeXReadInput(input.postUrls?'metrics':'feed',input); }
  catch (e) { invalid(e.message); }
  return {input,source};
}

export function createTopicBoard({home,accounts,collect,send,redact,scheduling}) {
  const store=createTopicStore(home);
  async function run(body,state,automatic=false) {
    const {accountId:id,handle}=state;
    const {input,source}=request(body,state,automatic);
    const response=await collect(input,{automatic});
    if (response.accountId!==id || response.handle!==handle ||
        !accounts().some(a=>a.id===id&&a.handle===handle))
      throw xReadError('ACCOUNT_CHANGED','账号已变更，本批结果未入库',409);
    // Reload after Chrome returns so concurrent notes and assignments survive.
    return store.capture(response,source,{automatic});
  }
  const schedule=scheduling && createTopicScheduler({home,store,accounts,run,...scheduling});
  async function handle(req,res,url) {
    try {
      if (!localRequestAllowed(req)) throw xReadError('LOCAL_ONLY','仅限本机同源访问',403);
      if (!['GET','POST'].includes(req.method)) throw xReadError('METHOD','请求方法不符',405);
      const body=req.method==='GET'?{accountId:url.searchParams.get('accountId'),op:'list'}:await parse(req);
      const id=body?.accountId;
      if (typeof id!=='string'||!xReadAccountId.test(id)) invalid('请选择独立 X 账号');
      const selected=accounts().find(a=>a.id===id);
      if (!selected?.handle) throw xReadError('LOGIN_REQUIRED','所选账号未确认登录，请先到账号与采集核对',409);
      if (req.method==='GET' && url.searchParams.get('status')==='1' && schedule)
        return send(res,200,{accountId:id,plan:schedule.status(id)});
      let state=store.load(id,selected.handle);
      if (body.op==='scan'||body.op==='review') state=await run(body,state);
      else if((body.op==='schedule'||body.op==='channel') && schedule) schedule.configure(state,body);
      else if(body.op!=='list') state=store.change(id,selected.handle,body);
      const plan=schedule?.status(id);
      const technical=plan?.tech?schedule.technicalFeed(state):undefined;
      return send(res,200,{...present(state),plan,technical});
    } catch (e) {
      const known=Number.isInteger(e.status)&&e.status>=400&&e.status<600;
      return send(res,known?e.status:500,{code:known?e.code:'TOPICS_ERROR',
        error:known?redact(e.message):'选题数据读取或保存失败，请检查本机文件。',needsAttention:!!e.needsAttention});
    }
  }
  return Object.assign(handle,{tick:schedule?.tick});
}
