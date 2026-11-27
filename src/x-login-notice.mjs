// Mirror X's already-decoded form errors. Never inspect auth bodies or inputs.
import {randomBytes} from 'node:crypto';

export function cleanLoginNotice(value){
 if(typeof value!=='string'||value.length>4000)return null;
 const text=value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'')
  .replace(/https?:\/\/[^\s<>"']+/gi,'[链接]')
  .replace(/\b(?:authorization|cookie|set-cookie|password|token|secret)\s*[:=]\s*[^\s,;]+/gi,'[凭据已隐藏]')
  .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[邮箱]')
  .replace(/[A-Za-z0-9_=-]{32,}/g,'[标识已隐藏]').replace(/\d{6,}/g,'[号码]').trim().slice(0,500);
 return text||null;
}
export function loginNoticeKey(id){
 if(id!=='default'&&!/^x-[a-f0-9]{24}$/.test(id))throw Error('Invalid X account');
 return `l1:login-notice:x:${id}`;
}
export function saveXLoginNotice(db,id,notice){
 const message=cleanLoginNotice(notice?.message);
 if(!message||!Number.isFinite(Date.parse(notice.observedAt))||!Number.isFinite(Date.parse(notice.attemptStartedAt)))return false;
 const value={platform:'x',message,observedAt:notice.observedAt,attemptStartedAt:notice.attemptStartedAt,basis:notice.basis==='diagnostic_verified'?'diagnostic_verified':'platform_feedback'};
 db.prepare('INSERT OR REPLACE INTO meta (key,value) VALUES (?,?)').run(loginNoticeKey(id),JSON.stringify(value));return true;
}
// The returned condition is always false: no pause, click, navigation or form change.
function mirrorDecodedError(errors,binding){
 try{
  if(location.origin!=='https://x.com'||!/^\/i\/(?:jf\/onboarding|flow\/login)(?:\/|$)/.test(location.pathname))return false;
  for(const key of Object.keys(errors||{}).slice(0,10)){
   if(!/^(?:code|message|username|password|identifier|text|email|phone_number|r-[a-z0-9_-]{1,30})$/i.test(key))continue;
   const value=errors[key];if(typeof value!=='string'||value.length>2000)continue;
   const message=value.replace(/https?:\/\/[^\s<>"']+/gi,'[链接]').replace(/\b(?:authorization|cookie|set-cookie|password|token|secret)\s*[:=]\s*[^\s,;]+/gi,'[凭据已隐藏]').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[邮箱]').replace(/[A-Za-z0-9_=-]{32,}/g,'[标识已隐藏]').replace(/\d{6,}/g,'[号码]').trim().slice(0,500);
   if(message)globalThis[binding](JSON.stringify({message,path:location.pathname}));
  }
 }catch{}
 return false;
}
export function xFormErrorLocations(source,binding){
 if(typeof source!=='string'||source.length>4000000)return [];
 const out=[],pattern=/([A-Za-z_$][\w$]*)=[A-Za-z_$][\w$]*\.strDict\(([`"'])errors\2\),([A-Za-z_$][\w$]*)=Object\.entries\(\1\?\?\{\}\);if\(\3\.length>0\)\{/g;
 for(const m of source.matchAll(pattern)){
  const offset=m.index+m[0].length,prefix=source.slice(0,offset);
  out.push({lineNumber:prefix.split('\n').length-1,columnNumber:offset-prefix.lastIndexOf('\n')-1,condition:`(${mirrorDecodedError.toString()})(${m[1]},${JSON.stringify(binding)})`});
 }
 return out;
}
export function createXLoginNoticeObserver({send,onNotice}){
 const binding='__maitianXNotice_'+randomBytes(6).toString('hex'),seen=new Set(),ids=[],jobs=new Set();let active=true,last='';
 const work=promise=>{jobs.add(promise);promise.catch(()=>{}).finally(()=>jobs.delete(promise));};
 return {
  async start(){await send('Runtime.addBinding',{name:binding});await send('Runtime.enable');await send('Debugger.enable');},
  event(method,p){
   if(!active)return;
   if(method==='Runtime.bindingCalled'&&p.name===binding&&typeof p.payload==='string'&&p.payload.length<=4096){
    try{const n=JSON.parse(p.payload);if(Object.keys(n).some(k=>!['message','path'].includes(k))||!/^\/i\/(?:jf\/onboarding|flow\/login)(?:\/|$)/.test(n.path))return;
     const message=cleanLoginNotice(n.message);if(message&&message!==last){last=message;onNotice(message);}
    }catch{}return;
   }
   if(method!=='Debugger.scriptParsed'||seen.has(p.scriptId))return;
   let u;try{u=new URL(p.url);}catch{return;}
   if(u.origin!=='https://abs.twimg.com'||!u.pathname.startsWith('/x-web/')||!u.pathname.endsWith('.js')||u.search||seen.size>=80)return;
   seen.add(p.scriptId);
   work((async()=>{const r=await send('Debugger.getScriptSource',{scriptId:p.scriptId});if(!active)return;
    for(const point of xFormErrorLocations(r.scriptSource,binding)){
     if(!active)break;
     const b=await send('Debugger.setBreakpoint',{location:{scriptId:p.scriptId,lineNumber:point.lineNumber,columnNumber:point.columnNumber},condition:point.condition});ids.push(b.breakpointId);
    }
   })());
  },
  async stop(){active=false;await Promise.allSettled([...jobs]);await Promise.allSettled(ids.map(breakpointId=>send('Debugger.removeBreakpoint',{breakpointId})));await send('Runtime.removeBinding',{name:binding}).catch(()=>{});await send('Debugger.disable').catch(()=>{});}
 };
}
