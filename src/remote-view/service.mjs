import http from 'node:http';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import fs from 'node:fs';
import {createReader} from './data.mjs';

const digest=value=>createHash('sha256').update(value).digest();
const headers={
  'Cache-Control':'no-store, private',
  'X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self'",
  'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Resource-Policy':'same-origin'
};
const assets=new Map([['/','index.html','text/html'],['/view.css','view.css','text/css'],['/view.js','view.js','text/javascript']]
  .map(([path,file,type])=>[path,{type,body:fs.readFileSync(new URL(file,import.meta.url))}]));

export function createViewer({secret,publicOrigin='',read=createReader(),clock=Date.now}){
  // The secret is randomly generated, never derived from a platform password.
  if(!/^[\w-]{32,96}$/.test(secret))throw Error('invalid viewer credential');
  if(publicOrigin){
    const u=new URL(publicOrigin);
    if(u.protocol!=='https:'||u.origin!==publicOrigin)throw Error('invalid viewer origin');
  }
  const expected=digest(secret),sessions=new Map(),failures=new Map();
  async function handle(req,res){
    const reply=(status,value,type='application/json')=>{
      res.writeHead(status,{...headers,'Content-Type':type+'; charset=utf-8'});
      res.end(type==='application/json'?JSON.stringify(value):value);
    };
    const deny=code=>reply(code,{error:code});
    const local='http://127.0.0.1:'+req.socket.localPort;
    const gateway=!!publicOrigin&&req.headers.host===new URL(publicOrigin).host;
    const origin=gateway?publicOrigin:local;
    if(req.headers.host!==new URL(origin).host||req.socket.remoteAddress!=='127.0.0.1')return deny(403);
    if(gateway&&req.headers['x-forwarded-proto']!=='https')return deny(403);
    if(req.headers.origin&&req.headers.origin!==origin)return deny(403);
    if(req.headers['sec-fetch-site']==='cross-site'&&req.url!=='/')return deny(403);
    if(req.method==='GET'&&assets.has(req.url)){
      const {type,body}=assets.get(req.url);return reply(200,body,type);
    }
    const login=req.url==='/session'&&req.method==='POST';
    const logout=req.url==='/logout'&&req.method==='POST';
    const board=req.method==='GET'&&/^\/view(?:\?account=[A-Za-z0-9_]{1,15})?$/.test(req.url);
    if(!login&&!logout&&!board)return deny(404);
    if((login||logout)&&req.headers.origin!==origin)return deny(403);
    const now=clock();
    for(const [key,item] of sessions)if(item.until<=now||item.active+30*60000<=now)sessions.delete(key);
    for(const [key,item] of failures)if(item.until<=now)failures.delete(key);
    if(login){
      if(req.headers['content-type']!=='application/json')return deny(415);
      const ip=gateway?(req.headers['x-real-ip']||'remote').slice(0,64):'local';
      const tries=failures.get(ip)??{n:0,until:now+5*60000};
      if(tries.n>=8||failures.size>=2048)return deny(429);
      const chunks=[];let bytes=0;
      for await(const chunk of req){
        bytes+=chunk.length;
        if(bytes>512)return deny(413);
        chunks.push(chunk);
      }
      let data;
      try{data=JSON.parse(Buffer.concat(chunks).toString());}catch{return deny(400);}
      if(typeof data?.key!=='string'||!timingSafeEqual(expected,digest(data.key))){
        tries.n++;failures.set(ip,tries);return deny(401);
      }
      failures.delete(ip);
      const token=randomBytes(32).toString('base64url');
      if(sessions.size>=24)sessions.delete(sessions.keys().next().value);
      sessions.set(token,{origin,active:now,until:now+8*3600000});
      return reply(200,{token});
    }
    const token=req.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1];
    const session=sessions.get(token);
    if(!session||session.origin!==origin)return deny(401);
    if(logout){sessions.delete(token);return reply(200,{ok:true});}
    session.active=now;
    try{
      const data=await read(new URL(req.url,origin).searchParams.get('account')||'');
      return reply(200,data);
    }catch{return deny(503);}
  }
  return http.createServer({requestTimeout:12000,headersTimeout:10000,maxHeaderSize:8192},(req,res)=>{
    void handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500,headers);res.end();});
  });
}
