// One local workflow owns the browser lifecycle. The worker only borrows the verified instance.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { randomUUID, createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { verifyXhsChromeOwner, xhsTabKind } from './xhs-tab-lifecycle.mjs';

const binary = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const fingerprint = endpoint => createHash('sha256').update(endpoint).digest('hex');

function portFree(port) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', e => e.code === 'EADDRINUSE' ? resolve(false) : reject(e));
    probe.listen({ host: '127.0.0.1', port, exclusive: true }, () => probe.close(() => resolve(true)));
  });
}

function validateProfile(profile) {
  const dir = path.resolve(profile);
  if (process.platform !== 'darwin' || profile !== dir ||
      !/^chrome-profile(?:-xhs)?$/.test(path.basename(dir)) ||
      !fs.statSync(dir).isDirectory() || fs.realpathSync(dir) !== dir ||
      /\/Library\/Application Support\/Google\/Chrome(?:\/|$)/i.test(dir)) {
    throw Error('小红书必须使用现有独立 Chrome 目录');
  }
}

// Query targets and ask the same verified browser to quit normally. Never kill by name/port.
async function quitIfIdle(endpoint, verify) {
  const socket = new WebSocket(endpoint);
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('专用 Chrome 退出超时')), 4000);
      let requested = false;
      const finish = (value, error) => {
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(value);
      };
      socket.onerror = () => finish(false, Error('无法连接小红书专用 Chrome'));
      socket.onclose = () => finish(requested);
      socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'Target.getTargets' }));
      socket.onmessage = event => {
        try {
          const { id, result, error } = JSON.parse(event.data);
          if (error) throw Error('小红书浏览器未确认收尾操作');
          if (id === 1) {
            // Cold starts open no tabs. Keep login, drafts and
            // every foreign tab, even if one of them happens to be about:blank.
            if (result.targetInfos.some(t => ['page', 'webview'].includes(t.type))) {
              return finish(false);
            }
            verify();
            requested = true;
            socket.send(JSON.stringify({ id: 2, method: 'Browser.close' }));
          } else if (id === 2) finish(true);
        } catch (error) { finish(false, error); }
      };
    });
  } finally { socket.close(); }
}

export function createXhsBrowser(profile, workspace, { port = 9333 } = {}) {
  const base = 'http://127.0.0.1:' + port;
  const file = path.join(workspace, 'browser-owner.json');
  const get = async route => {
    const response = await fetch(base + route, { redirect: 'error', signal: AbortSignal.timeout(1800) });
    if (!response.ok) throw Error('无法读取小红书专用 Chrome 状态');
    return response.json();
  };
  const owner = () => verifyXhsChromeOwner(profile, port);
  const check = pid => {
    if (owner() !== pid) throw Error('小红书专用 Chrome 进程已变化');
  };
  async function identify(pid) {
    check(pid);
    const { webSocketDebuggerUrl: endpoint } = await get('/json/version');
    if (!endpoint?.startsWith('ws://127.0.0.1:' + port + '/devtools/browser/') ||
        !/^[a-f0-9-]+$/i.test(endpoint.split('/devtools/browser/')[1])) {
      throw Error('小红书专用 Chrome 地址不符');
    }
    return { pid, endpoint };
  }
  async function acquire({ editor = false } = {}) {
    validateProfile(profile);
    if (!(await portFree(port))) return identify(owner());
    if (editor) throw Error('预览窗口已关闭，请沿原稿重新预览后再提交');
    const child = spawn(binary, ['--user-data-dir=' + profile, '--remote-debugging-port=' + port,
      '--remote-debugging-address=127.0.0.1', '--no-first-run', '--no-default-browser-check',
      '--disable-background-mode', '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
      '--window-size=1500,1000', '--no-startup-window'], { detached: true, stdio: 'ignore' });
    let failed;
    child.once('error', error => { failed = error; });
    child.unref();
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      await wait(150);
      if (failed || child.exitCode !== null || child.signalCode) throw Error('启动小红书专用 Chrome 失败，请核对资料目录');
      if (await portFree(port)) continue;
      // The listener can be visible slightly before /json/version responds.
      let session;
      try { session = await identify(child.pid); }
      catch (error) {
        if (Date.now() >= deadline || child.exitCode !== null) throw error;
        continue;
      }
      // A preview can outlive the service process. Only reclaim this specific browser instance.
      const proof = { pid: child.pid, fingerprint: fingerprint(session.endpoint) };
      const temp = file + '.' + randomUUID();
      fs.writeFileSync(temp, JSON.stringify(proof), { mode: 0o600, flag: 'wx' });
      fs.renameSync(temp, file);
      return session;
    }
    throw Error('小红书专用 Chrome 启动超时，请核对原窗口');
  }

  async function requireEditor(taskRoot) {
    const session = await acquire({ editor: true });
    const { editorTargetId } = JSON.parse(fs.readFileSync(path.join(taskRoot, 'state.json'), 'utf8'));
    const tabs = await get('/json/list');
    if (!tabs.some(t => t.type === 'page' && t.id === editorTargetId && xhsTabKind(t.url) === 'editor')) {
      throw Error('原编辑页已关闭，请沿原稿重新预览后再提交');
    }
    return session;
  }

  async function release(session) {
    try {
      if (!session || !fs.existsSync(file)) return false;
      const { pid, fingerprint: saved } = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (pid !== session.pid || saved !== fingerprint(session.endpoint)) return false;
      check(pid);
      if (!await quitIfIdle(session.endpoint, () => check(pid))) return false;
      for (let i = 0; i < 40; i++) {
        await wait(100);
        if (await portFree(port)) {
          fs.unlinkSync(file);
          return true;
        }
      }
      throw Error('退出后专用浏览器端口仍被占用');
    } catch (error) {
      // Do not change a publish receipt or retry submission because cleanup failed.
      console.warn('[xhs/浏览器] 未确认退出：' + error.message);
      return false;
    }
  }
  return { acquire, requireEditor, release, check };
}
