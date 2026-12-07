import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import path from 'node:path';
import type { Api } from '../core/handler.js';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return Symbol.for('invalid-json');
  }
}

/** Node `http` host: wraps the API core, and serves the built web app when `staticDir` exists. */
export function startLocalServer(opts: {
  api: Api;
  port: number;
  staticDir?: string;
}): Promise<Server> {
  const { api, port, staticDir } = opts;
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const headers: Record<string, string | undefined> = {};
      for (const [k, v] of Object.entries(req.headers))
        headers[k.toLowerCase()] = Array.isArray(v) ? v.join(',') : v;
      const body = await readBody(req);
      if (typeof body === 'symbol') {
        res
          .writeHead(400, { 'content-type': 'application/json' })
          .end(JSON.stringify({ error: 'Body is not valid JSON' }));
        return;
      }
      const user = await api.authenticate(headers).catch(() => null);
      const out = await api.handle({
        method: req.method ?? 'GET',
        path: url.pathname.slice('/api'.length) || '/',
        user,
        body,
        headers,
      });
      res.writeHead(out.status, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        ...out.headers,
      });
      res.end(out.body === null ? undefined : JSON.stringify(out.body));
      return;
    }
    if (staticDir) {
      const root = path.resolve(staticDir);
      let file = path.join(root, decodeURIComponent(url.pathname));
      if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory())
        file = path.join(root, 'index.html');
      if (existsSync(file)) {
        res.writeHead(200, {
          'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        });
        res.end(readFileSync(file));
        return;
      }
    }
    res
      .writeHead(404, { 'content-type': 'application/json' })
      .end(JSON.stringify({ error: 'Not found' }));
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}
