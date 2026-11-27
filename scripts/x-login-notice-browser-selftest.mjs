// Fresh temporary about:blank only. Synthetic public-script metadata and test
// origin values exercise CDP conditions without navigating or requesting X.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
process.env.MAITIAN_HOME=fs.mkdtempSync(path.join(os.tmpdir(),'maitian-notice-browser-'));
const {withL1Browser}=await import('../src/l1-browser.mjs');
const {createXLoginNoticeObserver}=await import('../src/x-login-notice.mjs');
const {Page}=await import(pathToFileURL(path.join(os.homedir(),'.dsh/skills/x-publish/scripts/lib/cdp.mjs')).href);
const messages=[];let paused=0,installed=0;
await withL1Browser({xHandle:'Fixture',_xAccountRoute:{id:'x-eeeeeeeeeeeeeeeeeeeeeeee',port:9498}},async()=>{
 const page=await Page.attach(9498,{owned:true,startUrl:'about:blank'});
 const observer=createXLoginNoticeObserver({onNotice:m=>messages.push(m),send:(method,p={})=>{
  if(method==='Debugger.setBreakpoint'){installed++;p={...p,condition:p.condition.replaceAll('location.origin',JSON.stringify('https://x.com')).replaceAll('location.pathname',JSON.stringify('/i/jf/onboarding/web'))};}
  return page.cdp.send(method,p);
 }});
 page.cdp.ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.method==='Debugger.paused')paused++;if(['Debugger.scriptParsed','Runtime.bindingCalled'].includes(m.method))observer.event(m.method,m.params);});
 try{
  await observer.start();
  const code='globalThis.fixtureDone=false;function fixtureSubmit(){let result={action(){return null},strDict(){return {code:"抱歉，目前不允许你登录。"}}},next=result.action(`next`),failure=result.strDict(`errors`),entries=Object.entries(failure??{});if(entries.length>0){let message=failure?.code;globalThis.fixtureDone=message.length>0;}}\n//# sourceURL=https://abs.twimg.com/x-web/assets/maitian-fixture.js';
  await page.eval(code);
  for(let i=0;i<30&&!installed;i++)await new Promise(r=>setTimeout(r,50));assert.equal(installed,1);
  await page.eval('fixtureSubmit()');for(let i=0;i<30&&!messages.length;i++)await new Promise(r=>setTimeout(r,50));
  assert.deepEqual(messages,['抱歉，目前不允许你登录。']);assert.equal(await page.eval('fixtureDone'),true);assert.equal(paused,0,'Always-false condition must never pause login');
  assert.equal(await page.eval('location.href'),'about:blank');
 }finally{await observer.stop();await page.closeOwned();}
},'x');
console.log(JSON.stringify({ok:true,conditionalCapture:true,paused,scope:'temporary about:blank, synthetic source and test origin; no external requests, X login, input or credentials'}));
