// Serialized into the owned X tab. Read only visible public content and controls.
import {renderedXText} from './x-rendered-text.mjs';
export function commentPageView(replyUrl){
 const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const column=document.querySelector('[data-testid="primaryColumn"]')||document.querySelector('main');
 const cards=[];
 for(const article of column?.querySelectorAll('article')||[]){
  if(!visible(article))continue;
  const owned=e=>e.closest('article')===article&&!e.closest('[data-testid="quoteTweet"],div[role="link"]');
  const times=[...article.querySelectorAll('time')].filter(e=>visible(e)&&owned(e));
  const links=times.map(time=>{
   const anchor=time.closest('a[href]'),href=anchor?.href;
   const latest=/^This is the latest version of this post\. Last edited(?:\s|$)/i.test(anchor?.getAttribute('aria-label')??'');
   return {time,url:latest?href?.replace(/\/history$/,''):href};
  }).filter(x=>/^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/[1-9]\d{0,24}$/.test(x.url||''));
  const ids=[...new Set(links.map(x=>x.url.split('/').at(-1)))];if(ids.length!==1)continue;
  const link=links[0],m=/^https:\/\/x\.com\/([^/]+)\/status\/(\d+)$/.exec(link.url);
  const texts=[...article.querySelectorAll('[data-testid="tweetText"]')].filter(e=>visible(e)&&owned(e));
  if(texts.length!==1)continue;
  const card={id:m[2],handle:m[1].toLowerCase(),url:link.url,content:renderedXText(texts[0]).replace(/\r\n?/g,'\n'),createdAt:link.time.getAttribute('datetime')};
  if(replyUrl&&link.url.toLowerCase()===replyUrl.toLowerCase()){
   const preview=[...article.querySelectorAll('a[href]')].filter(e=>visible(e)&&e.closest('article')===article&&
    !texts[0].contains(e)&&!e.closest('[data-testid="quoteTweet"]')&&e.closest('[data-testid^="card."]')&&
    /^https:\/\/t\.co\/[A-Za-z0-9]+$/.test(e.href));
   card.previewUrls=[...new Set(preview.map(e=>e.href))];
  }
  cards.push(card);
 }
 const toastUrls=[...document.querySelectorAll('[role="alert"] a[href]')].filter(visible).map(a=>a.href).filter(u=>/^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/[1-9]\d{0,24}$/.test(u));
 return {url:location.href,cards,toastUrls};
}
export function openCommentTarget(targetId,targetHandle){
 const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const column=document.querySelector('[data-testid="primaryColumn"]')||document.querySelector('main');
 const expectedUrl=`https://x.com/${targetHandle}/status/${targetId}`.toLowerCase();
 const matches=[...column?.querySelectorAll('article')||[]].filter(article=>visible(article)&&[...article.querySelectorAll('time')].some(t=>{
  if(t.closest('article')!==article||t.closest('[data-testid="quoteTweet"],div[role="link"]'))return false;
  const anchor=t.closest('a[href]'),href=anchor?.href?.toLowerCase();
  if(href===expectedUrl)return true;
  return visible(t)&&href===expectedUrl+'/history'&&/^This is the latest version of this post\. Last edited(?:\s|$)/i.test(anchor.getAttribute('aria-label')??'');
 }));
 if(matches.length!==1)return false;
 const article=matches[0],buttons=[...article.querySelectorAll('[data-testid="reply"]')].filter(b=>visible(b)&&b.closest('article')===article&&!b.closest('[data-testid="quoteTweet"],div[role="link"]'));
 if(buttons.length!==1)return false;
 buttons[0].scrollIntoView({block:'center'});buttons[0].click();return true;
}
export function commentComposer(targetId,targetHandle,account,content,action,expectedTarget,replyToRoot=false,inlineRoot=false){
 const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const reject=reason=>action==='diagnose'?{ready:false,reason}:null;
 const menu=document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
 if(!visible(menu))return reject('account_menu_missing');
 const handles=[...(menu.innerText.match(/@[A-Za-z0-9_]{1,15}/g)||[]).map(h=>h.slice(1)),...menu.querySelectorAll('[data-testid^="UserAvatar-Container-"]')].map(e=>typeof e==='string'?e:e.getAttribute('data-testid').replace('UserAvatar-Container-','')).map(h=>h.toLowerCase());
 const identities=[...new Set(handles)];if(identities.length!==1||identities[0]!==account.toLowerCase())return reject('account_mismatch');
 const expectedUrl=`https://x.com/${targetHandle}/status/${targetId}`.toLowerCase();
 const statusTimeUrl=t=>{
  const anchor=t.closest('a[href]'),href=anchor?.href?.toLowerCase();
  return href===expectedUrl+'/history'&&/^This is the latest version of this post\. Last edited(?:\s|$)/i.test(anchor.getAttribute('aria-label')??'')
   ?expectedUrl:href;
 };
 const blocked=composer=>[...composer.querySelectorAll('[data-testid="attachments"], [role="alert"], [aria-busy="true"]')].some(visible);
 const operate=(editor,buttons)=>{
  const text=renderedXText(editor).replace(/\r\n?/g,'\n');
  if(action==='diagnose')return text.trim()?reject('existing_draft'):{ready:true,reason:'focus_not_confirmed'};
  const ready=text===content&&buttons.length===1&&!buttons[0].disabled&&buttons[0].getAttribute('aria-disabled')!=='true';
  if(action==='focus'){if(text.trim())return null;editor.focus();return document.activeElement===editor;}
  if(action==='submit'){if(!ready)return null;buttons[0].click();return true;}
  return {empty:!text.trim(),ready,text};
 };
 if(inlineRoot){
  // The native inline editor occupies the same timeline cell as the root post.
  if(!replyToRoot||location.href.toLowerCase()!==expectedUrl||expectedTarget?.id!==targetId||
     expectedTarget.handle!==targetHandle||!expectedTarget.content||
     !Number.isFinite(Date.parse(expectedTarget.createdAt))||
     [...document.querySelectorAll('[role="dialog"]')].some(visible))return null;
  const column=document.querySelector('[data-testid="primaryColumn"]');
  if(!visible(column))return null;
  const owned=(article,el)=>el.closest('article')===article&&!el.closest('[data-testid="quoteTweet"],div[role="link"]');
  const roots=[...column.querySelectorAll('article')].filter(a=>visible(a)&&[...a.querySelectorAll('time')].some(t=>
    visible(t)&&owned(a,t)&&statusTimeUrl(t)===expectedUrl&&
    t.getAttribute('datetime')===expectedTarget.createdAt));
  if(roots.length!==1)return null;
  const root=roots[0],cell=root.closest('[data-testid="cellInnerDiv"]');
  if(!cell||!column.contains(cell))return null;
  const texts=[...root.querySelectorAll('[data-testid="tweetText"]')].filter(e=>visible(e)&&owned(root,e));
  const authors=[...root.querySelectorAll('[data-testid="User-Name"] a[href]')].filter(e=>visible(e)&&owned(root,e));
  if(texts.length!==1||renderedXText(texts[0]).replace(/\r\n?/g,'\n')!==expectedTarget.content||
     !authors.some(a=>a.href.toLowerCase()===`https://x.com/${targetHandle}`.toLowerCase()))return null;
  const editors=[...cell.querySelectorAll('[data-testid="tweetTextarea_0"]')]
    .filter(e=>visible(e)&&e.isContentEditable&&!e.closest('article,[role="dialog"]'));
  const buttons=[...cell.querySelectorAll('[data-testid="tweetButtonInline"]')]
    .filter(e=>visible(e)&&!e.closest('article,[role="dialog"]'));
  if(editors.length!==1||buttons.length!==1||
     !/^(?:reply|回复|回覆|返信)$/i.test(buttons[0].innerText.trim())||
     !(root.compareDocumentPosition(editors[0])&Node.DOCUMENT_POSITION_FOLLOWING))return null;
  let composer=editors[0].parentElement;
  while(composer&&composer!==cell&&!composer.contains(buttons[0]))composer=composer.parentElement;
  if(!composer||composer===cell||composer.querySelector('article')||blocked(composer))return null;
  return operate(editors[0],buttons);
 }
 // X nests dialog wrappers around one composer. Count actual editors, not wrappers.
 const editors=[...document.querySelectorAll('[role="dialog"] [data-testid="tweetTextarea_0"]')].filter(e=>visible(e)&&e.isContentEditable);
 const dialog=editors.length===1?editors[0].closest('[role="dialog"]'):null;
 if(!dialog)return reject(editors.length>1?'multiple_editors':'editor_missing');
 const articles=scope=>[...scope.querySelectorAll('article')].filter(a=>visible(a)&&!a.closest('[data-testid="quoteTweet"],div[role="link"]'));
 // X can render the target preview beside the inner editor wrapper but
 // still inside the nearest common reply dialog. Never search outside it.
 const parentDialog=dialog.parentElement?.closest('[role="dialog"]');
 const scope=!articles(dialog).length&&parentDialog&&articles(parentDialog).length===1?parentDialog:dialog;
 if([...scope.querySelectorAll('[data-testid="attachments"], [role="alert"], [aria-busy="true"]')].some(visible))return reject('composer_busy_or_blocked');
 const editor=editors[0];
 const targetLinks=articles(scope).flatMap(a=>[...a.querySelectorAll('time')]).filter(t=>visible(t)&&!t.closest('[data-testid="quoteTweet"],div[role="link"]')).map(statusTimeUrl).filter(Boolean);
 const targets=[...new Set(targetLinks)];
 if(targets.length){if(targets.length!==1||targets[0]!==expectedUrl)return reject('target_link_mismatch');}
 else {
  // Reply previews omit the status anchor. Bind the complete preview to the
  // previously verified target and its still-present exact background link.
  if(!expectedTarget||expectedTarget.id!==targetId||expectedTarget.handle!==targetHandle||!expectedTarget.content||!Number.isFinite(Date.parse(expectedTarget.createdAt)))return reject('target_snapshot_invalid');
  const targetText=(article,quote)=>{
   const own=e=>e.closest('article')===article&&!quote?.contains(e)&&!e.closest('[data-testid="quoteTweet"],div[role="link"]');
   const texts=[...article.querySelectorAll('[data-testid="tweetText"]')].filter(e=>visible(e)&&own(e));
   const times=[...article.querySelectorAll('time')].filter(e=>visible(e)&&own(e));
   const authors=[...article.querySelectorAll('a[href]')].filter(e=>visible(e)&&own(e)&&!e.closest('[data-testid="tweetText"]')).map(a=>a.href.toLowerCase());
   const avatars=[...article.querySelectorAll('[data-testid^="UserAvatar-Container-"]')].filter(e=>visible(e)&&own(e)).map(e=>e.getAttribute('data-testid').slice('UserAvatar-Container-'.length).toLowerCase());
   if(texts.length!==1||times.length!==1||times[0].getAttribute('datetime')!==expectedTarget.createdAt||
      new Set(avatars).size!==1||avatars[0]!==targetHandle.toLowerCase()||
      !authors.includes(`https://x.com/${targetHandle}`.toLowerCase()))return null;
   return texts[0];
  };
  const previews=articles(scope);
  if(previews.length!==1)return reject(previews.length?'target_preview_unverified':'target_preview_missing');
  const article=previews[0];
  const column=document.querySelector('[data-testid="primaryColumn"]')||document.querySelector('main');
  const backgrounds=[...column?.querySelectorAll('article')||[]].filter(a=>visible(a)&&!a.closest('[role="dialog"]')&&[...a.querySelectorAll('time')].some(t=>t.closest('article')===a&&!t.closest('[data-testid="quoteTweet"],div[role="link"]')&&statusTimeUrl(t)===expectedUrl));
  const background=backgrounds.length===1?targetText(backgrounds[0]):null;
  if(!background||renderedXText(background).replace(/\r\n?/g,'\n')!==expectedTarget.content)return reject('background_target_unverified');
  const rootDialog=replyToRoot&&location.origin==='https://x.com'&&location.pathname==='/compose/post';
  const statusTeaser=/^x\.com\/([a-z0-9_]{1,15})\/(?:s|st|sta|stat|statu|status(?:\/\d*)?)…$/i;
  let preview=targetText(article),quotedAuthor;
  if(!preview&&rootDialog){
   // In this composer X changes the nested quote from a link to a button.
   // Exclude it only when its visible snapshot matches the quote in the original.
   const readQuote=(container,selector)=>{
    const cards=[...container.querySelectorAll(selector)].filter(card=>visible(card)&&card.closest('article')===container&&
      card.querySelector('[data-testid="tweetText"]')&&card.querySelector('time'));
    if(cards.length!==1)return null;
    const card=cards[0];
    const body=[...card.querySelectorAll('[data-testid="tweetText"]')].filter(visible);
    const times=[...card.querySelectorAll('time')].filter(visible);
    const avatars=[...card.querySelectorAll('[data-testid^="UserAvatar-Container-"]')].filter(visible);
    const author=avatars[0]?.getAttribute('data-testid').slice('UserAvatar-Container-'.length).toLowerCase();
    const time=times[0]?.getAttribute('datetime');
    if(body.length!==1||!body[0].innerText.trim()||times.length!==1||!Number.isFinite(Date.parse(time))||
       avatars.length!==1||!/^[a-z0-9_]{1,15}$/.test(author??''))return null;
    return {card,author,time,text:body[0],body:renderedXText(body[0]).replace(/\r\n?/g,'\n')};
   };
   const sameQuoteBody=(modal,page)=>{
    if(modal.body===page.body)return true;
    // The dialog can add an X media label before the quote's final status teaser.
    // Match the remaining text to the original card, including any teaser.
    const media=[...modal.text.children].filter(el=>visible(el)&&el.matches('span[dir="ltr"]')&&
      el.querySelector('span[aria-hidden="true"]')?.textContent==='https://'&&
      /^https:\/\/\s*pic\.x\.com\/[A-Za-z0-9]+$/.test(el.innerText));
    if(media.length!==1)return false;
    const label=media[0].innerText.replace(/\r\n?/g,'\n');
    const at=modal.body.indexOf(label);
    if(at<0||at!==modal.body.lastIndexOf(label))return false;
    const prefix=modal.body.slice(0,at).trimEnd();
    const suffix=modal.body.slice(at+label.length).trim();
    if(!prefix||(suffix&&!statusTeaser.test(suffix)))return false;
    return page.body.startsWith(prefix)&&page.body.slice(prefix.length).trim()===suffix;
   };
   const modalQuote=readQuote(article,'button[role="button"]');
   const pageQuote=readQuote(backgrounds[0],'[data-testid="quoteTweet"],div[role="link"]');
   if(!modalQuote||!pageQuote||modalQuote.author!==pageQuote.author||modalQuote.time!==pageQuote.time||
      !sameQuoteBody(modalQuote,pageQuote))return null;
   quotedAuthor=modalQuote.author;
   preview=targetText(article,modalQuote.card);
  }
  if(!preview)return reject('target_preview_unverified');
  const excerpt=renderedXText(preview).replace(/\r\n?/g,'\n');
  if(quotedAuthor){
   const more=preview.nextElementSibling;
   if(visible(more)&&more.matches('button[data-testid="tweet-text-show-more-link"]')){
    if(action==='focus'&&!editor.innerText.trim())more.click();
    return null;
   }
   if(excerpt!==expectedTarget.content){
    const suffix=excerpt.slice(expectedTarget.content.length);
    const teaser=suffix.startsWith(' ')?statusTeaser.exec(suffix.slice(1)):null;
    if(!excerpt.startsWith(expectedTarget.content)||teaser?.[1].toLowerCase()!==quotedAuthor)return null;
   }
  }else if(excerpt!==expectedTarget.content){
   if(!rootDialog)return null;
   // X can render a shortened root preview alongside its exact detail page.
   const more=preview.nextElementSibling;
   const shortened=visible(more)&&more.getAttribute('data-testid')==='tweet-text-show-more-link'&&
    excerpt.trim()&&expectedTarget.content.startsWith(excerpt);
   if(!shortened){
    // A root with photos can end in an X media link in the dialog preview.
    const media=preview.lastElementChild;
    const label=media?.innerText?.replace(/\r\n?/g,'\n');
    if(!media?.matches('span[dir="ltr"]')||media.querySelector('span[aria-hidden="true"]')?.textContent!=='https://'||
       !/^https:\/\/\s*pic\.x\.com\/[A-Za-z0-9]+$/.test(label??'')||
       !excerpt.endsWith(label)||excerpt.slice(0,-label.length).trimEnd()!==expectedTarget.content.trimEnd())return null;
    const article=backgrounds[0];
    const photo=[...article.querySelectorAll('[data-testid="tweetPhoto"]')].some(el=>{
     if(!visible(el)||el.closest('article')!==article||el.closest('[data-testid="quoteTweet"],div[role="link"]'))return false;
     const url=el.closest('a[href]')?.href.toLowerCase()??'';
     return url.startsWith(expectedUrl)&&/^\/photo\/[1-4]$/.test(url.slice(expectedUrl.length));
    });
    if(!photo)return null;
   }
  }
 }
 const buttons=[...dialog.querySelectorAll('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]')].filter(visible);
 return operate(editor,buttons);
}
