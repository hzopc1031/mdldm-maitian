const initialized=new WeakSet(),labels={queued:'排队中',paused:'已暂停',running:'执行中',sent:'已发送并核验',failed:'未发送',unknown:'结果未知，请核对',cancelled:'已取消'};
const time=value=>value?new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—';
const publicLink=(esc,url,text)=>/^https:\/\/x\.com\/[A-Za-z0-9_]+\/status\/\d+$/.test(url||'')?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`:'';
export function commentRows(esc,data){
 return `<p class="note">共 ${data.total} 条 · ${data.total?'当前显示 '+(data.offset+1)+'–'+Math.min(data.total,data.offset+data.limit):'暂无记录'}</p><div class="comment-records">${data.records.map(r=>`<article class="panel comment-record" data-comment-record="${esc(r.id)}"><div class="comment-record-head"><h2>@${esc(r.account)}</h2><span class="status-tag" data-state="${esc(r.state)}">${esc(labels[r.state]||r.state)}</span></div><p class="note">${esc(time(r.createdAt))} · AI：${esc(r.actor?.name||r.actor?.runtime||'未记录')} / ${esc(r.actor?.sessionId||'')} · 任务 ${esc(r.requestId)}</p><p>${publicLink(esc,r.root.url,'原帖')} → ${publicLink(esc,r.target.url,r.root.id===r.target.id?'直接回复原帖':'直接回复的评论')}${r.url?' → '+publicLink(esc,r.url,'查看发出的评论'):''}</p><div class="copy comment-content">${esc(r.content)}</div>${r.progress&&r.state==='running'?`<p role="status">${esc(({checking_account:'正在核验账户',checking_target:'正在核验回复对象',writing:'正在填写',submitting:'正在提交',verifying:'正在核验评论及回复关系'})[r.progress]||r.progress)}</p>`:''}${r.error?`<p class="system-notice error" role="alert">${esc(r.error)}</p>`:''}${r.context?`<details><summary>回复对象原文快照</summary><p>原帖 @${esc(r.context.root.handle)}</p><div class="copy">${esc(r.context.root.content)}</div>${r.root.id!==r.target.id?`<p>直接回复的评论 @${esc(r.context.target.handle)}</p><div class="copy">${esc(r.context.target.content)}</div>`:''}</details>`:''}<details><summary>来源与执行记录</summary><p class="note">记录 ${esc(r.id)} · 来源为AI调用方上报</p><p class="note">执行器：${esc(r.executor?.name||'尚未执行')} · 提交意图：${esc(time(r.submissionIntentAt))} · 核验：${esc(time(r.verifiedAt))}</p>${r.submissionIntentAt?`<a href="/api/comments/shot?id=${encodeURIComponent(r.id)}&name=before" target="_blank" rel="noopener">查看提交前原始截图</a>`:''}${r.state==='sent'?` · <a href="/api/comments/shot?id=${encodeURIComponent(r.id)}&name=after" target="_blank" rel="noopener">查看核验截图</a>`:''}</details>${['queued','paused'].includes(r.state)?`<button type="button" class="btn" data-comment-cancel="${esc(r.id)}">取消待发送任务</button>`:''}</article>`).join('')||'<div class="panel"><p>暂无评论任务。让AI复制接入指令后，通过工作台接口提交。</p></div>'}</div><div class="work-pagination"><button class="btn" data-comment-page="${Math.max(0,data.offset-data.limit)}" ${data.offset===0?'disabled':''}>上一页</button><button class="btn" data-comment-page="${data.offset+data.limit}" ${data.offset+data.limit>=data.total?'disabled':''}>下一页</button></div>`;
}
export function commentPage(esc,data){
 return `<main class="comment-page"><header class="publish-heading"><div><h1 class="h1">X评论</h1><p class="lead">AI决定回复谁、说什么；工作台负责执行、核验和留记录。</p></div><button type="button" class="btn" data-comment-prompt>复制AI评论接入指令</button></header><section class="panel"><p>仅接受已登录账户。原帖、直接回复对象和新评论分别记录；结果未知时停止重发。</p><label>状态 <select data-comment-state><option value="">全部</option>${Object.entries(labels).map(([state,label])=>`<option value="${state}">${label}</option>`).join('')}</select></label><p class="note" data-comment-message role="status">账号筛选沿用顶部X账户选择。</p></section><div data-comment-list>${commentRows(esc,data)}</div></main>`;
}
export function initCommentPage({esc,api,toast,accountId}){
 const root=document.querySelector('.comment-page');if(!root||initialized.has(root))return;initialized.add(root);let offset=0,loading=false;
 const stateSelect=root.querySelector('[data-comment-state]');
 const refresh=async()=>{
  if(loading||!root.isConnected)return;
  loading=true;
  const state=stateSelect.value,requestedOffset=offset;
  const changed=()=>stateSelect.value!==state||offset!==requestedOffset;
  const message=root.querySelector('[data-comment-message]');
  try{
   const data=await api('/api/comments?accountId='+encodeURIComponent(accountId)+'&state='+encodeURIComponent(state)+'&offset='+requestedOffset);
   if(root.isConnected&&!changed()){
    root.querySelector('[data-comment-list]').innerHTML=commentRows(esc,data);
    message.textContent='账号筛选沿用顶部X账户选择。';
   }
  }catch(error){
   if(root.isConnected&&!changed())message.textContent=error.message;
  }finally{
   loading=false;
   if(changed())void refresh();
  }
 };
 root.addEventListener('change',event=>{if(event.target.matches('[data-comment-state]')){offset=0;void refresh();}});
 root.addEventListener('click',async event=>{
  const prompt=event.target.closest('[data-comment-prompt]');if(prompt){try{const r=await fetch('/api/comments/ai-prompt');if(!r.ok)throw Error('暂未取得评论接入指令');await navigator.clipboard.writeText(await r.text());toast('已复制评论接入指令');}catch(error){toast(error.message);}return;}
  const page=event.target.closest('[data-comment-page]');if(page&&!page.disabled){offset=Number(page.dataset.commentPage);await refresh();return;}
  const cancel=event.target.closest('[data-comment-cancel]');if(!cancel||cancel.disabled)return;cancel.disabled=true;
  try{const r=await fetch('/api/comments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'cancel',id:cancel.dataset.commentCancel})}),data=await r.json();if(!r.ok)throw Error(data.error);await refresh();}catch(error){toast(error.message);}finally{cancel.disabled=false;}
 });
 const timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);return;}if(!document.hidden&&!root.querySelector('details[open]')&&!root.contains(document.activeElement))void refresh();},4000);
}
