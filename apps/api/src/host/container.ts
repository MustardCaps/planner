import type { Server } from 'node:http';
import type { Api } from '../core/handler.js';
import { startLocalServer } from './local.js';

/** Stops taking new requests, lets running ones finish, then exits. Containers get SIGTERM on every deploy. */
export function shutDownOnSignal(
  server: Server,
  exit: (code: number) => void = process.exit,
  graceMs = 10_000,
): (signal: string) => void {
  let closing = false;
  const stop = (signal: string) => {
    if (closing) return;
    closing = true;
    console.log(`${signal} received: finishing requests, then stopping`);
    setTimeout(() => exit(1), graceMs).unref(); // never hang a deploy
    server.close(() => exit(0));
    server.closeIdleConnections();
  };
  return stop;
}

/** `container` host: the local server on all interfaces, with `/healthz` and a clean shutdown. */
export async function startContainerServer(opts: { api: Api; port: number; staticDir?: string }) {
  const server = await startLocalServer({ ...opts, host: '0.0.0.0' });
  const stop = shutDownOnSignal(server);
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
  return server;
}
