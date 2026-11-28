// Rendered public proof only. This module has no submit, typing or platform API.
import {renderedXText} from './x-rendered-text.mjs';
export function xStatusUrl(value,account){
 try{const u=new URL(value,'https://x.com');if(u.origin!=='https://x.com'||u.username||u.password)return null;
  const m=u.pathname.match(/^\/([A-Za-z0-9_]{1,15}|i)\/(?:status)\/(\d+)\/?$/);
  if(!m||!['i',account.toLowerCase()].includes(m[1].toLowerCase()))return null;
  return {id:m[2],url:u.origin+u.pathname.replace(/\/$/,'')};
 }catch{return null;}
}
export function xSubmissionSignal(){
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const nodes=[...document.querySelectorAll('[data-testid="toast"],[role="alert"],[role="status"]')].filter(visible);
 const success=nodes.find(e=>/your post was sent|post was sent|帖子已发送|已发布|已发送/i.test(e.innerText||''));
 return {url:location.href,success:!!success,message:success?(success.innerText||'').slice(0,400):'',links:success?[...success.querySelectorAll('a[href]')].filter(visible).map(a=>a.href):[]};
}
export function xPublishedCards(){
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';const cards=[];
 for(const article of document.querySelectorAll('article')){
  if(!visible(article))continue;
  const own=e=>e.closest('article')===article&&!e.closest('[data-testid="quoteTweet"],div[role="link"]');
  const time=[...article.querySelectorAll('time')].find(e=>visible(e)&&own(e)),link=time?.closest('a[href]');
  if(!link)continue;const u=new URL(link.href,location.href),m=u.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d+)\/?$/);
  if(u.origin!=='https://x.com'||!m)continue;
  const header=[...article.querySelectorAll('[data-testid="User-Name"]')].find(e=>visible(e)&&own(e));
  const author=header?[...header.querySelectorAll('a[href]')].filter(visible).map(e=>new URL(e.href,location.href).pathname.match(/^\/([A-Za-z0-9_]{1,15})$/)?.[1]).find(Boolean):null;
  const body=renderedXText([...article.querySelectorAll('[data-testid="tweetText"]')].find(own));
  const photos=[...article.querySelectorAll('[data-testid="tweetPhoto"]')].filter(e=>visible(e)&&own(e));
  const context=[...article.querySelectorAll('[data-testid="socialContext"],[data-testid="replyingTo"]')].filter(e=>visible(e)&&own(e)).map(e=>e.innerText).join(' ');
  const reply=[...article.querySelectorAll('[data-testid="replyingTo"],div,span')].some(e=>visible(e)&&own(e)&&!e.closest('[data-testid="tweetText"]')&&!e.querySelector('[data-testid="tweetText"]')&&/^(?:Replying to\s+@|回复\s*@|返信先[:：])/i.test((e.innerText||'').trim()));
  cards.push({id:m[2],url:`https://x.com/${m[1]}/status/${m[2]}`,author,permalinkAuthor:m[1],text:body,imageCount:photos.length,createdAt:time.getAttribute('datetime'),repost:/reposted|retweeted|转帖|转发了/i.test(context),reply});
 }
 return cards;
}
const exactText=s=>typeof s==='string'?s.replace(/\r\n?/g,'\n').trim():null;
export function publicationMatches(cards,expected,now=Date.now(),candidateOnly=false){
 const account=expected.account.toLowerCase(),start=Date.parse(expected.submissionIntentAt);
 if(!Number.isFinite(start))throw Error('缺少本次提交时间，不能核验公开帖子');
 return cards.filter(c=>{
  const time=Date.parse(c.createdAt),u=xStatusUrl(c.url,expected.account);
  return u&&u.id===c.id&&!expected.beforeIds?.includes(c.id)&&c.author?.toLowerCase()===account&&c.permalinkAuthor?.toLowerCase()===account&&
   !c.repost&&!c.reply&&(exactText(c.text)===exactText(expected.text)||candidateOnly&&exactText(c.text)?.length>=64&&exactText(c.text).slice(0,64)===exactText(expected.text).slice(0,64))&&c.imageCount===expected.imageCount&&Number.isFinite(time)&&time>=start-10000&&time<=now+30000;
 });
}
export async function confirmXPublication({expected,sourceSignal,openReader,onEvidence=()=>{},wait=ms=>new Promise(r=>setTimeout(r,ms)),now=()=>Date.now(),rounds=40}){
 let reader,readerUrl='',lastError;const candidates=new Map();let feedback=null;
 const persist=extra=>onEvidence({submissionIntentAt:expected.submissionIntentAt,mayHaveSent:true,submitted:feedback?true:null,platformFeedback:feedback,candidateUrls:[...candidates.values()],...extra});
 try{
  for(let i=0;i<rounds;i++){
   const signal=await sourceSignal();
   if(signal.success&&!feedback){feedback={message:signal.message,observedAt:new Date(now()).toISOString()};persist();}
   for(const value of [...(signal.links||[]),signal.url]){const candidate=xStatusUrl(value,expected.account);if(candidate&&!expected.beforeIds?.includes(candidate.id)&&candidates.size<10)candidates.set(candidate.id,candidate.url);}
   persist();reader||=await openReader();
   const target=[...candidates.values()].at(-1)||`https://x.com/${expected.account}`;
   if(readerUrl!==target){await reader.goto(target);readerUrl=target;}
   const identity=await reader.identity(),actual=identity.handle?.replace(/^@/,'').toLowerCase();
   if(identity.login||actual&&actual!==expected.account.toLowerCase())throw Error('提交后核验的当前X账户不符或已退出');
   if(actual===expected.account.toLowerCase()){
    const visibleCards=await reader.cards(),cards=publicationMatches(visibleCards,expected,now());
    const unique=[...new Map(cards.map(c=>[c.id,c])).values()];
    if(unique.length>1)throw Error('找到多条相同内容的近期帖子，无法唯一确认本次公开链接');
    if(unique.length===1){
     const card=unique[0],current=xStatusUrl(identity.url,expected.account);
     candidates.set(card.id,card.url);persist();
     if(current?.id===card.id&&current.url.toLowerCase()===card.url.toLowerCase()){
      const proof={submitted:true,publicVerified:true,url:card.url,account:expected.account,imageCount:card.imageCount,verifiedAt:new Date(now()).toISOString()};
      await reader.screenshot?.();persist({...proof,stage:'published'});return proof;
     }
    }
    // A truncated profile preview may suggest a candidate, never prove success.
    // The next iteration opens its observed permalink and requires full equality.
    if(!xStatusUrl(identity.url,expected.account)&&!unique.length){
      const previews=publicationMatches(visibleCards,expected,now(),true);
      const recent=[...new Map(previews.map(c=>[c.id,c])).values()];
      if(recent.length>1)throw Error('多个近期长帖预览无法唯一定位，未确认公开结果');
      if(recent.length===1){candidates.set(recent[0].id,recent[0].url);persist();}
    }
   }
   await wait(500);
  }
  lastError=Error(feedback?'已收到X发送成功提示，但未核实唯一公开链接及完整文图；请勿重发':'未核实X公开帖子及完整文图；发送结果未知，请勿重发');throw lastError;
 }catch(e){persist({publicVerified:false});throw e;}
 finally{try{await reader?.close();}catch{onEvidence({readerCleanupFailed:true});}}
}
