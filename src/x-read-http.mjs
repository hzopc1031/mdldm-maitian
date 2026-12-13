import fs from 'node:fs';
import path from 'node:path';
import { localRequestAllowed } from './web-auth.mjs';
import { xAccountConfig } from './x-accounts.mjs';
import { redactL1 } from './l1-web.mjs';
import { normalizeXReadInput, readX, xReadAccountId, xReadError, xReadLimits, xReadSources } from './x-read.mjs';

const prefix = '/api/x-read/';
const endpoints = { contract: 'GET', 'post-replies': 'POST', feed: 'POST', metrics: 'POST', profiles: 'POST' };
const busyError = () => xReadError('BUSY', '麦田正在运行发布、评论、登录或采集操作', 409);

export function createXReadHttp({ config, db, home, accounts, isBusy, send, secrets = [], read = readX }) {
  let active = false;
  const choices = () => accounts().filter(a => xReadAccountId.test(a.id));
  const lock = path.join(home, 'drive-x-queue', 'send.lock');
  async function handle(req, res, url) {
    if (!localRequestAllowed(req) || req.headers.origin !== `http://127.0.0.1:${req.socket.localPort}`) {
      return send(res, 403, { code: 'LOCAL_ONLY', error: 'X 只读接口须带本机同源 Origin', needsAttention: false });
    }
    const op = url.pathname.slice(prefix.length);
    if (!Object.hasOwn(endpoints, op)) return send(res, 404, { code: 'NOT_FOUND', error: '未知 X 只读接口', needsAttention: false });
    if (req.method !== endpoints[op]) return send(res, 405, { code: 'METHOD_NOT_ALLOWED', error: '请求方法不符', needsAttention: false });
    if (op === 'contract') {
      return send(res, 200, { version: 1, readOnly: true, accountIdRequired: true, accounts: choices(), limits: xReadLimits,
        endpoints: Object.fromEntries(Object.entries(endpoints).map(([key, method]) => [key, { method, path: prefix + key }])),
        feedSources: xReadSources });
    }
    try {
      if (active || isBusy()) throw busyError();
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
        throw xReadError('INVALID_INPUT', '须发送 JSON 请求', 415);
      }
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 24_576) throw xReadError('TOO_LARGE', '请求内容过长', 413);
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { throw xReadError('INVALID_INPUT', '请求 JSON 无效'); }
      return send(res, 200, await execute(op, body));
    } catch (error) {
      return send(res, error.status ?? 400, { code: error.code ?? 'INVALID_INPUT',
        error: redactL1(error.message, secrets), needsAttention: error.needsAttention === true });
    }
  }

  // The topic board and the public reader must share the very same account checks and lock.
  async function execute(op, body, options) {
    let ownedLock = false;
    let ownsOperation = false;
    try {
      const input = normalizeXReadInput(op, body);
      const selected = choices().find(a => a.id === input.accountId);
      if (!selected) throw xReadError('X_ACCOUNT_LOGIN_REQUIRED', '所选独立 X 账号未确认登录', 409, true);
      if (op === 'post-replies' && input.postUrls.some(post => post.handle !== selected.handle.toLowerCase())) {
        throw xReadError('X_NOT_OWN_POST', '读取回复须提供所选账号发布的原帖', 422);
      }
      const scoped = xAccountConfig(config, input.accountId, db);
      if (scoped.l1?.x?.browserExecution === false) throw xReadError('X_BROWSER_DISABLED', '此 X 槽位的浏览器执行已停用', 409, true);
      if (active || isBusy()) throw busyError();
      if (options?.automatic && (scoped._sharedXRoute || fs.existsSync(path.join(home,'x-replies','run.lock'))))
        throw busyError();
      try {
        fs.writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
        ownedLock = true;
      } catch (error) {
        if (error.code === 'EEXIST') throw busyError();
        if (options?.automatic || error.code !== 'ENOENT') throw xReadError('X_LOCK_UNAVAILABLE', '无法取得 X 浏览器互斥锁', 503, true);
      }
      active = ownsOperation = true;
      const result = await read(op, input, scoped, selected.handle, options);
      return { ok: true, accountId: selected.id, handle: selected.handle, ...result };
    } finally {
      if (ownedLock) {
        try { if (fs.readFileSync(lock, 'utf8') === String(process.pid)) fs.unlinkSync(lock); } catch { /* an absent lock is already released */ }
      }
      if (ownsOperation) active = false;
    }
  }
  return { handle, busy: () => active, collect: (body,{automatic=false}={}) =>
    execute(body.postUrls ? 'metrics' : 'feed', body, { topicCards: true, automatic }) };
}
