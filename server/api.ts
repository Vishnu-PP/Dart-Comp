import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import type { Data, Match, Player, Settings } from '../src/lib/types';
import { openDb, type Db } from './db.ts';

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
      const body = method === 'PUT' ? await readJson(req) : undefined;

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
