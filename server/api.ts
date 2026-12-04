import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import type { Data, Match, Player, Settings } from '../src/lib/types';
import { openDb, type Db } from './db.ts';

// ---- Auto-scoring relay (Server-Sent Events) ----
//
// The camera detector POSTs a proposed dart to /api/detect. We don't touch the
// match here -- the browser stays the single writer. We just fan the event out
// over /api/events to every open app tab, which decides whether to auto-add it
// or ask for a one-tap confirm. Keeps the detector a dumb "input device".

const sseClients = new Set<ServerResponse>();

function broadcast(event: string, data: unknown) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

/** A dart from the detector: n 0..20 or 25, m 0..3, plus a 0..1 confidence. */
function parseDetected(body: unknown): { n: number; m: number; confidence: number; source: string } | null {
  const b = body as Record<string, unknown>;
  if (!b || typeof b.n !== 'number' || typeof b.m !== 'number') return null;
  const n = Math.trunc(b.n);
  const m = Math.trunc(b.m);
  const okN = n === 0 || n === 25 || (n >= 1 && n <= 20);
  const okM = m >= 0 && m <= 3;
  if (!okN || !okM) return null;
  const confidence = typeof b.confidence === 'number' ? Math.max(0, Math.min(1, b.confidence)) : 1;
  const source = typeof b.source === 'string' ? b.source : 'camera';
  return { n, m, confidence, source };
}

/**
 * JSON API over the SQLite file:
 *
 *   GET    /api/data          everything
 *   PUT    /api/data          replace everything (restore, start over)
 *   PUT    /api/players/:id   add or edit a player
 *   DELETE /api/players/:id
 *   PUT    /api/matches/:id   save a finished match
 *   DELETE /api/matches/:id
 *   PUT    /api/live          the match in progress, or null
 *   PUT    /api/settings
 */
export function handler(getDb: () => Db) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = (req.url ?? '').split('?')[0];
    if (!url.startsWith('/api/')) return next();

    const send = (status: number, body?: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(body === undefined ? '' : JSON.stringify(body));
    };

    try {
      const db = getDb();
      const [, , kind, id] = url.split('/').map(decodeURIComponent);
      const method = req.method ?? 'GET';

      // SSE stream the browser subscribes to for detected darts.
      if (kind === 'events' && !id && method === 'GET') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Connection', 'keep-alive');
        res.write('retry: 3000\n\n');
        res.write(': connected\n\n');
        sseClients.add(res);
        const ping = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            /* dropped below */
          }
        }, 25000);
        req.on('close', () => {
          clearInterval(ping);
          sseClients.delete(res);
        });
        return;
      }

      const body = method === 'PUT' || method === 'POST' ? await readJson(req) : undefined;

      // The detector posts a proposed dart here; we only relay it.
      if (kind === 'detect' && !id && method === 'POST') {
        const dart = parseDetected(body);
        if (!dart) return send(400, { error: 'expected { n, m, confidence? }' });
        broadcast('dart', dart);
        return send(202, { ok: true, listeners: sseClients.size });
      }

      if (kind === 'data' && !id && method === 'GET') return send(200, db.read());
      if (kind === 'data' && !id && method === 'PUT') return db.replace(body as Data), send(204);
      if (kind === 'players' && id && method === 'PUT') return db.putPlayer({ ...(body as Player), id }), send(204);
      if (kind === 'players' && id && method === 'DELETE') return db.deletePlayer(id), send(204);
      if (kind === 'matches' && id && method === 'PUT') return db.putMatch({ ...(body as Match), id }), send(204);
      if (kind === 'matches' && id && method === 'DELETE') return db.deleteMatch(id), send(204);
      if (kind === 'live' && !id && method === 'PUT') return db.setLive(body as Match | null), send(204);
      if (kind === 'settings' && !id && method === 'PUT') return db.setSettings(body as Settings), send(204);
      return send(404, { error: `No route for ${method} ${url}` });
    } catch (e) {
      console.error('[api]', e);
      return send(500, { error: e instanceof Error ? e.message : String(e) });
    }
  };
}

function readJson(req: IncomingMessage): Promise<unknown> {
  return new Promise((ok, fail) => {
    let text = '';
    req.setEncoding('utf8');
    req.on('data', (c: string) => (text += c));
    req.on('end', () => {
      try {
        ok(JSON.parse(text));
      } catch (e) {
        fail(e);
      }
    });
    req.on('error', fail);
  });
}

/** Serves the API from `vite` (dev, host) and `vite preview`. The file path can be set with DART_DB. */
export function sqliteApi(): Plugin {
  let db: Db | undefined;
  const get = () => {
    if (!db) {
      const file = resolve(process.env.DART_DB ?? 'data/dart-night.sqlite');
      db = openDb(file);
      console.log(`  Dart Night data: ${file}`);
    }
    return db;
  };
  return {
    name: 'dart-night-sqlite-api',
    configureServer(server) {
      server.middlewares.use(handler(get));
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler(get));
    },
  };
}
