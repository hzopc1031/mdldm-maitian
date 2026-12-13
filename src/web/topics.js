import {channelNames,channelAngles,channelQuery,lanes,mixedRank} from './topic-channels.js';
import {rankTopic,trim} from './topic-rank.js';
const hour=3600000;
const sourceNames={list:'X 列表',search_top:'热门搜索',search_latest:'最新搜索',home_following:'正在关注',
  home_for_you:'为你推荐',links:'原帖链接',review:'复扫'};
const owners={open:'待选',mine:'我来写',gemini:'Gemini 参考',skip:'搁置'};
const fmt=v=>v==null?'—':v>=10000?Number((v/10000).toFixed(2))+'万':v.toLocaleString('zh-CN');
const stamp=s=>s?new Date(s).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}).slice(5,16):'时间待核';
const elapsed=ms=>ms<hour?Math.max(1,Math.round(ms/60000))+' 分钟':(ms/hour).toFixed(1)+' 小时';
const tokens=s=>new Set(s.toLowerCase().match(/[a-z][a-z0-9.+-]{2,}|\p{Script=Han}{2,4}/gu)||[]);
const speedLabel=p=>p.speed?('+'+fmt(p.speed.rate)+'/时'):p.short?('+'+fmt(p.short.delta)+' / '+p.short.minutes+'分'):p.samples<2?'待复扫':'待核增量';
const labelSource=s=>s.source==='list'?s.listUrl:s.query||'';
const postedWords=s=>s.match(/\b(?:[a-z][a-z\d_.+-]{2,})(?:[ -]?\d+\.\d+)?\b/gi)?.filter(w=>!/^(the|and|for|with|you|your|this|are|that|all|from|how|https?|com)$/i.test(w))||[];

function writing(p) {
  const s=trim(p.content);
  if (/AI.{0,4}赚钱|失业|转行|求职|职业/.test(s)) return ['职业观察','从 AI 建议到一份真正能交付的作品，中间差哪几步？',
    '选一个真实岗位，拿招聘要求逐条检验原帖的建议。','把个例和可重复的做法分开，核对投入、周期和结果。','列出新手第一周能交付的成果，以及如何验证它。'];
  if (/选题|热点榜/.test(s)) return ['选题方法','只看阅读量，今天会错过什么题？',
    '对同一批帖子间隔两小时复扫，记录名次变化。','比较阅读量与增速前十，找出两份名单的分歧。','附一张从证据、读者需求到写作角度的记录表。'];
  const subject=[...new Set(postedWords(s))].slice(0,2).join(' + ')||s.split(/[，。！？]/)[0].slice(0,14)||'这条素材';
  if (/agents\.md|全局规则|系统提示词/i.test(s)) return ['工作流','更新模型后，哪些旧规则还该留在项目里？',
    '同一任务分别保留、精简和移除旧规则，比较出错步骤。','把官方迁移说明和博主的个人经验分开。','列出需要保留的项目约束和可撤回的改动。'];
  if (/数字人|视频|剪辑|配音|生图|绘图|出图|修图|图像/.test(s)) return ['影像实战',subject+'，普通人能复现到哪一步？',
    '用同一份原始素材做一次，保留输入、输出和失败样本。','对照画面细节、制作时间与实际消耗的额度。','把素材准备、关键参数和导出设置整理成可复用步骤。'];
  if (/开源|仓库|github|插件|skill/i.test(s)) return ['开源工具',subject+' 能省下哪个具体步骤？',
    '用一个现有任务跑通最短路径，记下第一次卡住的位置。','对照原有工具，记录安装成本、资源消耗和结果差异。','附项目原址、环境要求和完整卸载办法。'];
  if (/额度|订阅|价格|免费|付费/.test(s)) return ['用量成本',subject+'，按一天的用量到底够不够？',
    '保留一次完整任务的用量回执，拆开平台与模型成本。','按偶尔使用和每天使用两档估算消耗。','列出免费范围、重置时刻和超额处理方式。'];
  if (/发布|上线|更新|模型|版本|GPT|Claude|Gemini|Grok/i.test(s)) return ['模型动态',subject+'，哪些变化在日常任务里能感受到？',
    '挑一个此前会失败的任务，用相同输入重跑。','核对官方说明，用时间、结果和错误次数比较前后表现。','标明开放范围、入口和版本，单列尚未验证的说法。'];
  return ['观点观察','关于'+subject+'，还有哪条证据没被讨论？','从自己的经历中找一个能验证原帖说法的例子。',
    '找一条不同结论的材料，比较各自的适用条件。','把值得尝试的做法和需要补证的判断分开列出。'];
}

