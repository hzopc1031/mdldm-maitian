import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomBytes} from 'node:crypto';
import {createViewer} from '../src/remote-view/service.mjs';

process.umask(0o077);
const home=process.env.MAITIAN_VIEW_HOME||path.join(os.homedir(),'Library','Application Support','MaitianViewer');
const file=path.join(home,'viewer.key');
fs.mkdirSync(home,{recursive:true,mode:0o700});
if(process.argv[2]==='--init'){
  if(!fs.existsSync(file))fs.writeFileSync(file,randomBytes(24).toString('base64url')+'\n',{mode:0o600,flag:'wx'});
  process.exit(0);
}
const info=fs.lstatSync(file);
if(!info.isFile()||(info.mode&0o077)!==0||info.uid!==process.getuid())throw Error('请检查只读看板密钥的文件权限');
const publicOrigin=process.env.MAITIAN_VIEW_ORIGIN||'';
const service=createViewer({secret:fs.readFileSync(file,'utf8').trim(),publicOrigin});
service.listen(18796,'127.0.0.1');
process.once('SIGTERM',()=>service.close());
