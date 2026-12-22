/**
 * Host half of the Chess Lite bundle.
 *
 * The game itself is entirely client-side (rules, Stockfish integration and
 * canvas rendering live in the web bundle). The host contributes one piece:
 * a static file route that serves the plugin's `public/` directory — the
 * Stockfish lite-single engine `.js`/`.wasm` pair — alongside the plugin's
 * web bundle at `/plugins/@local/chess-lite/public/`. The browser worker
 * loads its script from there and resolves the companion `.wasm` relative to
 * its own URL, so the files keep their original names and are streamed
 * unmodified (no bundling, no hashing, correct MIME types).
 */

import { readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const inject = ['webServer'];

const PKG = '@local/chess-lite';
const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), 'public');
const ROUTE_PATH = `/plugins/${PKG}/public`;

const MEDIA_TYPES = new Map([
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
]);

function contentTypeOf(file) {
  const dot = file.lastIndexOf('.');
  if (dot <= 0) return undefined;
  return MEDIA_TYPES.get(file.slice(dot).toLowerCase());
}

/**
 * Map a request pathname under ROUTE_PATH to a file inside PUBLIC_DIR.
 * Returns null for anything outside the directory (traversal, absolute
 * paths, decoded separators).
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

export function apply(ctx) {
  ctx.effect(() => {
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
          return new Response(null, { status: 200, headers: { ...headers, 'content-length': String(stat.size) } });
        }
        // Assets are small (the engine pair is ~2 MB); a buffered body keeps
        // the resource free of stream plumbing.
        return new Response(readFileSync(file), {
          status: 200,
          headers: { ...headers, 'content-length': String(stat.size) },
        });
      },
    });
    return dispose;
  }, 'chess-lite: static public assets');
}