function headline(p) {
  if (p.articleTitle) return p.articleTitle;
  const s=trim(p.content).replace(/^[^\p{L}\d@#]+/u,'').replace(/[!！]{2,}/g,'！');
  const version=s.match(/\b[a-z]{2,}[ -]?\d+\.\d+\b/i)?.[0];
  const file=s.match(/\b[\w-]+\.(?:md|json|toml|yaml)\b/i)?.[0];
  if (version&&file&&/更新|迁移|适配|升级|切到/.test(s)) return version+' 升级后，'+file+' 需要改什么？';
  const first=s.replace(/^(?:注意|卧槽|兄弟姐妹们|调试了半天，终于搞定了)[！!，⚠️ ]+/u,'').split(/[。！？!?\n]/).find(line=>line.length>=12)||s;
  return (first.length>=13?first:s).slice(0,58)||'媒体帖 · @'+p.author;
}

export function summarize(t,works=[],plan) {
  const ranked=plan?.mixed?mixedRank(t,plan):rankTopic(t);
  const {posts,p}=ranked;
  const angle=plan?.mixed&&['life','entertainment','tech'].includes(ranked.channel)?channelAngles(ranked):writing(p);
  const title=t.title||headline(p);
  const terms=tokens(title);
  const related=works.filter(w=>w.url===p.url || [...terms].filter(word=>w.words.has(word)).length>=3).slice(0,2);
  return {...t,...ranked,angle,title,related,
    hay:[title,t.note,...posts.map(x=>x.author+' '+x.content)].join(' ').toLowerCase()};
}

export function mountTopics(root,initial,episodes,{esc,toast}) {
  let data=initial,active='',pool='all',facet='all',order='heat',filter='',page=0,working=false;
  let rows=[],current,expanded=false;
  const size=15;
  const id=initial.accountId;
  root.dataset.account=id;
  const find=q=>root.querySelector(q);
  const works=episodes.flatMap(e=>e.tasks.filter(t=>t.platform==='x' && t.state==='published' &&
    /^https:\/\/x\.com\/[\w]+\/status\/\d+$/i.test(t.url)).map(t=>({url:t.url,name:e.name,words:tokens(e.name||'')})));
  const opts=(o,x)=>Object.entries(o).map(([k,v])=>`<option value="${esc(k)}" ${k===x?'selected':''}>${esc(v)}</option>`).join('');
  const tabs={all:'话题榜',mine:'我来写',gemini:'Gemini 参考',skip:'已搁置',weak:'低信息'};
  if(data.plan?.tech)tabs.tech='已收技术帖';
  const eligible=t=>!t.weak && t.owner!=='skip' && t.channel!=='tech';
  const baseFacets=[
    ['all','全部话题','当前分组的话题',()=>true],
    ['fresh','近 12 小时','近期新帖',t=>t.age<=12],
    ['hot','48 小时','热点候选',t=>t.age<=48],
    ['multi','多人在发','至少两位作者',t=>t.authors>1],
    ['saved','高收藏','代表帖收藏 ≥ 100',t=>t.p.bookmarks>=100],
    ['growth','有增速','已有可比较快照',t=>!!t.p.speed],
    ['old','常青库','超过 48 小时',t=>t.age>48&&isFinite(t.age)]
  ];
  const mixed=!!data.plan?.mixed;
  const facets=mixed?[
    baseFacets[0],['today','今日发布','北京时间当天',t=>t.isToday],
    ['life','生活','日常、宠物与职场',t=>t.channel==='life'],
    ['entertainment','娱乐','影视、音乐与演出',t=>t.channel==='entertainment'],
    ['news','娱乐动态','有明确事件关键词，需核实',t=>t.news],baseFacets[3],baseFacets[5]
  ]:baseFacets;
  const latest=mixed?{source:'search_top',query:channelQuery(data.plan.slots[0][1]),lang:'zh',limit:20}:initial.sources[0]||{source:'search_top',query:'Codex OR Gemini OR Claude',lang:'zh',limit:30};
  root.innerHTML=`
  <div class="xt-heading">
    <h1>今日爆款选题</h1><span class="xt-version"></span>
    <span class="xt-status"><i></i> X · @${esc(data.handle)}</span><button data-do="plan" class="xt-plan-toggle" aria-expanded="false" aria-controls="xt-plan">自动采集</button>
    <small id="xt-next"></small>
    <button data-do="reload" class="xt-right">读取本地记录</button>
  </div>
  <section class="xt-panel" id="xt-plan" hidden aria-label="自动采集与复扫"></section>
  <div class="xt-panel xt-form">
    <label>数据来源<select id="xt-source">${opts(Object.fromEntries(Object.entries(sourceNames).slice(0,-1)),latest.source)}</select></label>
    <label class="xt-flex"><span id="xt-label">关键词</span><input id="xt-input" maxlength="200" autocomplete="off"></label>
    <label class="xt-limit">语言<select id="xt-lang">${opts({zh:'中文',all:'全部语言'},latest.lang)}</select></label>
    <label class="xt-limit">采样上限<select id="xt-limit">${[10,20,30,35,50].map(n=>`<option ${n===latest.limit?'selected':''}>${n}</option>`).join('')}</select></label>
    <button data-do="scan" class="xt-fire">采集 X</button><button data-do="review">复扫前 10 帖</button>
  </div>
  <div class="xt-recent"></div>
  <div class="xt-extra"></div>
  <div id="xt-message" role="status"></div>
  <div class="xt-stats"></div>
  <div class="xt-bar"><div class="xt-tabs"></div>
    <input type="search" aria-label="筛选本地帖子" placeholder="搜标题、正文或作者" id="xt-query">
    <select aria-label="排序" id="xt-order">${opts({heat:'综合推荐',rate:'新增阅读 / 时',views:'阅读量',bookmarks:'收藏量',likes:'点赞量',time:'发布时间'})}</select>
  </div>
  <div class="xt-grid"><section class="xt-index"><div class="xt-list"></div><div class="xt-pager"></div></section>
    <aside aria-label="话题详情" class="xt-panel xt-detail"></aside></div>
  <details class="xt-more"><summary>榜单口径与采样记录</summary><div></div></details>`;
  const field=find('#xt-input'),source=find('#xt-source');
  function preset(s) {
    source.value=s.source;
    const links=s.source==='links',list=s.source==='list',home=s.source.startsWith('home_');
    field.value=labelSource(s);
    field.maxLength=links?4000:200;
    field.disabled=home;
    field.placeholder=home?'读取当前账号可见的 X 时间线':links?'粘贴 1–10 条 X 帖子链接，用空格分隔':list?'https://x.com/i/lists/…':'搜索关键词，可使用 from:账号';
    find('#xt-label').textContent=links?'原帖链接':list?'名单地址':home?'时间线':'赛道关键词 / 对标账号';
    find('#xt-lang').value=s.lang||'zh';
    find('#xt-limit').value=String(s.limit||30);
    root.querySelectorAll('.xt-limit').forEach(el=>el.hidden=links);
  }
  function message(s,error=false){
    const el=find('#xt-message');el.textContent=s;el.classList.toggle('xt-error',error);
  }
  function clearFilters(){
    pool='all';facet='all';filter='';page=0;active='';find('#xt-query').value='';
  }
  function scheduleSources(){
    return {
      listUrl:data.plan?.listUrl || data.sources.find(s=>s.source==='list')?.listUrl,
      query:data.plan?.query || data.sources.find(s=>s.source.startsWith('search_'))?.query
    };
  }
  function scheduleInfo() {
    const s=data.plan,box=find('#xt-plan'),toggle=find('[data-do="plan"]');
    toggle.hidden=!s;
    if(!s)return;
    const {listUrl,query}=scheduleSources();
    const next=s.next?.[0],last=s.events?.[0];
    const job=n=>n.lane?lanes[n.lane].name+(n.source==='review'?'复扫':''):sourceNames[n.source];
    toggle.classList.toggle('on',!!s.enabled);
    toggle.textContent=s.enabled?'自动采集 · 已开启':s.blocked?'自动采集 · 不可用':s.reason?'自动采集 · 已暂停':'自动采集 · 未开启';
    find('#xt-next').textContent=s.running?'正在采样…':s.blocked||s.reason||
      (next?'下次 '+stamp(next.at)+' '+job(next)+(last&&last.result!=='ok'?' · 上次'+(last.result==='skip'?'跳过':'失败'):''):'');
    if(s.blocked){box.textContent=s.blocked;return;}
    if(s.mixed){
      const hm=(h,m)=>String(h).padStart(2,'0')+':'+m;
      box.innerHTML=`<div class="xt-plan-head"><strong>生活与娱乐 · 各两轮</strong><small>北京时间 · 仅 @${esc(data.handle)}</small>
        <button style="margin-left:auto" data-do="schedule">${s.enabled?'暂停自动采集':'恢复自动采集'}</button></div>
        <div class="xt-rotations">${s.slots.map(([h,key])=>`<div><b>${lanes[key].name}</b><p>${hm(h,19)} 采集　${hm(h+1,45)} 复扫</p></div>`).join('')}</div>
        <small>每轮最多采集 20 帖，86 分钟后优先复扫同类代表帖，最多 6 帖。浏览器占用或发布待核验时跳过。${s.tech?'硬核 AI 仅供手选，不增加定时任务。':''}</small>
        <div class="xt-plan-next">${s.enabled?'接下来　'+s.next.map(n=>stamp(n.at)+' '+job(n)).join('　'):esc(s.reason)}${s.running?'　进行中的一轮会正常结束。':''}</div>
        ${s.events.map(r=>`<div class="xt-plan-event"><span>${stamp(r.at)}</span><b>${job(r)}</b><span>${r.result==='ok'?'新增 '+r.added+' · 更新 '+r.updated+(r.missed?' · 未读到 '+r.missed:''):(r.result==='skip'?'跳过':'失败')+' · '+esc(r.message)}</span></div>`).join('')}`;
      return;
    }
    const action=s.enabled?'暂停自动采集':s.listUrl?'恢复自动采集':'开启自动采集';
    const allowed=s.enabled||(!s.running&&listUrl&&query);
    box.innerHTML=`<div class="xt-plan-head"><strong>自动采集与复扫</strong><small>北京时间 · 每天 07:17–23:43 · 仅 @${esc(data.handle)}</small>
      <label>频率 <select id="xt-interval" ${s.enabled?'disabled':''}><option value="1">每小时</option><option value="2" ${s.interval===2?'selected':''}>每两小时</option></select></label>
      <button data-do="schedule" ${allowed?'':'disabled'}>${action}</button></div>
      <div class="xt-plan-cols"><div><b>采集 · <span data-cadence></span> 17 分 · 最多 20 帖</b><p>07 时起轮换列表、热门搜索、列表、最新搜索。</p>
      <small>${listUrl?'列表 '+esc(listUrl.split('/').at(-1)):'请先手动采集一个列表'} · ${query?esc(query):'请先手动采集关键词'}</small></div>
      <div><b>复扫 · <span data-cadence></span> 43 分 · 最多 6 帖</b><p>近 48 小时的代表帖，距上次读取至少 75 分钟。优先已选和待测增速的话题。</p>
      <small>遇到发布、评论或浏览器占用跳过本轮。不会写入发布队列。</small></div></div>
      <div class="xt-plan-next">${s.reason?esc(s.reason)+' · ':''}${s.enabled?'接下来　'+s.next.map(n=>stamp(n.at)+' '+sourceNames[n.source]).join('　'):'启动后由 18787 执行，关闭网页不影响运行。'}${s.running?'　进行中的一轮会正常结束。':s.enabled?'　暂停后可调整频率。':''}</div>
      ${s.events.map(r=>`<div class="xt-plan-event"><span>${stamp(r.at)}</span><b>${sourceNames[r.source]}</b><span>${r.result==='ok'?'新增 '+r.added+' · 更新 '+r.updated+(r.missed?' · 未读到 '+r.missed:''):(r.result==='skip'?'跳过':'失败')+' · '+esc(r.message)}</span></div>`).join('')}`;
    const frequency=find('#xt-interval');
    const preview=()=>{
      for(const span of box.querySelectorAll('[data-cadence]'))
        span.textContent=frequency.value==='2'?'每两小时（单数小时）':'每小时';
    };
    frequency.onchange=preview;
    preview();
  }
  function info(){
    scheduleInfo();
    const last=data.runs[0];
    find('h1').textContent=last&&stamp(last.at).slice(0,5)!==stamp(Date.now()).slice(0,5)?'选题雷达 · 历史快照':'今日爆款选题';
    find('.xt-version').textContent=last?stamp(last.at)+' 版':'尚未采样';
    if(mixed)find('h1').textContent='今日选题 · 生活与娱乐';
    const count=data.topics.reduce((n,t)=>n+t.posts.length,0);
    find('.xt-recent').innerHTML=`<b>${count} 帖 · ${data.topics.length} 题</b>${data.sources.map((s,i)=>
      `<button data-preset="${i}">${sourceNames[s.source]} ${esc(s.query||s.listUrl?.split('/').at(-1)||'')}</button>`).join('')}`;
    if(mixed){
      const benchmark=data.plan.example,technical=data.technical||[];
      find('.xt-recent').innerHTML=`<b>${count} 帖 · ${data.topics.length} 题</b>`+
        Object.entries(lanes).map(([key,l])=>`<button data-lane="${key}" title="填入搜索条件">${l.name}</button>`).join('')+
        (data.plan.tech?`<button class="xt-tech" data-do="tech" aria-expanded="false">硬核 AI 备选 · ${technical.length} ▾</button>`:'')+
        (benchmark?`<a class="xt-history" href="${esc(benchmark.url)}" target="_blank" rel="noreferrer" title="${esc(benchmark.excerpt)}">历史样本 · 影视奖项 ${fmt(benchmark.views)} 阅读 ↗</a>`:'');
      find('.xt-extra').innerHTML=data.plan.tech?`<section class="xt-panel xt-techlist" hidden><b>实习生视角 · 技术备选</b>
        <p>近 72 小时主号搜索样本，按收藏、阅读排序。仅供参考，不进入生活娱乐排名。点「用本号读取」将用当前账号核对，符合条件的内容进入「已收技术帖」。</p>
        ${technical.map((p,i)=>`<div><a href="${esc(p.url)}" target="_blank" rel="noreferrer">@${esc(p.author)} · ${esc(p.excerpt)} ↗</a><small>${fmt(p.bookmarks)} 藏 · ${fmt(p.views)} 阅</small><button data-tech="${i}">用本号读取</button></div>`).join('')||'暂无符合条件的技术样本。'}</section>`:'';
    }
    find('.xt-more div').innerHTML=`<p>只统计可见样本。列表显示每题最具代表性的一帖，不累加阅读。综合推荐按阅读、收藏、点赞与增速的对数加权，结合作者数，按 ${mixed?16:48} 小时半衰期衰减。${mixed?'副号优先今天，另看回复、转发及娱乐事件信号。生活娱乐各两次采集，不限制上榜比例。娱乐动态只代表采集范围内的线索，需看官方来源。无关素材与低信息项单列。':'短句、回复、转帖和部分推广单列。'}</p>
      <p>两次快照至少间隔 15 分钟，优先取最接近两小时的一次，最长间隔 24 小时。缩写值为估算，缺失及计数回退不算增速。原帖可能已编辑。未分配且没有笔记或人工整理的素材在 30 天未采样后清理。</p>
      ${data.runs.map(r=>`<div>${stamp(r.at)}　${r.automatic?"自动":"手动"} · ${sourceNames[r.source]}　浏览 ${r.scanned} 条　新收 ${r.added} 条　更新 ${r.updated} 条　自动合并 ${r.merged} 条</div>`).join('')}`;
  }
  function selectRows(){
    const all=data.topics.map(t=>summarize(t,works,data.plan));
    const inPool=(t,v)=>v==='all'?eligible(t):v==='tech'?t.channel==='tech'&&!t.weak&&t.owner!=='skip':v==='weak'?t.weak&&t.owner==='open':t.owner===v;
    find('.xt-tabs').innerHTML=Object.entries(tabs).map(([k,v])=>`<button data-pool="${k}" aria-pressed="${pool===k}">${v} <small>${all.filter(t=>inPool(t,k)).length}</small></button>`).join('');
    const here=all.filter(t=>inPool(t,pool));
    find('.xt-stats').innerHTML=facets.map(([key,label,hint,match])=>`<button data-facet="${key}" aria-pressed="${facet===key}">
      <span>${label}</span><b>${here.filter(match).length}<small> 题</small></b><small>${hint}</small></button>`).join('');
    const metric=t=>({heat:t.heat,rate:t.p.speed?.rate,time:-t.age,views:t.p.views,likes:t.p.likes,bookmarks:t.p.bookmarks})[order]??-Infinity;
    rows=here.filter(facets.find(f=>f[0]===facet)[3]).filter(t=>t.hay.includes(filter))
      .sort((a,b)=>(mixed&&order==='heat'?Number(b.isToday)-Number(a.isToday):0)||metric(b)-metric(a)||b.heat-a.heat);
    page=Math.max(0,Math.min(page,Math.ceil(rows.length/size)-1));
    find('[data-do="review"]').disabled=working||!rows.length;
  }
  function render(){
    selectRows();
    const visible=rows.slice(page*size,(page+1)*size);
    const previousId=current?.id;
    current=visible.find(t=>t.id===active)||visible[0];
    active=current?.id;
    if (active!==previousId) {
      expanded=false;
      find('.xt-detail').scrollTop=0;
    }
    const peak=Math.max(1,...rows.map(t=>t.heat));
    const item=(t,k)=>{
      const p=t.p;
      const flag=t.owner!=='open'?owners[t.owner]:mixed?channelNames[t.channel]:t.related.length?'有相似稿':t.authors>1?'多人在发':t.age<=12?'12h 内':t.age>48?'历史帖':'48h 内';
      return `<button data-id="${t.id}" class="xt-line xt-item" aria-current="${t===current}">
        <b class="xt-no">${page*size+k+1}</b><span class="xt-title"><strong>${esc(t.title)}</strong>
        <span class="xt-tags"><em class="xt-tag ${t.owner}">${flag}</em>${esc(t.angle[0])} <span>· ${t.posts.length} 帖 / ${t.authors} 人</span></span>
        <span class="xt-track"><i style="width:${100*t.heat/peak}%"></i></span></span>
        <b>${fmt(p.views)}</b><span>${fmt(p.bookmarks)}</span><span class="xt-rate ${p.speed?.rate>0?'up':''}">${speedLabel(p)}</span>
        <strong class="xt-heat">${Math.round(t.heat)}</strong></button>`;
    };
    find('.xt-list').innerHTML=visible.length?
      `<div class="xt-line xt-head"><span>#</span><span>话题 / 来源</span><span>阅读</span><span>收藏</span><span>新增阅读</span><span>热度</span></div>${visible.map(item).join('')}`:
      `<div class="xt-blank">${data.topics.length?'当前筛选下没有话题。':'还没有样本。选择列表、搜索或粘贴 X 原帖开始采集。'}<br><button data-do="clear">重置筛选</button></div>`;
    find('.xt-pager').innerHTML=rows.length>size?`<button data-page="-1" ${page===0?'disabled':''}>上一页</button>${page+1} / ${Math.ceil(rows.length/size)}<button data-page="1" ${(page+1)*size>=rows.length?'disabled':''}>下一页</button>`:'';
    find('.xt-detail').innerHTML=current?detail(current):'<div class="xt-blank">选中话题后，在这里查看原帖和写作角度。</div>';
  }

  function detail(t) {
    const p=t.p, [kind,lead,...angles]=t.angle;
    const rate=p.views&&p.bookmarks!=null?(100*p.bookmarks/p.views).toFixed(2)+'%':'未知';
    const reason=[t.authors>1?`${t.authors} 位作者讨论，${t.posts.length} 条相关原帖`:`@${p.author} 的${kind}素材`,
      p.views==null?'阅读量未知':`代表帖 ${fmt(p.views)} 阅读`,
      p.bookmarks==null?'收藏数不可见':`${fmt(p.bookmarks)} 收藏，收藏率 ${rate}`].join('，')+'。';
    const guide=mixed?`<div class="xt-guide">${t.isToday?'今日发布':'往日素材'} · ${channelNames[t.channel]}${t.news?' · 事件线索，请核对一手公告':''}${t.historyMatch?' · 参考本号影视奖项样本（+3）':''}</div>`:'';
    const refs=t.posts.slice(0,expanded?undefined:3).map(q=>`<article>
      <div class="xt-meta"><a href="${esc(q.url)}" target="_blank" rel="noreferrer">@${esc(q.author)} ↗</a>
      <span>${stamp(q.createdAt)}</span><span>${fmt(q.views)} 阅 · ${fmt(q.likes)} 赞 · ${fmt(q.bookmarks)} 藏 · ${fmt(q.replies)} 评</span></div>
      <p class="xt-copy">${esc(q.content||'仅媒体或长文，请打开原帖核对')}${q.truncated?' …（节选）':''}</p>
      <div class="xt-meta">${q.articleTitle?'X 长文 · ':''}${q.via.map(k=>sourceNames[k]).join(' / ')} · ${q.samples} 次采样 · ${stamp(q.at)}
      <button data-do="excerpt">展开</button><button data-rescan="${q.id}">复扫</button>${q.id!==t.id?`<button data-split="${q.id}">拆出</button>`:''}</div>
      ${q.speed?`<small>${stamp(q.speed.from)} 至 ${stamp(q.speed.to)}，新增 ${fmt(q.speed.delta)} 阅读，约 ${fmt(q.speed.rate)} / 时</small>`:''}
      </article>`).join('');
    const merge=data.topics.filter(a=>a.id!==t.id&&a.owner==='open'&&!a.note&&!a.title);
    return `<div class="xt-kicker">#${rows.indexOf(t)+1} 详情　·　${kind}<span>${owners[t.owner]}</span></div>
      <h2>${esc(t.title)}</h2>${guide}<div class="xt-reason"><b>为什么值得看</b> ${esc(reason)}
      ${p.speed?`近 ${elapsed(Date.parse(p.at)-Date.parse(p.speed.from))} 平均新增 ${fmt(p.speed.rate)} 阅读 / 时。`:
        p.short?'两次相隔 '+p.short.minutes+' 分钟，新增 '+fmt(p.short.delta)+' 阅读。暂不换算时速。':p.samples===1?'仅有一次采样，建议两小时后复扫。':'有效读数间隔不足或数据缺失，暂不判断趋势。'}</div>
      <h3>代表帖 <small>点击作者查看原帖</small></h3>${refs}
      ${t.posts.length>3?`<button data-do="expand">${expanded?'收起':'全部 '+t.posts.length+' 帖'}</button>`:''}
      <div class="xt-actions">${Object.entries(owners).filter(([k])=>k!==t.owner).map(([k,v])=>`<button data-own="${k}" class="${k==='mine'?'xt-black':''}">${k==='open'?'取消分配':v}</button>`).join('')}
        <button data-do="copy">复制${t.owner==='gemini'?'参考简报':'写作卡'}</button></div>
      <small>仅标记在麦田本机，不发送给 Gemini，不进入待发队列。</small>
      <h3>可以从这几个角度写 <small>规则建议 · 需核实</small></h3>
      ${angles.map((a,i)=>`<div class="xt-angle"><b>${(mixed?['核实','对照','切入']:['实测','对比','教程'])[i]}</b>${esc(a)}</div>`).join('')}
      <div class="xt-angle xt-opening"><b>开头</b>${esc(lead)}</div>
      <h3>账号历史 <small>按已收录作品的标题比对</small></h3>
      ${t.historyMatch?`<a class="xt-work" target="_blank" rel="noreferrer" href="${esc(data.plan.example.url)}">影视奖项参考 · ${fmt(data.plan.example.views)} 阅 · ${fmt(data.plan.example.likes)} 赞 · ${fmt(data.plan.example.replies)} 评 · ${esc(data.plan.example.excerpt.slice(0,36))} ↗</a>`:''}
      ${t.related.map(w=>`<a class="xt-work" href="${esc(w.url)}" target="_blank" rel="noreferrer">可能写过 · ${esc(w.name)} ↗</a>`).join('')||'<small>本地作品中未匹配到相似标题，手动发布的内容可能缺失。</small>'}
      <h3>选题笔记</h3>
      <input id="xt-title" aria-label="自定义标题" maxlength="120" placeholder="自定义选题标题" value="${esc(t.title===headline(p)?'':t.title)}">
      <textarea id="xt-note" rows="2" maxlength="1500" placeholder="自己的观点、待核实的事实或素材…" aria-label="选题笔记">${esc(t.note)}</textarea>
      <button data-do="note">保存笔记</button>
      <details><summary>合并相同事件的候选帖</summary>
      <select id="xt-merge" aria-label="另一个候选话题"><option value="">选择要并入的未分配话题</option>${merge.map(a=>`<option value="${a.id}">${esc(headline(a.posts[0]))}</option>`).join('')}</select>
      <button data-do="merge">并入本题</button></details>`;
  }
  function edits() {
    return {title:find('#xt-title')?.value||'',note:find('#xt-note')?.value||''};
  }
  function dirty() {
    if (!current) return false;
    const input=edits();
    return input.note!==current.note || input.title!==(current.title===headline(current.p)?'':current.title);
  }
  function canLeave() {return !dirty()||confirm('笔记尚未保存，放弃这次编辑吗？');}
  function brief(t) {
    const input=edits();
    return [t.owner==='gemini'?'Gemini 参考简报 · 仅供选题，禁止直接发布':'个人写作卡',
      input.title||headline(t.p),'目标账号　@'+data.handle,'事件　'+t.id,
      '角度建议　'+t.angle[1],...t.angle.slice(2),input.note?'笔记　'+input.note:'',
      '待核　请回读完整原文与一手来源。未验证的实验不能写成亲测。',
      ...t.posts.map(p=>[p.url,'发布于 '+(p.createdAt||'未知')+' · 采样于 '+p.at,
        `阅读 ${fmt(p.views)} · 收藏 ${fmt(p.bookmarks)} · ${speedLabel(p)}`].join('\n'))].filter(Boolean).join('\n');
  }
  async function update(body) {
    if (working) return;
    working=true;
    const scanning=body&&['scan','review'].includes(body.op);
    const controls=[...root.querySelectorAll('button,input,select,textarea')].filter(el=>!el.disabled);
    controls.forEach(el=>el.disabled=true);
    message(scanning?'正在使用所选账号的专用浏览器只读采样，请勿重复点击…':'正在读取本地选题…');
    try {
      const res=await fetch('/api/x-topics'+(body?'':'?accountId='+encodeURIComponent(id)),body?{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,accountId:id,revision:data.revision,editRevision:data.editRevision??0})}:{});
      const payload=await res.json();
      if (!res.ok) throw Error(payload.code==='BUSY'?'有其他任务正在使用浏览器。本次已让出，不会自动重试。':payload.error||'操作未完成');
      if (!root.isConnected||payload.accountId!==id) return;
      data=payload;
      find('[data-do="reload"]').textContent='读取本地记录';
      if (body?.op==='scan') clearFilters();
      if (body?.pick) {
        const picked=data.topics.find(t=>t.posts.some(p=>p.url===body.pick));
        if(picked) {
          const ranked=summarize(picked,works,data.plan);
          pool=picked.owner!=='open'?picked.owner:ranked.weak?'weak':ranked.channel==='tech'?'tech':'all';
          active=picked.id;
          selectRows();
          page=Math.max(0,Math.floor(rows.findIndex(t=>t.id===picked.id)/size));
        }
      }
      if (['merge','split'].includes(body?.op)) {
        facet='all';filter='';find('#xt-query').value='';
      }
      if (body?.op==='save' && body.owner!=='open' && pool!=='all' && pool!==body.owner) {
        pool=body.owner;page=0;facet='all';
      }
      info();
      const r=data.runs[0];
      if(scanning)message(`采样完成 · 浏览 ${r.scanned} 条，新增 ${r.added} 条，更新 ${r.updated} 条，合并 ${r.merged} 条。`);
      else { message('');toast(body?'已保存到本机':'已读取本地记录'); }
      working=false;
      render();
    } catch(e) {
      message(e.message,true);
      toast(e.message);
    } finally {
      working=false;
      controls.forEach(el=>{if(el.isConnected)el.disabled=false;});
      find('[data-do="review"]').disabled=!rows.length;
    }
  }
  source.onchange=()=>preset(data.sources.find(s=>s.source===source.value)||{source:source.value});
  find('#xt-query').oninput=e=>{
    if(!canLeave()){e.target.value=filter;return;}
    filter=e.target.value.trim().toLowerCase();page=0;active='';render();
  };
  find('#xt-order').onchange=e=>{
    if(!canLeave()){e.target.value=order;return;}
    order=e.target.value;page=0;active='';render();
  };
  root.onclick=async e=>{
    const b=e.target.closest('button');if(!b||working)return;
    const d=b.dataset,op=d.do;
    if (op==='plan'){
      const box=find('#xt-plan');
      box.hidden=!box.hidden;
      b.setAttribute('aria-expanded',String(!box.hidden));
      return;
    }
    if(d.lane){preset({source:'search_top',query:channelQuery(d.lane),lang:'zh',limit:20});return;}
    if(op==='tech'){
      const list=find('.xt-techlist');
      list.hidden=!list.hidden;b.setAttribute('aria-expanded',String(!list.hidden));return;
    }
    if ('preset' in d) {preset(data.sources[Number(d.preset)]);return;}
    if (op==='excerpt'){
      b.textContent=b.closest('article').classList.toggle('show-all')?'收起':'展开';
      return;
    }
    if (op==='copy'){
      const s=brief(current);
      try{await navigator.clipboard.writeText(s);toast('已复制，未发送');}
      catch {const area=document.createElement('textarea');area.value=s;area.rows=6;area.readOnly=true;b.parentNode.after(area);area.select();toast('请手动复制选中的内容');}
      return;
    }
    if (d.own||op==='note')return update({op:'save',topicId:current.id,owner:d.own||current.owner,...edits()});
    if(!canLeave())return;
    if(d.tech!=null){
      const link=data.technical[Number(d.tech)].url;
      return update({op:'scan',source:'links',links:[link],pick:link});
    }
    if(op==='schedule')return update({op:'schedule',enabled:!data.plan.enabled,interval:Number(find('#xt-interval')?.value||1),scheduleRevision:data.plan.revision,...scheduleSources()});
    if(op==='reload')return update(null);
    if(op==='scan'){
      const v=field.value.trim(),s=source.value;
      if(!v&&!s.startsWith('home_'))return message('请填写'+find('#xt-label').textContent,true);
      return update({op:'scan',source:s,query:v,listUrl:v,links:s==='links'?v.split(/\s+/):undefined,
        lang:find('#xt-lang').value,limit:Number(find('#xt-limit').value)});
    }
    if(op==='review'||d.rescan)return update({op:'review',postIds:d.rescan?[d.rescan]:rows.slice(0,10).map(t=>t.p.id)});
    if(op==='merge'){
      const otherId=find('#xt-merge').value;
      if(!otherId)return toast('请先选择要并入的话题');
      const other=find('#xt-merge').selectedOptions[0].textContent;
      if (!confirm(`将「${other}」并入「${current.title}」？合并后整题归属为「${owners[current.owner]}」。`))return;
      return update({op:'merge',topicId:current.id,otherId});
    }
    if(d.split)return update({op:'split',topicId:current.id,postId:d.split});
    if (d.id)active=d.id;
    if (d.pool || d.facet) {
      if (d.pool) {pool=d.pool;facet='all';filter='';find('#xt-query').value='';}
      else facet=d.facet;
      page=0;active='';
    }
    if (op==='clear')clearFilters();
    if (d.page)page+=Number(d.page);
    expanded=op==='expand'?!expanded:false;
    render();
    if(d.id)find('.xt-detail').scrollTop=0;
    if(d.id&&matchMedia('(max-width: 900px)').matches)find('.xt-detail').scrollIntoView({block:'start'});
    if(d.page)find('.xt-bar').scrollIntoView({block:'start'});
  };
  preset(latest);info();render();
  // Only check local state. Never initiate a browser job from a page timer.
  let checking=false;
  const timer=setInterval(async()=>{
    if(!root.isConnected){clearInterval(timer);return;}
    if(!data.plan || document.hidden || working || checking)return;
    checking=true;
    const before=data;
    try{
      const res=await fetch('/api/x-topics?status=1&accountId='+encodeURIComponent(id));
      if(!res.ok) return;
      const result=await res.json();
      if(!root.isConnected||working||before!==data||result.accountId!==id)return;
      if(JSON.stringify(data.plan)!==JSON.stringify(result.plan)){
        data.plan=result.plan;
        scheduleInfo();
      }
      const last=result.plan?.events?.find(e=>e.result==='ok');
      if(!(last?.topicRevision>data.revision))return;
      const idle=()=>!working && data===before && !dirty() && !expanded && !document.hidden &&
        !find('.xt-detail').scrollTop && !find('.xt-detail .show-all, .xt-detail details[open]') &&
        !document.activeElement?.matches('input,select,textarea') && root.isConnected;
      find('[data-do="reload"]').textContent='有新数据 · 读取本地记录';
      if(!idle())return;
      const full=await fetch('/api/x-topics?accountId='+encodeURIComponent(id));
      if(!full.ok)return;
      const fresh=await full.json();
      if(!idle()||fresh.accountId!==id||fresh.revision<=data.revision)return;
      data=fresh;
      find('[data-do="reload"]').textContent='读取本地记录';
      info();render();
      message('自动采样完成 · 新增 '+last.added+' 条，更新 '+last.updated+' 条。');
    }catch{/* A local outage must not discard a partially edited note. */}
    finally{checking=false;}
  },30000);
}
