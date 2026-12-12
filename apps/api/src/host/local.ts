import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import path from 'node:path';
import type { Api } from '../core/handler.js';
import { isHandledPath, lowerCaseHeaders, runApi } from './protocol.js';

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

async function readBody(req: IncomingMessage): Promise<string | undefined> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8') || undefined;
}

/**
 * Node `http` host: wraps the API core, answers `GET /healthz`, and serves the built web app when
 * `staticDir` exists. The `container` host is this same server, run as the container's process.
 */
export function startLocalServer(opts: {
  api: Api;
  port: number;
  staticDir?: string;
  /** Interface to listen on. Default: all of them. */
  host?: string;
}): Promise<Server> {
  const { api, port, staticDir, host } = opts;
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/healthz') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end('{"status":"ok"}');
      return;
    }
    if (isHandledPath(api, url.pathname)) {
      const request = {
        method: req.method ?? 'GET',
        path: url.pathname,
        headers: lowerCaseHeaders(Object.entries(req.headers)),
        body: await readBody(req),
      };
      const out = await runApi(api, request, { live: true });
      res.writeHead(out.status, out.headers);
      if (!out.stream) {
        res.end(out.body);
        return;
      }
      // Stop asking the AI service if the person closes the panel or the tab.
      const gone = new AbortController();
      res.on('close', () => gone.abort());
      await out.stream((chunk) => res.write(chunk), gone.signal);
      res.end();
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
  return new Promise((resolve) =>
    host
      ? server.listen(port, host, () => resolve(server))
      : server.listen(port, () => resolve(server)),
  );
}
