/**
 * Host half of the dsh-plugin-p2p-relay bundle.
 *
 * The P2P messaging itself runs entirely in the browser (see public/
 * p2p-bridge.js and client.js). The host contributes three things:
 *
 *  1. A `p2p` Cordis service (`ctx.provide('p2p', ...)`) that other plugins
 *     can reach with `inject: ['p2p']`. It exposes the active-room registry,
 *     the default relay list, and a helper that generates shareable room /
 *     invite payloads.
 *  2. A static file route that serves the plugin's `public/` directory —
 *     the `p2p-bridge.js` ES module — at
 *     `/plugins/@local/dsh-plugin-p2p-relay/public/`, so the Client half (and
 *     any other page) can `import()` it by URL.
 *  3. A small JSON API route the browser panel uses to sync room lifecycle
 *     (join / leave) into the host-side registry, which keeps `p2p.listRooms()`
 *     meaningful for other plugins and agents.
 */

import { readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const inject = ['connection', 'webServer'];

const PKG = '@local/dsh-plugin-p2p-relay';
const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), 'public');
const ROUTE_PATH = `/plugins/${PKG}/public`;
const SYNC_PATH = '/api/p2p-relay.sync';

// Mirrors the relay list in public/p2p-bridge.js. Kept here as a plain
// constant so the host can build invite payloads without importing the
// browser module (which references window / WebRTC APIs).
const RELAY_URLS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.nostr.band'];
const DEFAULT_APP_ID = 'dsh-p2p-relay.local';

const MEDIA_TYPES = new Map([
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.wasm', 'application/wasm'],
]);

function contentTypeOf(file) {
  const dot = file.lastIndexOf('.');
  if (dot <= 0) return undefined;
  return MEDIA_TYPES.get(file.slice(dot).toLowerCase());
}

/**
 * Map a request pathname under ROUTE_PATH to a file inside PUBLIC_DIR.
 * Returns null for anything outside the directory (traversal, absolute
 * paths, decoded separators, NUL bytes).
 */
function resolvePublicFile(pathname) {
  let rel = pathname.slice(ROUTE_PATH.length);
  if (rel.startsWith('/')) rel = rel.slice(1);
  if (rel === '' || rel.includes('\0')) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const file = resolve(PUBLIC_DIR, decoded);
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + sep)) return null;
  return file;
}

/** Build a shareable room / invite payload from partial input. */
function buildInviteConfig({ appId, roomId, password } = {}) {
  const finalAppId =
    typeof appId === 'string' && appId.trim() !== '' ? appId.trim() : DEFAULT_APP_ID;
  const config = {
    appId: finalAppId,
    roomId: typeof roomId === 'string' && roomId.trim() !== '' ? roomId.trim() : null,
    password: typeof password === 'string' && password !== '' ? password : null,
    relayUrls: RELAY_URLS.slice(),
  };
  return { config, snippet: JSON.stringify(config, null, 2) };
}

export function apply(ctx) {
  // --- static public assets (the P2P bridge module) ------------------------
  ctx.effect(
    () => {
      const dispose = ctx.webServer.register({
        kind: 'prefix',
        path: ROUTE_PATH,
        resource: async (request) => {
          if (request.method !== 'GET' && request.method !== 'HEAD') {
            return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
          }
          let pathname;
          try {
            pathname = new URL(request.url).pathname;
          } catch {
            return new Response('Bad request', { status: 400 });
          }
          const file = resolvePublicFile(pathname);
          if (file === null) return new Response('Not found', { status: 404 });
          let stat;
          try {
            stat = statSync(file);
          } catch {
            return new Response('Not found', { status: 404 });
          }
          if (!stat.isFile()) return new Response('Not found', { status: 404 });
          const contentType = contentTypeOf(file);
          if (contentType === undefined) {
            return new Response('Unsupported asset type', { status: 415 });
          }
          const etag = `"${stat.size.toString(16)}-${stat.mtimeMs.toString(16)}"`;
          const headers = {
            'content-type': contentType,
            'cache-control': 'public, max-age=60',
            etag,
            'x-content-type-options': 'nosniff',
          };
          if (request.headers.get('if-none-match') === etag) {
            return new Response(null, { status: 304, headers });
          }
          if (request.method === 'HEAD') {
            return new Response(null, {
              status: 200,
              headers: { ...headers, 'content-length': String(stat.size) },
            });
          }
          // The bridge module is a few KB; a buffered body keeps this route
          // free of stream plumbing.
          return new Response(readFileSync(file), {
            status: 200,
            headers: { ...headers, 'content-length': String(stat.size) },
          });
        },
      });
      return dispose;
    },
    'p2p-relay: static public assets',
  );

  // --- p2p service ---------------------------------------------------------
  // Active-room registry, keyed by roomId. Populated by the browser panel via
  // the sync route below; read by other plugins through inject: ['p2p'].
  const rooms = new Map();

  const p2p = {
    /** Default Nostr relay list used by the browser bridge. */
    relayUrls: RELAY_URLS.slice(),
    /** Default namespaced appId used when a caller omits one. */
    defaultAppId: DEFAULT_APP_ID,

    /** Generate a shareable room / invite payload (config + JSON snippet). */
    getInviteConfig(input) {
      return buildInviteConfig(input);
    },

    /** Snapshot of every active room synced from browser clients. */
    listRooms() {
      return [...rooms.values()];
    },

    /** Look up one active room by id, or null. */
    getRoom(roomId) {
      return rooms.get(roomId) ?? null;
    },

    /** Insert or refresh a room's metadata. Returns the stored record. */
    upsertRoom(room) {
      if (room === null || typeof room !== 'object' || typeof room.roomId !== 'string') {
        return null;
      }
      const existing = rooms.get(room.roomId) ?? {};
      const merged = {
        ...existing,
        ...room,
        // Never persist the raw password, only whether one is set.
        hasPassword:
          typeof room.password === 'string' && room.password !== ''
            ? true
            : existing.hasPassword ?? false,
        updatedAt: Date.now(),
      };
      delete merged.password;
      rooms.set(room.roomId, merged);
      return merged;
    },

    /** Drop a room from the registry. Returns true if it existed. */
    removeRoom(roomId) {
      return rooms.delete(roomId);
    },
  };

  ctx.provide('p2p', p2p);

  // --- browser sync route --------------------------------------------------
  ctx.effect(
    () =>
      ctx.connection.fetch.register({
        path: SYNC_PATH,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: async (request) => {
          let payload;
          try {
            payload = await request.json();
          } catch {
            return Response.json(
              { ok: false, error: 'the request body must be JSON' },
              { status: 400 },
            );
          }
          const action =
            payload !== null && typeof payload === 'object' && typeof payload.action === 'string'
              ? payload.action
              : '';
          const room =
            payload !== null && typeof payload === 'object' && payload.room !== null && typeof payload.room === 'object'
              ? payload.room
              : {};
          try {
            if (action === 'join') {
              const stored = p2p.upsertRoom(room);
              if (stored === null) {
                return Response.json(
                  { ok: false, error: 'room.roomId is required' },
                  { status: 400 },
                );
              }
              return Response.json({ ok: true, room: stored });
            }
            if (action === 'leave') {
              const removed = p2p.removeRoom(room.roomId);
              return Response.json({ ok: true, removed });
            }
            return Response.json(
              { ok: false, error: `unknown action "${action}"` },
              { status: 400 },
            );
          } catch (err) {
            return Response.json(
              { ok: false, error: err instanceof Error ? err.message : String(err) },
              { status: 500 },
            );
          }
        },
      }),
    'p2p-relay: sync route',
  );
}