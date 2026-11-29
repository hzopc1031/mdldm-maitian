// Identity comes from the signed-in account menu, never the user-entered label.
function xActionProgressHTML(last){
 const seconds=Math.max(0,Math.floor((Date.now()-Date.parse(last?.startedAt))/1000));
 const duration=Number.isFinite(seconds)?`已用 ${Math.floor(seconds/60)} 分 ${seconds%60} 秒`:'';
 const limit=last?.type==='collect'&&last?.progress?.deadline?' · 本次更新最长10分钟，超时会显示错误':'';
 return `<p class="note" role="status">${esc(last?.progress?.message||'操作进行中…')}</p><p class="note">${duration}${limit}</p>`;
}
function xActionErrorHTML(last){
 if(!last?.error)return '';
 const lines=last.error.trim().split(/\r?\n/),line=lines.find(v=>v.startsWith('L1 失败：'))||lines.at(-1)||'更新失败';
 return `<p class="system-notice error" role="alert">${esc(line.slice(0,500))}</p>`;
}
function xLoginNoticeHTML(notice,last,loginStatus){
 if(!notice?.message)return '';
 const previous=notice.attemptStartedAt!==last?.startedAt||last?.done!==false||loginStatus==='logged_in';
 if(loginStatus==='logged_in')return `<details class="system-result" data-x-login-notice><summary>此前登录提示（已恢复登录）</summary><p>${esc(notice.message)}</p><p class="note">${esc(when(notice.observedAt))}</p></details>`;
 return `<div class="system-result error" role="alert" data-x-login-notice><p>X 提示：${esc(notice.message)}</p><p class="note">${previous?'此前登录':'本次登录'} · ${esc(when(notice.observedAt))}</p></div>`;
}
function xAccountCards(O){
 const busy=!!O.actions?.some(a=>!a.done)||!!pendingAction;
 const accounts=O.xAccounts||[{id:'default',label:'X',handle:O.health?.platforms?.x?.account,status:O.health?.platforms?.x}];
 const cards=accounts.map(a=>{
  const s=(a.id===(O.xAccountId||'default')?O.health?.platforms?.x:a.status)||a.status||{},last=s.last,native=last?.nativeLogin===true,running=s.state==='running';
  const actionName={login:a.sharedRoute?'检查登录':'登录',connect:'接入账户',doctor:'检查账号',sync:'取链接',collect:'更新数据'}[last?.type]||'操作';
  const action=(type,text,disabled=false)=>`<button class="btn" type="button" ${disabled||busy&&!running?'disabled ':''}data-act='${esc(JSON.stringify({type,platform:'x',accountId:a.id}))}'>${esc(text)}</button>`;
  const available=(O.xLocalAccounts||[]).filter(r=>(!a.handle||a.handle.toLowerCase()===r.handle.toLowerCase())&&!accounts.some(other=>other.id!==a.id&&(other.sharedRoute?.key===r.key||other.handle?.toLowerCase()===r.handle.toLowerCase())));
  const connect=!a.sharedRoute&&available.length?`<form data-x-connect="${esc(a.id)}" class="platform-account-form"><label>接入已有账户<select name="routeKey" required ${busy?'disabled':''}><option value="">选择现有专用浏览器账户</option>${available.map(r=>`<option value="${esc(r.key)}">${esc(r.label)} · @${esc(r.handle)}</option>`).join('')}</select></label><button class="btn" type="submit" ${busy?'disabled':''}>接入已有账户</button><p class="note">核验当前登录后接入，无需重复登录。</p><p role="status" data-x-connect-message></p></form>`:'';
  return `<section class="panel system-account" data-x-account="${esc(a.id)}"><h3>${logo('x')} ${esc(a.label)} ${platformLoginHTML(s)}</h3><p class="system-account-name">${esc(a.handle?'@'+a.handle:'尚未登录绑定')}</p><p class="note">${a.sharedRoute?'已接入现有专用Chrome；登录、采集、发帖和评论共用此账户。':a.handle?'已绑定的账号须保持一致；换账号请新增账户。':'在原生Chrome自行登录，完成后关闭该专用窗口，再点确认登录。'}</p>${connect}<p class="note account-freshness">${esc(a.summary?.freshness?.label||'尚无采集数据')}</p><p class="note system-login-state">${s.identity?.confirmedAt?`最近确认登录：${esc(when(s.identity.confirmedAt))}`:'尚未确认账号登录'}</p><p class="note system-action-scope">更新今天00:00至点击时发布的作品数据，并读取当前粉丝数。</p>${xLoginNoticeHTML(s.loginNotice,last,s.loginStatus?.state)}<div class="btns">${action('login',running&&last?.type==='login'?'正在核验…':a.sharedRoute?'检查登录':'登录账号',running)}${action('collect',running&&last?.type==='collect'?'正在更新…':'更新今日作品数据',!a.handle||running)}</div>${running?`${xActionProgressHTML(last)}${last?.type==='login'&&native?`<div class="btns">${action('show-login','显示登录窗口')}${action('confirm-login',last.progress?.stage==='checking_login'?'正在核验…':'确认登录',last.progress?.stage==='checking_login')}${action('cancel-login','停止等待')}</div>`:last?.type==='login'&&!a.sharedRoute?`<div class="btns">${action('show-login','显示登录窗口')}${action('cancel-login','取消登录')}</div>`:''}`:last?`<div class="system-result ${last.ok?'success':'error'}"><p>${last.ok?actionName+'已完成':'操作未完成'}</p><p class="note">${esc(when(last.endedAt||last.startedAt))}</p>${xActionErrorHTML(last)}${last.error?`<details><summary>查看错误详情</summary><pre class="copy">${esc(last.error)}</pre></details>`:''}</div>`:''}</section>`;
 }).join('');
 return `<section class="x-account-section" id="platform-x" aria-labelledby="x-account-heading">
   <div class="panel"><h2 class="h2" id="x-account-heading">X 账户</h2><p class="note">同一账号的登录、采集、发帖和评论共用一个入口。已有专用Chrome可直接接入；备注仅方便区分。</p><form data-add-x-account class="platform-account-form"><label>账户备注<input name="label" maxlength="60" required placeholder="例如：工作号、生活号"></label><button type="submit" class="btn pri">新增 X 账户</button><p role="status" data-x-account-message></p></form></div>
   <div class="grid system-accounts x-account-grid">${cards}</div>
 </section>`;
}
document.addEventListener('submit',async event=>{
 const connect=event.target;if(connect.matches('[data-x-connect]')){
  event.preventDefault();if(pendingAction)return;
  const button=connect.querySelector('button'),message=connect.querySelector('[data-x-connect-message]');
  const action={type:'connect',platform:'x',accountId:connect.dataset.xConnect,routeKey:connect.elements.namedItem('routeKey').value};
  pendingAction=action;button.disabled=true;message.textContent='正在核验现有登录…';
  try{const r=await fetch('/api/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(action)}),data=await r.json();if(!r.ok)throw Error(data.error||'接入失败');pendingAction=null;await load();}
  catch(e){message.textContent=e.message;pendingAction=null;button.disabled=false;}return;
 }
 const form=event.target;if(!form.matches('[data-add-x-account]'))return;event.preventDefault();
 const button=form.querySelector('button'),message=form.querySelector('[data-x-account-message]');button.disabled=true;message.textContent='正在新增…';
 try{
  const response=await fetch('/api/l1/x-accounts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({label:form.elements.namedItem('label').value})}),result=await response.json();
  if(!response.ok)throw Error(result.error||'新增失败');
  message.textContent='账户已新增，请点击登录账号。';await load();
 }catch(error){message.textContent=error.message;}finally{button.disabled=false;}
});
