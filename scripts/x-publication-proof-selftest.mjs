// First-party offline acceptance: no Chrome, network, real config or submission.
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {confirmXPublication,publicationMatches,xStatusUrl} from '../src/x-publication-proof.mjs';
import {fillXEditor} from '../src/x-draft-editor.mjs';
import {DatabaseSync} from 'node:sqlite';import {createPrepService} from '../src/publish-prep.mjs';
import {writePreparationLink} from '../src/l1-inspect.mjs';
const stamp=new Date().toISOString(),expected={account:'Example',text:'完整正文\n第二段',imageCount:0,submissionIntentAt:stamp,beforeIds:['old']};
const card={id:'123456',url:'https://x.com/Example/status/123456',author:'Example',permalinkAuthor:'Example',text:expected.text,imageCount:0,createdAt:stamp,repost:false,reply:false};
assert.equal(xStatusUrl('https://x.com/home','Example'),null);assert.equal(xStatusUrl('https://evil.test/Example/status/123','Example'),null);assert.equal(xStatusUrl('/Other/status/123','Example'),null);
assert.equal(xStatusUrl('/Example/status/123?s=20','Example').url,'https://x.com/Example/status/123');assert.equal(xStatusUrl('/i/status/123','Example').id,'123');
assert.equal(publicationMatches([card],expected).length,1);
for(const wrong of [{author:'Other'},{permalinkAuthor:'Other'},{text:'相似正文'},{imageCount:1},{createdAt:'2020-01-01T00:00:00Z'},{createdAt:'2099-01-01T00:00:00Z'},{reply:true},{repost:true},{id:'old',url:'https://x.com/Example/status/old'}])assert.equal(publicationMatches([{...card,...wrong}],expected).length,0);
function readerFixture({deleted=false,wrong=false,ambiguous=false,cleanupFail=false}={}){
 let url='about:blank',closed=0;const visits=[];return {visits,get closed(){return closed;},reader:{goto:async value=>{url=value;visits.push(value);},identity:async()=>({handle:wrong?'Other':'Example',url}),cards:async()=>deleted?[]:ambiguous?[card,{...card,id:'654321',url:'https://x.com/Example/status/654321'}]:[card],close:async()=>{closed++;if(cleanupFail)throw Error('cleanup failed');},screenshot:async()=>{}}};
}
for(const mode of ['toast-link','no-link','no-toast','cleanup-failure']){
 const f=readerFixture({cleanupFail:mode==='cleanup-failure'}),states=[];let polls=0;
 const receipt=await confirmXPublication({expected,sourceSignal:async()=>{polls++;return {url:'https://x.com/home',success:mode!=='no-toast',message:'Your post was sent',links:mode==='toast-link'?[card.url]:[]};},openReader:async()=>f.reader,onEvidence:s=>states.push(s),wait:async()=>{},rounds:4});
 assert.equal(receipt.url,card.url);assert.equal(receipt.publicVerified,true);assert.equal(f.closed,1);assert.ok(f.visits.includes(card.url));
 if(mode==='no-link')assert.equal(f.visits[0],'https://x.com/Example');
 if(mode==='cleanup-failure')assert.equal(states.at(-1).readerCleanupFailed,true);
 assert.ok(polls<=4);
}
for(const mode of ['deleted','wrong','ambiguous']){
 const f=readerFixture({deleted:mode==='deleted',wrong:mode==='wrong',ambiguous:mode==='ambiguous'}),states=[];
 await assert.rejects(confirmXPublication({expected,sourceSignal:async()=>({url:'https://x.com/home',success:true,message:'Your post was sent',links:[]}),openReader:async()=>f.reader,onEvidence:s=>states.push(s),wait:async()=>{},rounds:3}),/未核实|账户不符|无法唯一/);
 assert.equal(f.closed,1);assert.ok(states.some(s=>s.submitted===true));assert.equal(states.at(-1).publicVerified,false);
}
const longExpected={...expected,text:'这是用于核验长帖预览的完整内容。'.repeat(40)},longCard={...card,text:'这是用于核验长帖预览的完整内容。'.repeat(40)};let longUrl='';
const longProof=await confirmXPublication({expected:longExpected,sourceSignal:async()=>({url:'https://x.com/home',success:true,message:'Your post was sent',links:[]}),openReader:async()=>({goto:async url=>{longUrl=url;},identity:async()=>({handle:'Example',url:longUrl}),cards:async()=>[{...longCard,text:longUrl.includes('/status/')?longExpected.text:longExpected.text.slice(0,90)+'…'}],close:async()=>{}}),wait:async()=>{},rounds:3});assert.equal(longProof.url,card.url);
// Exercise the actual editor boundary: one submit click, separate reader/session,
// no navigation of the editor, only the owned reader closes, intent saved early.
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6WQAAAABJRU5ErkJggg==','base64');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'maitian-publish-proof-'));
function fakeBrowser(deleted){
 const events=[];let created=0,typed=false,readerUrl='about:blank',clicks=0;
 return {events,get clicks(){return clicks;},pid:123,close(){events.push(['disconnect']);},async send(method,p={},session){
  events.push([method,p,session]);
  if(method==='SystemInfo.getProcessInfo')return {processInfo:[{type:'browser',id:123}]};
  if(method==='Target.getTargets')return {targetInfos:[{targetId:'old',type:'page',url:'https://x.com/home'},...(created?[{targetId:'editor',type:'page',url:'https://x.com/compose/post'}]:[])]};
  if(method==='Target.createTarget')return {targetId:++created===1?'editor':'reader'};
  if(method==='Target.attachToTarget')return {sessionId:p.targetId+'-session'};
  if(method==='Target.closeTarget'){assert.equal(p.targetId,'reader');return {};}
  if(method==='Page.enable'||method==='Runtime.enable')return {};
  if(method==='Input.insertText'){assert.equal(session,'editor-session');assert.equal(p.text,expected.text);typed=true;return {};}
  if(method==='Page.captureScreenshot')return {data:png.toString('base64')};
  if(method==='Page.navigate'){assert.equal(session,'reader-session','never navigate the submit editor');readerUrl=p.url;return {};}
  if(method==='Runtime.evaluate'){
   const e=p.expression;let value;
   if(e.includes('function visibleXIdentity('))value={handle:'Example',url:session==='reader-session'?readerUrl:'https://x.com/compose/post'};
   else if(e.includes('function editorView('))value=e.includes('"focus"')?true:{empty:!typed,ready:typed,imageCount:0,clip:{x:0,y:0,width:300,height:300}};
   else if(e.includes('function xPublishedCards('))value=session==='editor-session'||deleted?[]:[{...card,createdAt:new Date().toISOString()}];
   else if(e.includes('function xSubmissionSignal('))value={url:'https://x.com/home',success:true,message:'Your post was sent. You have 1 hour to make any edits.',links:[]};
   else if(e.includes('button.click()')){clicks++;value=true;const evidence=JSON.parse(fs.readFileSync(path.join(root,deleted?'deleted':'success','x-editor.json')));assert.equal(evidence.mayHaveSent,true);assert.ok(evidence.submissionIntentAt);}
   else assert.fail('unexpected browser evaluation');return {result:{value}};
  }
  assert.fail('Unexpected operation '+method);
 }};
}
for(const deleted of [false,true]){
 const folder=path.join(root,deleted?'deleted':'success');fs.mkdirSync(folder);const browser=fakeBrowser(deleted),input={account:'Example',profile:'D:/fixture/agent-publish/x/chrome-profile',job:{submit:false,content:expected.text,images:[]},folder};
 const action=fillXEditor(input,async()=>browser,{publish:true,waitHuman:async()=>{},publicationWait:async()=>{},publicationRounds:3});
 if(deleted)await assert.rejects(action,e=>e.publicationEvidence?.submitted===true&&e.publicationEvidence?.publicVerified===false);
 else {const receipt=await action;assert.equal(receipt.url,card.url);assert.equal(receipt.publicVerified,true);}
 assert.equal(browser.clicks,1);assert.equal(browser.events.filter(([m])=>m==='Target.closeTarget').length,1);assert.ok(!browser.events.some(([m])=>m==='Browser.close'));
 const evidence=JSON.parse(fs.readFileSync(path.join(folder,'x-editor.json')));assert.equal(evidence.submitted,true);assert.equal(evidence.mayHaveSent,true);assert.ok(!evidence.publishToast);assert.equal(evidence.publicVerified,!deleted);
}
const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT)');
const service=createPrepService({db,home:root,root,config:{xHandle:'Example',publishPrep:{x:{browserExecution:true,browserProfile:'D:/fixture/agent-publish/x/chrome-profile'}}},canUseXAccount:()=>true,runX:async()=>{throw Object.assign(Error('公开结果未核实'),{publicationEvidence:{submitted:true,mayHaveSent:true,submissionIntentAt:stamp,platformFeedback:{message:'Your post was sent',observedAt:stamp},candidateUrls:[],publicVerified:false}});}});
const pending=service.create({platform:'x',content:'offline evidence propagation'});service.start(pending.id,'publish',undefined,undefined,'default');await new Promise(r=>setImmediate(r));const receipt=service.get(pending.id);assert.equal(receipt.state,'unknown');assert.equal(receipt.evidence.submitted,true);assert.equal(receipt.evidence.publicVerified,false);assert.match(receipt.note,/已收到平台发送提示/);assert.throws(()=>service.start(pending.id,'publish',undefined,undefined,'default'),/核对|重跑/);
db.exec('CREATE TABLE logs(ts TEXT,episode_id TEXT,platform TEXT,action TEXT,result TEXT)');const beforeOps=JSON.stringify(receipt.operations);
const proof={ok:true,platform:'x',account:'Example',url:card.url,checkedAt:new Date().toISOString(),publicVerified:true};assert.throws(()=>writePreparationLink(db,pending.id,{...proof,account:'Other'}),/账号不符|账户不一致/);assert.equal(service.get(pending.id).state,'unknown');
writePreparationLink(db,pending.id,proof);const reconciled=service.get(pending.id);assert.equal(reconciled.state,'published');assert.equal(reconciled.evidence.publicVerified,true);assert.equal(JSON.stringify(reconciled.operations),beforeOps);assert.equal(reconciled.readOnlyVerifications[0].priorState,'unknown');assert.match(reconciled.readOnlyVerifications[0].priorError,/公开结果/);assert.match(reconciled.note,/本系统已提交X/);assert.equal(reconciled.error,undefined);db.close();
console.log('PUBLICATION PROOF PASS: toast link and no-link profile fallback; exact author/full text/media/time; old/reply/wrong/ambiguous/deleted rejection; intent and feedback persist; actual editor single click; separate read-only target; cleanup failure does not erase verified proof. Offline only.');
