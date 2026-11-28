// Shared dedicated Chrome remains open. Only this operation's target is closed.
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
import {sharedXRoute,sameXProfile,xSkillRoot} from './x-shared-routes.mjs';
import {visibleXIdentity} from './l1-x-dom.mjs';
import {reportL1Progress} from './l1-progress.mjs';
import {xPageExpression} from './x-rendered-text.mjs';
export async function sharedXDriver(){return import(pathToFileURL(path.join(xSkillRoot(),'scripts/lib/cdp.mjs')).href);}
export async function withSharedXBrowser(routeInput,fn,{driver,connect,wait=ms=>new Promise(r=>setTimeout(r,ms)),newWindow=false}={}){
 const route=sharedXRoute(routeInput.key);
 if(!sameXProfile(route.profile,routeInput.profile)||route.port!==routeInput.port||route.handle.toLowerCase()!==routeInput.handle.toLowerCase())throw Error('X共享入口与公开注册表不一致');
 driver||=await sharedXDriver();
 const started=await driver.launch({port:route.port,profile:route.profile,proxy:route.proxy,startUrl:'about:blank'});
 const owner=await driver.verifyBrowserProfile(route.port,route.profile);
 if(!Number.isInteger(started.pid)||owner.pids?.[0]!==started.pid||!sameXProfile(owner.profile,route.profile))throw Error('X共享浏览器归属已变化');
 connect||=(await import('./x-draft-editor.mjs')).connectDedicatedBrowser;
 let browser,target;
 try{
  browser=await connect(route.profile,route.port);
  if(browser.pid!==started.pid)throw Error('X共享浏览器连接身份变化');
  target=(await browser.send('Target.createTarget',{url:'about:blank',...(newWindow?{newWindow:true}:{})})).targetId;
  if(!target)throw Error('未取得本轮X独立标签');
  const {sessionId}=await browser.send('Target.attachToTarget',{targetId:target,flatten:true});
  if(!sessionId)throw Error('未取得本轮X独立会话');
  const send=(m,p={})=>browser.send(m,p,sessionId);
  await send('Page.enable');await send('Runtime.enable');
  const page={
   async goto(url){const u=new URL(url);if(u.origin!=='https://x.com'||u.username||u.password||u.search||u.hash||!(/^\/home\/?$/.test(u.pathname)||new RegExp(`^/${route.handle}(?:/status/\\d+)?/?$`,'i').test(u.pathname)))throw Error('共享X只读导航范围不符');const r=await send('Page.navigate',{url});if(r.errorText)throw Error('X页面导航失败');await wait(1500);},
   async evaluate(f,...args){const r=await send('Runtime.evaluate',{expression:xPageExpression(f,args),returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error('X可见页面读取失败');return r.result?.value;},
   async screenshot(file){if(!path.isAbsolute(file))throw Error('截图需本机绝对路径');const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(file,Buffer.from(r.data,'base64'));return file;}
  };
  // All consumers verify /home before reading data or opening an editor.
  await page.goto('https://x.com/home');let found=false;
  for(let i=0;i<20;i++){
   const v=await page.evaluate(visibleXIdentity),actual=v.handle?.replace(/^@/,'');
   if(v.login){reportL1Progress('login_expired');throw Error('该账户登录已失效，请在原专用Chrome手动登录后重新检查');}
   if(actual&&actual.toLowerCase()!==route.handle.toLowerCase()){reportL1Progress('login_expired');throw Error('共享Chrome当前账号不符，未接入/执行');}
   if(actual&&v.url==='https://x.com/home'){found=true;break;}await wait(300);
  }
  if(!found)throw Error('未确认共享Chrome的/home当前账号');
  // The editor owns its additional target and retains it for manual inspection.
  return await fn(page,{pid:browser.pid,send:(...a)=>browser.send(...a),close(){}});
 }finally{if(target&&browser)await browser.send('Target.closeTarget',{targetId:target}).catch(()=>{});browser?.close();}
}
