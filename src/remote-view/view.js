'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[<>&"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const fmt=n=>n==null?'—':n>=10000?Number((n/10000).toFixed(2))+'万':n.toLocaleString('zh-CN');
const date=v=>v?new Date(v).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}).slice(5,16):'时间未知';
const link=(url,label)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)} ↗</a>`;
const stat=(name,val,hint='')=>`<div class="stat"><span>${name}</span><strong>${val}</strong><small>${hint}</small></div>`;
const tags={main:'主号',life:'生活',entertainment:'娱乐',tech:'硬核 AI'};
const titles={topics:'选题中心',works:'作品与流量',trend:'每日趋势',plan:'采样记录'};
const options=(obj,value)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}" ${value===k?'selected':''}>${esc(v)}</option>`).join('');
const scope=()=>['works','trend'].includes(page)?'x':'all';
const sortBy=()=>page==='works'?'published':'heat';
let token='',data=null,page='topics',filter='all',order='heat',query='',pick='',offset=0;
let loading=false,epoch=0,lastActivity=Date.now(),preview=[];
function clear(){
  filter=scope();order=sortBy();query='';pick='';offset=0;$('query').value='';
}
function signOut(message=''){
  const old=token;
  token='';data=null;preview=[];page='topics';epoch++;loading=false;clear();
  $('desk').hidden=true;$('login').hidden=false;
  for(const id of ['title','status','time','notice','summary','filters','account','content'])$(id).replaceChildren();
  $('key').value='';$('warn').textContent=message;
  if(old)void fetch('/logout',{method:'POST',headers:{Authorization:'Bearer '+old},keepalive:true}).catch(()=>{});
}
async function sync(handle='',quiet=false){
  if(!token||loading)return;
  loading=true;
  const current=epoch;
  $('refresh').disabled=true;$('account').disabled=true;
  try{
    const r=await fetch('/view'+(handle?'?account='+encodeURIComponent(handle):''),{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(14000)});
    if(current!==epoch)return;
    if(r.status===401)return signOut('会话已结束，请重新登录。');
    if(!r.ok)throw Error();
    const next=await r.json();
    if(current!==epoch)return;
    if(handle&&next.account!==handle)throw Error();
    if(!data||data.account!==next.account)clear();
    const changed=!data||JSON.stringify({...next,at:null})!==JSON.stringify({...data,at:null});
    data=next;
    $('desk').hidden=false;$('login').hidden=true;$('notice').textContent='';
    $('account').innerHTML=options(Object.fromEntries(data.accounts.map(s=>[s,'@'+s])),data.account);
    $('time').textContent='同步于 '+date(data.at);
    if(!quiet||changed)render();
  }catch{
    if(current!==epoch)return;
    if(!data){signOut('暂时无法连接麦田工作台，请稍后重试。');return;}
    $('account').value=data.account;
    $('notice').textContent='暂时无法同步。下面保留 @'+data.account+' 在 '+date(data.at)+' 的数据。';
  }finally{
    if(current===epoch)loading=false;
    $('refresh').disabled=false;$('account').disabled=false;
  }
}
$('auth').onsubmit=async e=>{
  e.preventDefault();const submit=e.target.querySelector('button');
  if(submit.disabled)return;
  submit.disabled=true;$('warn').textContent='';
  try{
    const body=JSON.stringify({key:$('key').value.trim()});$('key').value='';
    const r=await fetch('/session',{method:'POST',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(12000)});
    if(!r.ok){$('warn').textContent=r.status===429?'尝试过多，请五分钟后重试。':r.status===401?'访问码不正确。':'无法登录，请检查连接。';return;}
    token=(await r.json()).token;lastActivity=Date.now();
    await sync();
  }catch{$('warn').textContent='无法连接只读服务，请稍后重试。';}
  finally{submit.disabled=false;}
};
$('exit').onclick=()=>signOut();
$('refresh').onclick=()=>sync(data.account);
$('account').onchange=e=>sync(e.target.value);
$('query').oninput=e=>{query=e.target.value.trim().toLowerCase();offset=0;pick='';body();};
$('sort').onchange=e=>{order=e.target.value;offset=0;pick='';body();};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||!data)return;
  const d=b.dataset;
  if(d.page){page=d.page;clear();render();}
  if(d.filter){filter=d.filter;pick='';offset=0;render();}
  if(d.pick!=null){
    pick=preview[Number(d.pick)].posts[0].url;
    body();$('detail')?.scrollTo(0,0);
    if(matchMedia('(max-width:860px)').matches)$('detail')?.scrollIntoView({block:'start'});
  }
  if(d.move){offset+=Number(d.move);pick='';body();$('toolbar').scrollIntoView({block:'start'});}
});
function render(){
  for(const b of document.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String(page===b.dataset.page));
  const {rows,schedule:s,works}=data;
  $('title').textContent=titles[page];
  $('toolbar').hidden=page==='plan';
  $('query').parentElement.hidden=page==='trend';
  const filters={},sorts={};
  if(page==='topics'){
    const current=rows.filter(t=>t.channel!=='tech');
    const many=current.filter(t=>t.authors>1).length;
    $('status').textContent='@'+data.account+' · '+(s.mixed?'生活与娱乐':'AI 与技术')+' · 最近采样 '+date(data.sampled);
    $('summary').innerHTML=stat('榜单选题',current.length,'合并同题后')+
      (s.mixed?stat('今日发布',current.filter(t=>t.today).length)+stat('生活',current.filter(t=>t.channel==='life').length)+stat('娱乐',current.filter(t=>t.channel==='entertainment').length):
        stat('近 12 小时',current.filter(t=>t.age!=null&&t.age<=12).length)+stat('48 小时内',current.filter(t=>t.age!=null&&t.age<=48).length)+stat('高收藏',current.filter(t=>t.posts[0].saved>=100).length,'至少 100 次'))+
      stat('多人在发',many,'至少 2 位作者')+stat('有增速',current.filter(t=>t.posts[0].rate!=null).length,'读数可比较');
    Object.assign(filters,{all:'全部'},s.mixed?{today:'今日',life:'生活',entertainment:'娱乐',news:'娱乐动态'}:{fresh:'近 12 小时',hot:'48 小时',saved:'高收藏',older:'常青库'},
      {multi:'多人在发',growth:'有增速'},data.tech.length?{candidates:'AI 备选 '+data.tech.length}:{},rows.some(t=>t.channel==='tech')?{tech:'已收技术帖'}:{});
    Object.assign(sorts,{heat:'综合推荐',rate:'每小时新增',views:'阅读量',saved:'收藏量',likes:'点赞量',time:'发布时间'});
    $('query').placeholder='搜索标题、作者或正文';
  }else if(page==='trend'){
    Object.assign(filters,{x:'X · @'+data.account,xhs:'小红书 · '+data.xhs});
    $('status').textContent='按观测日对比同一批已发布作品。只计算连续两天都有读数的作品。';
    $('summary').innerHTML='';
  }else if(page==='works'){
    Object.assign(filters,{x:'X · @'+data.account,xhs:'小红书 · '+data.xhs});
    Object.assign(sorts,{published:'最新发布',views:'阅读量',likes:'点赞量',saved:'收藏量',comments:'评论量',shares:'分享量'});
    const here=works.filter(w=>w.platform===filter);
    const sum=k=>{const known=here.filter(w=>w[k]!=null);return stat(({views:'累计阅读',likes:'累计点赞',comments:'累计评论',saved:'累计收藏',shares:'累计分享'})[k],
      known.length?fmt(known.reduce((n,w)=>n+w[k],0)):'—',known.length+' 篇有读数');};
    $('summary').innerHTML=stat('已发布作品',here.length,'可核对原帖')+['views','likes','comments','saved','shares'].map(sum).join('');
    $('status').textContent='每篇取最近一次累计读数，未采集显示横线。小红书数据由三个 X 视图共用。';
    $('query').placeholder='搜索已发布作品';
  }else{
    $('status').textContent='@'+data.account+' · '+(s.running?'采样进行中':s.enabled?'自动采集已开启':'自动采集未开启');
    $('summary').innerHTML='';
  }
  if(page!=='plan'&&!Object.hasOwn(filters,filter))filter=scope();
  $('filters').innerHTML=Object.entries(filters).map(([k,label])=>`<button data-filter="${k}" aria-pressed="${filter===k}">${esc(label)}</button>`).join('');
  $('sort').innerHTML=options(sorts,order);
  $('sort').disabled=filter==='candidates';
  body();
}
const empty=(s='没有符合条件的内容')=>`<div class="empty">${s}</div>`;
function pager(n,size){
  return n<=size?'':`<div class="pages">${offset?'<button data-move="-1">上一页</button>':''}${offset+1} / ${Math.ceil(n/size)}　共 ${n} 条${(offset+1)*size<n?'<button data-move="1">下一页</button>':''}</div>`;
}
function body(){
  const out=$('content');
  if(page==='plan'){
    const s=data.schedule;
    out.innerHTML=`<div class="grid"><section class="panel"><h2>接下来</h2>${s.next.map(t=>`<div class="log"><b>${esc(t.kind)}</b>${date(t.at)}</div>`).join('')||empty('暂时没有下一轮计划')}
      <div class="guide">遇到发布或浏览器占用时让出本轮。计划开关在家里的麦田工作台管理。</div><small>最近采样　${date(data.sampled)}</small></section>
      <section class="panel"><h2>最近八轮</h2>${s.recent.map(t=>`<div class="log"><span>${date(t.at)}　${esc(t.kind)}</span><b>${t.result==='ok'?'新增 '+fmt(t.added)+' · 更新 '+fmt(t.updated)+(t.missed?' · 缺失 '+fmt(t.missed):''):t.result==='skip'?'已跳过':'需在 Mac 核对'}</b></div>`).join('')||empty('暂无自动采样记录')}</section></div>`;
    return;
  }
  if(page==='trend'){
    const days=data.historyByDay.filter(row=>row.platform===filter);
    out.innerHTML=`<section class="panel"><div class="pair"><h2>阅读快照</h2><small>最近 ${days.length} 个观测日</small></div>
    <div class="guide">每一行汇总当日读到的作品累计阅读。跨日差值只比较同一作品，缺少相邻两天读数时显示横线。</div>
    <div class="daily"><b>日期</b><b>有读数</b><b>累计阅读</b><b>可比作品</b><b>跨日差值</b></div>
    ${days.map(row=>`<div class="daily"><span>${esc(row.day.slice(5))}</span><span>${row.observed} 篇</span><span>${fmt(row.total)}</span><span>${row.matched} 篇</span><span>${row.delta>0?'+':''}${fmt(row.delta)}</span></div>`).join('')||empty('还没有可用的按日快照')}</section>`;
    return;
  }
  if(page==='works'){
    const metric=w=>order==='published'?(Date.parse(w.published)||0):(w[order]??-1);
    const rows=data.works.filter(w=>w.platform===filter&&w.title.toLowerCase().includes(query)).sort((a,b)=>metric(b)-metric(a));
    offset=Math.max(0,Math.min(offset,Math.ceil(rows.length/20)-1));
    out.innerHTML=`<div class="list"><div class="workrow tablehead"><span>作品</span><span>发布</span><span>阅读</span><span>点赞</span><span>评论</span><span>收藏</span><span>分享</span></div>${rows.slice(offset*20,offset*20+20).map(w=>`<div class="workrow"><div><span class="ellipsis">${link(w.url,w.title||'打开作品')}</span><small>采样 ${date(w.read)}</small></div><span>${date(w.published)}</span>${['views','likes','comments','saved','shares'].map(k=>'<span>'+fmt(w[k])+'</span>').join('')}</div>`).join('')||empty()}${pager(rows.length,20)}</div>`;
    return;
  }
  if(filter==='candidates'){
    out.innerHTML='<div class="grid">'+(data.tech.filter(t=>(t.author+t.text).toLowerCase().includes(query)).map(p=>`<section class="panel"><div class="pair">${link(p.url,'@'+p.author)}<small>${date(p.created)}</small></div><h3>${esc(p.text)}</h3><p>${fmt(p.views)} 阅读 · ${fmt(p.saved)} 收藏</p></section>`).join('')||empty())+'</div>';
    return;
  }
  const match=t=>{
    const p=t.posts[0];
    if(t.channel==='tech'&&filter!=='tech')return false;
    return ({all:true,today:t.today,news:t.news,multi:t.authors>1,growth:p.rate!=null,saved:p.saved>=100,
      fresh:t.age!=null&&t.age<=12,hot:t.age!=null&&t.age<=48,older:t.age>48})[filter]??t.channel===filter;
  };
  const metric=t=>order==='time'?-(t.age??Infinity):(t.posts[0][order]??-1);
  const rows=data.rows.filter(t=>match(t)&&[t.title,...t.posts.map(p=>p.author+' '+p.text)].join(' ').toLowerCase().includes(query));
  if(order!=='heat')rows.sort((a,b)=>metric(b)-metric(a));
  offset=Math.max(0,Math.min(offset,Math.ceil(rows.length/15)-1));preview=rows.slice(offset*15,offset*15+15);
  const item=preview.find(t=>t.posts[0].url===pick)||preview[0];
  if(!item){out.innerHTML=empty();return;}
  pick=item.posts[0].url;
  const list=preview.map((t,i)=>{
    const p=t.posts[0];
    return `<button class="row" data-pick="${i}" aria-current="${t===item}"><span class="dim">${offset*15+i+1}</span><span><strong>${esc(t.title)}</strong><small>${t.channel==='main'?'':tags[t.channel]+' · '}${esc(t.angle[0])}　${t.posts.length} 帖 / ${t.authors} 人</small></span><span>${fmt(p.views)}</span><span>${fmt(p.saved)}</span><span class="${p.rate>0?'up':''}">${p.rate==null?'待复扫':fmt(p.rate)}</span><b>${Math.round(t.heat)}</b></button>`;
  }).join('');
  const benchmark=data.benchmark;
  out.innerHTML=`<div class="split"><section class="list"><div class="row top"><span>#</span><span>话题 / 来源</span><span>阅读</span><span>收藏</span><span>新增 / 时</span><span>热度</span></div>${list}${pager(rows.length,15)}</section>
    <article id="detail"><div class="pair"><span class="tag">${esc(item.angle[0])}</span><small>热度 ${item.heat} · ${item.authors} 位作者</small></div>
    <h2>${esc(item.title)}</h2><p>${item.posts.length} 条原帖 · 按代表帖计分${item.news?' · 事件线索待核实':''}</p>
    ${item.posts.map(p=>`<section class="post"><div class="pair">${link(p.url,'@'+p.author)}<small>${date(p.created)}</small></div><p class="body">${esc(p.text||'请打开原帖查看媒体')}${p.truncated?' …':''}</p><p>${fmt(p.views)} 阅读 · ${fmt(p.saved)} 收藏 · ${fmt(p.likes)} 赞 · ${fmt(p.comments)} 评</p><small>${date(p.read)} 采样 · 共 ${fmt(p.samples)} 次${p.rate!=null?' · '+fmt(p.rate)+' 阅读/时':''}</small></section>`).join('')}
    <h3>写作角度 <small>规则建议</small></h3><div class="guide">${esc(item.angle[1])}</div><ol class="angles">${item.angle.slice(2).map(t=>'<li>'+esc(t)+'</li>').join('')}</ol>
    ${benchmark?'<div class="post">'+link(benchmark.url,'历史奖项样本 · '+fmt(benchmark.views)+' 阅读')+'</div>':''}</article></div>`;
}
for(const event of ['pointerdown','keydown','scroll'])document.addEventListener(event,()=>{lastActivity=Date.now();},{passive:true,capture:true});
function check(){
  if(!token)return;
  if(Date.now()-lastActivity>=30*60000)return signOut('长时间未操作，已退出。');
  if(data&&!document.hidden&&!loading&&Date.now()-Date.parse(data.at)>58000&&
    !document.querySelector('#detail')?.scrollTop&&!document.activeElement?.matches('input,select'))void sync(data.account,true);
}
setInterval(check,15000);
document.addEventListener('visibilitychange',check);
window.addEventListener('pagehide',()=>{if(token)signOut();});
