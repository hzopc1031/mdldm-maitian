// Offline source/IPC/SQLite/UI guards. No browser, network or real credentials.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createXLoginNoticeObserver,xFormErrorLocations,cleanLoginNotice,saveXLoginNotice,loginNoticeKey} from '../src/x-login-notice.mjs';
import {launchL1} from '../src/l1-web.mjs';
import {EventEmitter} from 'node:events';

// Minifier names and line offsets vary; only the verified error-map guard matches.
const fixture='// isolated fixture\nfunction submit(){let result=read(),next=result.action(`next`),failures=result.strDict(`errors`),pairs=Object.entries(failures??{});if(pairs.length>0){let hint=failures?.message;render(hint)}}';
const points=xFormErrorLocations(fixture,'testBinding');assert.equal(points.length,1);assert.equal(points[0].lineNumber,1);
assert.equal(xFormErrorLocations('var errors = authResponse.body','testBinding').length,0);
const messages=[],context={failures:{code:'抱歉，目前不允许你登录。'},location:{origin:'https://x.com',pathname:'/i/jf/onboarding/web'},testBinding:v=>messages.push(JSON.parse(v)),document:new Proxy({},{get(){assert.fail('Never read DOM/input in decoded observer');}})};
assert.equal(vm.runInNewContext(points[0].condition,context),false);assert.equal(messages[0].message,context.failures.code);
context.location.pathname='/home';vm.runInNewContext(points[0].condition,context);assert.equal(messages.length,1);
context.location.pathname='/i/flow/login';context.failures={token:'private',password:'Incorrect password'};vm.runInNewContext(points[0].condition,context);assert.equal(messages.at(-1).message,'Incorrect password');assert.ok(!JSON.stringify(messages).includes('private'));
assert.ok(!cleanLoginNotice('password=secret Cookie: private token=abc https://x.test/?token=abc user@example.test 12345678').includes('secret'));assert.ok(!cleanLoginNotice('user@example.test 12345678').includes('@'));assert.equal(cleanLoginNotice({}),null);
const commands=[],notices=[];let binding;
const observer=createXLoginNoticeObserver({onNotice:n=>notices.push(n),send:async(method,p={})=>{commands.push({method,p});if(method==='Runtime.addBinding')binding=p.name;if(method==='Debugger.getScriptSource')return {scriptSource:fixture};if(method==='Debugger.setBreakpoint'){assert.ok(p.condition.endsWith(')'));return {breakpointId:'fixture-breakpoint'};}return {};}});
await observer.start();observer.event('Debugger.scriptParsed',{scriptId:'evil',url:'https://evil.test/code.js'});assert.ok(!commands.some(c=>c.method==='Debugger.getScriptSource'));
observer.event('Debugger.scriptParsed',{scriptId:'public',url:'https://abs.twimg.com/x-web/assets/form.js'});await new Promise(r=>setImmediate(r));
const payload=JSON.stringify({path:'/i/jf/onboarding/web',message:'抱歉，目前不允许你登录。'});
observer.event('Runtime.bindingCalled',{name:'wrong',payload});observer.event('Runtime.bindingCalled',{name:binding,payload});observer.event('Runtime.bindingCalled',{name:binding,payload});
observer.event('Runtime.bindingCalled',{name:binding,payload:JSON.stringify({path:'/home',message:'wrong scope'})});assert.deepEqual(notices,['抱歉，目前不允许你登录。']);
await observer.stop();assert.ok(commands.some(c=>c.method==='Debugger.removeBreakpoint'));assert.ok(!commands.some(c=>/getResponseBody|Input\.|Page.navigate|evaluateOnCallFrame/.test(c.method)));

const child=new EventEmitter();child.stdout=new EventEmitter();child.stderr=new EventEmitter();const saved=[];
const record=launchL1({type:'login',platform:'x',accountId:'x-aaaaaaaaaaaaaaaaaaaaaaaa'},{root:'fixture',spawnChild:()=>child,save:r=>saved.push(r)});
child.emit('message',{type:'l1:progress',stage:'login_notice',message:'抱歉，目前不允许你登录。'});assert.equal(record.loginNotice.message,notices[0]);assert.equal(record.done,false);assert.equal(record.progress.stage,'starting');child.emit('close',1);assert.equal(record.loginNotice.message,notices[0]);assert.equal(record.ok,false);
const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT)');
assert.ok(saveXLoginNotice(db,'x-aaaaaaaaaaaaaaaaaaaaaaaa',record.loginNotice));assert.equal(db.prepare('SELECT value FROM meta WHERE key=?').get(loginNoticeKey('default')),undefined);assert.equal(saveXLoginNotice(db,'default',{message:'bad date'}),false);db.close();

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scope=vm.createContext({esc,when:t=>t,document:{addEventListener(){}}});vm.runInContext(fs.readFileSync(new URL('../src/web/x-accounts-ui.js',import.meta.url),'utf8'),scope);
const html=scope.xLoginNoticeHTML({...record.loginNotice,message:'<script>not executable</script>'},record,'logged_out');assert.match(html,/role="alert"/);assert.ok(!html.includes('<script>'));assert.match(scope.xLoginNoticeHTML(record.loginNotice,{startedAt:'later'},'logged_out'),/此前登录/);
console.log('LOGIN NOTICE PASS: dynamic public-source matching, always-false condition, login-origin/path guard, no credential/network body/input reads, sanitized IPC/dedup, same-account persistence, history labels and escaped visible alert. Offline fixtures only.');
