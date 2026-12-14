"""Check the dedicated HTTPS gateway with a public host different from the local address."""
from pathlib import Path
import os
import socket
import ssl
import subprocess
import tempfile
import time

site = '192.0.2.1'  # Documentation-only address. All test connections use loopback.
root = Path(__file__).resolve().parent
caddy = os.environ.get('CADDY', 'caddy')
source = (root / 'maitian-view.Caddyfile').read_text(encoding='utf-8')


def port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def probe(listener, ctx, send_name):
    # Use the verified test CA in both cases and check the IP SAN explicitly when
    # no server name is supplied. The first connection may race listener startup.
    with socket.create_connection(('127.0.0.1', listener), timeout=3) as conn:
        with ctx.wrap_socket(conn, server_hostname=site if send_name else None) as client:
            names = client.getpeercert().get('subjectAltName', ())
            if ('IP Address', site) not in names:
                raise RuntimeError('Wrong IP certificate')
            client.sendall(f'GET / HTTP/1.0\r\nHost: {site}:{listener}\r\n\r\n'.encode())
            status = client.makefile('rb').readline()
            if b' 204 ' not in status:
                raise RuntimeError('Unexpected gateway status')


with tempfile.TemporaryDirectory() as directory:
    wd = Path(directory)
    cert = wd / 'test.pem'
    key = wd / 'key.pem'
    env = dict(os.environ, MAITIAN_VIEW_HOST=site, XDG_DATA_HOME=str(wd / 'data'),
               XDG_CONFIG_HOME=str(wd / 'config'))
    subprocess.run([caddy, 'adapt', '--config', str(root / 'maitian-view.Caddyfile'),
                    '--adapter', 'caddyfile'], check=True, stdout=subprocess.DEVNULL, env=env)
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1',
                    '-noenc', '-keyout', str(key), '-out', str(cert), '-days', '1', '-subj', '/CN='+site,
                    '-addext', 'subjectAltName=IP:'+site], check=True, stdout=subprocess.DEVNULL)
    listener = port()
    tag = 'https://{$MAITIAN_VIEW_HOST} {'
    before, sep, _ = source.partition(tag)
    if not sep:
        raise RuntimeError('Expected explicit IP gateway site')
    config = before.replace('auto_https disable_redirects', 'auto_https off')
    # Reuse the gateway TLS selection rules. No ACME, upstream, or public listener.
    config += (f'https://{site}:{listener} {{\n\tbind 127.0.0.1\n'
               f'\ttls "{cert}" "{key}"\n\trespond 204\n}}\n')
    (wd / 'Caddyfile').write_text(config, encoding='utf-8')
    ctx = ssl.create_default_context(cafile=str(cert))
    ctx.check_hostname = False  # Check the actual IP SAN in probe(), even without SNI.
    proc = subprocess.Popen([caddy, 'run', '--config', str(wd / 'Caddyfile')], cwd=wd, env=env,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        deadline = time.monotonic() + 6
        while True:
            try:
                probe(listener, ctx, False)
                break
            except ConnectionRefusedError:
                if proc.poll() is not None or time.monotonic() >= deadline:
                    raise
                time.sleep(.1)
        probe(listener, ctx, True)
        # Some TLS clients send a literal IP in SNI, unlike Python's default client.
        subprocess.run(['openssl', 's_client', '-connect', f'127.0.0.1:{listener}', '-servername', site,
                        '-verify_ip', site, '-verify_return_error', '-CAfile', str(cert)],
                       check=True, input=b'', stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        print('GATEWAY PASS: trusted IP SAN, no SNI and explicit IP SNI, dedicated loopback listener')
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
