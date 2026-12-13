// Shared by the list and the background reviewer. Only visible X text and counters are used.
import {rankTopic,trim} from './topic-rank.js';

export const channelNames={life:'生活',entertainment:'娱乐',tech:'硬核 AI',other:'待筛'};
export const lanes={
  everyday:{channel:'life',name:'日常与职场',terms:'("通勤" OR "下班" OR "打工人" OR "加班" OR "房租" OR "外卖" OR "地铁")'},
  moments:{channel:'life',name:'宠物与生活',terms:'("小猫" OR "猫咪" OR "小狗" OR "周末" OR "做饭" OR "超市" OR "日常")'},
  awards:{channel:'entertainment',name:'影视与奖项',terms:'("金鸡奖" OR "金马奖" OR "金馬獎" OR "最佳影片" OR "影帝" OR "影后" OR "电影节" OR "票房" OR "首映礼" OR "颁奖典礼")'},
  shows:{channel:'entertainment',name:'演出与新作',terms:'("巡演" OR "演唱会" OR "专辑" OR "新歌" OR "新剧" OR "电影") ("官宣" OR "宣布" OR "开票" OR "定档" OR "首映" OR "上映" OR "取消" OR "发布")'}
};
export function channelQuery(lane,now=Date.now()){
  const since=new Date(now+8*3600000-86400000).toISOString().slice(0,10);
  return lanes[lane].terms+' lang:zh -filter:replies -filter:retweets since:'+since;
}
const ai=/\b(?:AI|GPT|Astra|Codex|Claude|OpenAI|Gemini|DeepSeek|LLM|Midjourney|ChatGPT|Anthropic|Grok|Cursor|Copilot)\b|Astra\b|Banana\s*\d|GPT[ -]?\d|大模型|智能体|人工智能/i;
const depth=/agents?\.md|prompt|agent[s]?|MCP|RAG|SDK|API|CLI|GitHub|[Ss]kill|[Tt]oken|上下文|量化模型|开源|训练|推理|编程|调试|提示词|评测|实测|显存|部署|代码|工作流|知识库|基准|插件|架构|微调|端侧/i;
export const technical=p=>ai.test(p.content)&&depth.test(p.content);
const award=/金[雞鸡马馬像球][獎奖]|金棕榈|奥斯卡|奧斯卡|格莱美|格萊美|最佳(?:男主角|女主角|影片|导演|演员)|影帝|影后|电影节|電影節|颁奖典礼|頒獎典禮/;
const show=/电影|電影|剧集|电视剧|首映|新剧|剧组|片方|演员|影迷|艺人|歌手|导演|票房|巡演|演唱会|演唱會|音乐节|专辑|综艺|新歌|票务|粉丝见面会/;
const event=/颁奖|揭晓|提名|获奖|得奖|入围|摘得|斩获|典礼|开票|加场|停演|取消|退票|延期|官宣|宣布|预售|首映|发布|定档|首播|上映|票房破|投票开启|公开预告/;
const life=/公司|打工人|同事|下班|上班|通勤|工位|请假|加班|开会|年终|地铁|房租|房东|室友|外卖|打车|实习|副业|周末|小猫|养猫|小狗|猫咪|狗狗|毛孩子|咖啡|早饭|早餐|晚饭|做饭|食堂|超市|买菜|快递|失眠|被窝|宿舍|日常|逛街|旅行|洗澡|独居|邻居|朋友聚会|电影院|看电影|伙食|买了|带饭|遛狗/;
const noise=/蓝V互动|互赞|互评|🍉🍉|哪里能看|哪里可以看|币圈|美股|炒股|股票|空投|主升浪|返佣|互关|互粉|抽奖|加我微信|付费群|回复.{0,6}小狗|娱乐圈爆料|出轨|未证实|网传恋情|疑似恋情|私生活|绯闻|婚姻消息|球赛|国际汽联|加密货币|web3|FOMO|USDT/i;
function classify(p,tech){
  const text=trim(p.content);
  if(noise.test(text))return 'other';
  if(ai.test(text)||/跑模型|生图|大语言模型|代码助手|视频模型|AI视频/i.test(text))
    return tech&&p.via?.includes('links')&&technical(p)?'tech':'other';
  if(award.test(text) || (show.test(text)&&event.test(text)))return 'entertainment';
  if(life.test(text))return 'life';
  if(show.test(text))return 'entertainment';
  return 'other';
}
export const today=(ms=Date.now())=>new Date(ms+8*3600000).toISOString().slice(0,10);
function sameDay(p,now){
  const at=Date.parse(p.createdAt);
  return Number.isFinite(at)&&at<=now && today(at)===today(now);
}
export function mixedRank(t,plan,now=Date.now()){
  const r=rankTopic(t,now),{p,authors,age}=r;
  const channel=classify(p,plan.tech),text=p.content;
  const isAward=award.test(text),news=channel==='entertainment'&&event.test(text);
  const isToday=r.posts.some(post=>sameDay(post,now));
  const own=p.author===plan.handle?.toLowerCase();
  const weak=!!(r.weak||channel==='other'||own);
  const historyMatch=!!(isAward&&plan.example?.kind==='award'&&channel==='entertainment');
  // Apply the same coefficients to both editorial channels. No view totals across authors.
  const engagement=7*Math.log10(1+(p.replies??0))+6*Math.log10(1+(p.reposts??0));
  const extra=engagement+9*Math.log2(authors)+(news?12:0)+(historyMatch?3:0);
  const hours=Math.max(0,Number.isFinite(age)?age:120);
  const heat=(r.heat+extra*Math.pow(0.5,hours/48))*Math.pow(0.5,hours/24);
  return {...r,channel,news,isAward,isToday,historyMatch,weak,heat};
}
export function channelAngles(row){
  const text=row.p.content;
  if(row.channel==='tech')return ['硬核 AI','这项技术换到真实工程里，哪个步骤最值得测？',
    '选择一个可公开的最小任务，保留输入、版本和失败条件。','对照原做法，测时间、成本、正确率，给出可复查的结果。','从实习生学习和调试角度切入，不虚构内部项目或披露内部资料。'];
  if(row.channel==='entertainment'){
    if(row.isAward)return ['影视奖项','这次提名或获奖，最让人意外的细节是什么？',
      '核对奖项全称、届次、作品与官方名单，分清提名、投票和获奖。','找到一段可核实的现场发言，附原视频或完整出处。','从观众熟悉的角色切入，把履历和这次结果联系起来。'];
    if(/取消|退票|延期|停演/.test(text))return ['演出变动','看一场演出，除了门票还要付出多少？',
      '核对主办方公告、场次和更新时间，不从二手帖推断个人情况。','把已确认的安排与观众还没等到的答复分开。','从异地观众的行程、请假或住宿切入，不虚构亲历。'];
    return ['娱乐动态','这次变化，对普通观众最直接的影响是什么？',
      '回到片方、艺人或主办方原始公告，核实作品、时间和地区。','对比此前公开安排，找出真正新增的内容。','选一条具体的观众反应，区分事实、评论和猜测。'];
  }
  if(/猫|狗|宠物/.test(text))return ['宠物日常','哪一个小动作最让人想起自家小动物？','看原视频或原图，确认动作和上下文。','把镜头里看得见的动作和自己的猜测分开。','引用原帖或分享自己的真实经历，不把别人的宠物写成自己的。'];
  if(/公司|上班|下班|打工人|同事|加班|通勤|工位/.test(text))return ['职场日常','这件事如果发生在下班前，你会怎么选？','抓住一个具体的时间、动作或开销。','看看不同处境的人为什么会作出相反选择。','只写本人确实遇到过的部分，其他内容注明来源。'];
  return ['生活观察','这个日常细节，为什么会让人停下来？','找一个具体场景，不虚构亲历。','看原帖里让人产生分歧的细节。','用自己的真实感受收尾，留出读者接话的空间。'];
}
export function techCandidates(state,now=Date.now()){
  return state.topics.flatMap(t=>t.posts).filter(p=>p.via.some(s=>s==='search_top'||s==='search_latest') &&
    technical(p)&&!p.reply&&!p.repost&&!noise.test(p.content)&&p.author!==state.handle.toLowerCase()&&
    now>=Date.parse(p.createdAt)&&now-Date.parse(p.createdAt)<=72*3600000)
    .sort((a,b)=>(b.bookmarks??0)-(a.bookmarks??0)||(b.views??0)-(a.views??0)).slice(0,6)
    .map(({url,author,createdAt,content,views,bookmarks})=>({url,author,createdAt,excerpt:trim(content).slice(0,108),views,bookmarks}));
}
export const isAwardPost=p=>award.test(p.content);
