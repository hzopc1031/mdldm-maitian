import assert from 'node:assert/strict';
import {run,validate} from './x-agent-draft.mjs';
const input={topics:['甲','乙','丙'],pick:2,reason:'理由',content:'正文',account:'@demo',column:'AI实战详解',sessionId:'fixture-1'};
for(const change of [{topics:['甲','甲','丙']},{topics:['甲','乙']},{pick:4},{account:''},{mode:'publish'}]) assert.throws(()=>validate({...input,...change}));
assert.throws(()=>validate({...input,content:'测'.repeat(141)}),/280/);
assert.doesNotThrow(()=>validate({...input,content:'测'.repeat(140)}));
const contract={version:4,fillModes:['draft','publish'],xPublishAccounts:[{handle:'demo',id:'x-demo'}],columns:[{name:input.column}]};
function mock({terminal='draft_saved',evidence={savedAsDraft:true,submitted:false},checkState='prepared',target='x-demo',createError}={}) {
  const calls=[]; const timeline=[];
  const req=async(path,body)=>{
    calls.push([path,body]); timeline.push(body?.type??path);
    if(path.endsWith('/contract')) return contract;
    if(body?.type==='create') {if(createError)throw Error(createError);return {post:{id:'post-1'}};}
    if(body?.type==='check')return {validation:{ok:true},post:{accountId:target,editions:{x:{state:checkState}}}};
    if(body?.type==='fill')return {post:{editions:{x:{state:'running'}}}};
    return {post:{editions:{x:{state:terminal,record:{evidence}}}}};
  };
  return {calls,timeline,opts:{req,report:()=>timeline.push('report'),reserve:async()=>timeline.push('reserve'),remember:async()=>{},sleep:async()=>{}}};
}
let m=mock(); assert.equal((await run(input,m.opts)).writes,0); assert.deepEqual(m.timeline,['report','/api/prep/contract']);
m=mock(); assert.deepEqual(await run(input,{...m.opts,send:true}),{id:'post-1',state:'draft_saved',account:'@demo',topic:'乙',mode:'draft',submitted:false}); assert.deepEqual(m.timeline,['report','/api/prep/contract','reserve','create','check','fill','/api/prep/posts/record?id=post-1']);
assert.deepEqual(m.calls.find(([,b])=>b?.type==='fill')[1],{type:'fill',id:'post-1',platform:'x',mode:'draft',accountId:'x-demo',actor:{runtime:'other',name:'Egg Agent',sessionId:'fixture-1',basis:'declared'}});
m=mock(); await assert.rejects(run({...input,account:'another'},{...m.opts,send:true}),/账号/); assert.equal(m.calls.length,1);
m=mock({target:'another'}); await assert.rejects(run(input,{...m.opts,send:true}),/未存草稿/); assert.equal(m.calls.some(([,b])=>b?.type==='fill'),false);
m=mock({checkState:'check_failed'}); await assert.rejects(run(input,{...m.opts,send:true}),/未存草稿/); assert.equal(m.calls.some(([,b])=>b?.type==='fill'),false);
m=mock({terminal:'unknown'}); await assert.rejects(run(input,{...m.opts,send:true}),/原稿 ID：post-1/); assert.equal(m.calls.filter(([,b])=>b?.type==='fill').length,1);
m=mock({terminal:'published'}); await assert.rejects(run(input,{...m.opts,send:true}),/published/);
m=mock({evidence:{savedAsDraft:true,submitted:true}}); await assert.rejects(run(input,{...m.opts,send:true}),/未发布证明/);
m=mock({createError:'timeout'}); await assert.rejects(run(input,{...m.opts,send:true}),/查找麦田备注/);
m=mock(); await assert.rejects(run(input,{...m.opts,send:true,reserve:async()=>{throw Error('已有记录');}}),/已有记录/); assert.equal(m.calls.length,1);
console.log('x-agent-draft 自测通过');
