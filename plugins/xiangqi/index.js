// Host half: the ChessDB proxy route.
//
// The webview cannot fetch https://www.chessdb.cn directly — the endpoint
// sends no CORS headers (verified live), so the browser blocks the response.
// The client fetches the same-origin route registered here instead, which
// whitelists the action, forwards the GET upstream, and strips the
// NUL-terminated body. When the webServer service is absent (headless host,
// no browser carrier) this plugin simply registers no route; the client
// then falls back to its local engine.
const ACTIONS = new Set(['querybest', 'queryall', 'queryscore', 'querypv', 'queue']);
const UPSTREAM = 'https://www.chessdb.cn/chessdb.php';
const TIMEOUT_MS = 12000;
const TEXT_HEADERS = { 'content-type': 'text/plain; charset=utf-8' };

export function apply(ctx) {
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(
      () =>
        webCtx.webServer.register({
          kind: 'exact',
          path: '/xiangqi-proxy/chessdb',
          resource: async (request) => {
            const url = new URL(request.url);
            const action = url.searchParams.get('action') || '';
            const board = url.searchParams.get('board') || '';
            if (!ACTIONS.has(action)) {
              return new Response('bad action', { status: 400, headers: TEXT_HEADERS });
            }
            // A 2-field ChessDB FEN is short; reject anything suspicious
            // (query/fragment chars, oversized input) before forwarding.
            if (!board || board.length > 160 || /[?&#]/.test(board)) {
              return new Response('bad board', { status: 400, headers: TEXT_HEADERS });
            }
            const upstream =
              UPSTREAM +
              '?action=' + encodeURIComponent(action) +
              '&board=' + encodeURIComponent(board);
            let resp;
            try {
              resp = await fetch(upstream, {
                signal: AbortSignal.timeout(TIMEOUT_MS),
                redirect: 'error',
              });
            } catch {
              return new Response('upstream unreachable', { status: 502, headers: TEXT_HEADERS });
            }
            const text = (await resp.text()).replace(/\u0000+\s*$/, '');
            return new Response(text, {
              status: 200,
              headers: { ...TEXT_HEADERS, 'cache-control': 'no-store' },
            });
          },
        }),
      'xiangqi: chessdb proxy route',
    );
  });
}