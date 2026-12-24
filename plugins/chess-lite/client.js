// Chess Lite — a client panel plugin: a simplified chess game presented as
// a native Harness Web UI panel. Three opponent modes: local pass-and-play,
// the Stockfish 19 lite-single WASM engine running in a Web Worker
// (adjustable Elo, play as White or Black), or remote play against another
// human over the P2P Relay bridge (shared room id + password; moves, undo
// and restarts sync peer-to-peer over WebRTC data channels). Everything
// (game loop, rules,
// engine wrapper, rendering, input) runs in the browser on a Canvas 2D
// surface; the host side of this bundle serves the engine's static .js/.wasm
// assets. A right-side panel lists every played move in SAN with optional
// per-move evaluations and, when the Analyze toggle is on, shows the
// dedicated second Stockfish instance's realtime evaluation and best line.
// Responsive layout: the panel auto-detects desktop vs. mobile (coarse
// pointer, panel width) and switches between a side-panel layout and a
// stacked touch layout with large controls. Touch input keeps the tap-piece
// / tap-destination model and adds multi-touch pinch zoom plus drag panning;
// desktop keeps click-to-play plus wheel zoom.
// Left-nav entry (sidebar.panellist, order 76) plus a main panel.
window.__ModuleLoader__.load({
  id: '@local/chess-lite',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'chess-lite.panel';
    const PANEL_ID = 'chess-lite';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Chess Lite',
        title: 'Chess Lite',
        controls: 'Click a piece, then a destination · Arrows move · Space/Enter select · U undo · R restart',
        opponent: 'Opponent',
        modeLocal: 'Local',
        modeEngine: 'Stockfish',
        modeOnline: 'Online',
        onlineRoom: 'Room',
        onlinePassword: 'Password',
        onlineConnect: 'Connect',
        onlineDisconnect: 'Disconnect',
        onlineConnecting: 'Connecting…',
        onlineWaiting: 'Waiting for opponent…',
        onlinePlayAsWhite: 'You play White',
        onlinePlayAsBlack: 'You play Black',
        onlinePeerLeft: 'Opponent left the room',
        onlineError: 'Connection failed',
        opponentWins: 'Opponent wins',
        playAs: 'Play as',
        colorWhite: 'White',
        colorBlack: 'Black',
        strength: 'Strength',
        thinking: 'Thinking…',
        evalLabel: 'Evaluation',
        undo: 'Undo',
        newGame: 'New game',
        yourTurn: 'Your turn',
        whiteToMove: 'White to move',
        blackToMove: 'Black to move',
        stockfishTurn: 'Stockfish to move',
        check: 'CHECK',
        youWin: 'You win — checkmate!',
        stockfishWins: 'Stockfish wins',
        whiteWins: 'White wins',
        blackWins: 'Black wins',
        draw: 'Draw',
        gameOver: 'Game over',
        pressStart: 'PRESS ENTER TO START',
        engineUnavailable: 'Stockfish unavailable — playing locally',
        analyze: 'Analyze',
        analyzing: 'Analyzing…',
        analysis: 'Analysis',
        moveHistory: 'Moves',
        bestLine: 'Best line',
        analysisUnavailable: 'Analysis unavailable',
        controlsTouch:
          'Tap a piece, tap its destination · Pinch to zoom · Drag to pan',
        settings: 'Settings',
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        zoomReset: 'Reset view',
      },

      zh: {
        'panel.label': '国际象棋',
        title: '国际象棋',
        controls: '点击棋子，再点击目标格 · 方向键移动 · 空格/回车选择 · U 悔棋 · R 重新开始',
        opponent: '对手',
        modeLocal: '本地',
        modeEngine: 'Stockfish',
        modeOnline: '联机',
        onlineRoom: '房间',
        onlinePassword: '密码',
        onlineConnect: '连接',
        onlineDisconnect: '断开',
        onlineConnecting: '连接中…',
        onlineWaiting: '等待对手…',
        onlinePlayAsWhite: '你执白棋',
        onlinePlayAsBlack: '你执黑棋',
        onlinePeerLeft: '对手已离开房间',
        onlineError: '连接失败',
        opponentWins: '对手获胜',
        playAs: '执棋',
        colorWhite: '白方',
        colorBlack: '黑方',
        strength: '棋力',
        thinking: '思考中…',
        evalLabel: '评估',
        undo: '悔棋',
        newGame: '新对局',
        yourTurn: '你的回合',
        whiteToMove: '白方走棋',
        blackToMove: '黑方走棋',
        stockfishTurn: 'Stockfish 走棋',
        check: '将军',
        youWin: '你赢了 — 将杀！',
        stockfishWins: 'Stockfish 获胜',
        whiteWins: '白方获胜',
        blackWins: '黑方获胜',
        draw: '和棋',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        engineUnavailable: 'Stockfish 不可用 — 已切换为本地模式',
        analyze: '分析',
        analyzing: '分析中…',
        analysis: '分析',
        moveHistory: '着法',
        bestLine: '最佳着法',
        analysisUnavailable: '分析不可用',
        controlsTouch: '点选棋子，再点目标格 · 双指缩放 · 拖动平移',
        settings: '设置',
        zoomIn: '放大',
        zoomOut: '缩小',
        zoomReset: '复位',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    let T = (key) => key;
    function tk(key) {
      try {
        return T(key);
      } catch {
        return key;
      }
    }

    // ------------------------------------------------------------------
    // Board geometry. 8x8 cells of 56px give a 448x448 board; a 44px HUD
    // strip sits above it on the same canvas.
    // ------------------------------------------------------------------
    const CELL = 56;
    const N = 8;
    const BOARD = N * CELL; // 448
    const HUD_H = 44;
    const W = BOARD; // 448
    const H = HUD_H + BOARD; // 492

    const ANIM_TICKS = 15; // ~250ms sliding animation

    // Unicode glyphs (filled set renders well in both colors).
    const GLYPHS = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
    const VALUE = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0 };
    const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };

    const FILES = 'abcdefgh';

    function nowMs() {
      return typeof performance !== 'undefined' && performance.now
        ? performance.now()
        : Date.now();
    }

    // ------------------------------------------------------------------
    // Board view transforms (zoom/pan) and pointer mapping. The canvas
    // draws the board content (W x H board units) under a view
    // {scale, ox, oy} applied as `translate(ox, oy) scale(scale)` on top
    // of the DPR/fit base transform; all of these are pure helpers
    // exercised by the headless tests through the _internals seam.
    // ------------------------------------------------------------------
    const MAX_SCALE = 4; // pinch/wheel zoom limit

    function clampScale(s) {
      return Math.min(MAX_SCALE, Math.max(1, s));
    }

    // Keep the board inside the viewport: at scale s each pan offset lives
    // in [size*(1-s), 0] on its own axis (the content is W wide but H
    // tall); at scale 1 the view is pinned to the origin.
    function clampView(vw, w, h) {
      const scale = clampScale(vw.scale);
      return {
        scale,
        ox: Math.min(0, Math.max(w * (1 - scale), vw.ox)),
        oy: Math.min(0, Math.max(h * (1 - scale), vw.oy)),
      };
    }

    // The parameters the draw routine applies on top of its base transform.
    function viewTransform(vw) {
      return { tx: vw.ox, ty: vw.oy, scale: vw.scale };
    }

    // Map client (CSS px) coordinates into board units (W x H), honouring
    // the letterbox: the canvas element is sized to the content aspect,
    // but stay robust for any container rect.
    function clientToBoard(clientX, clientY, rect) {
      const s = Math.min(rect.width / W, rect.height / H);
      if (!(s > 0)) return null;
      return {
        x: (clientX - rect.left - (rect.width - W * s) / 2) / s,
        y: (clientY - rect.top - (rect.height - H * s) / 2) / s,
      };
    }

    // The inverse of the view transform: board-unit coordinates + the
    // current view -> content coordinates (pre-translate/scale).
    function viewToContent(p, view) {
      return {
        x: (p.x - view.ox) / view.scale,
        y: (p.y - view.oy) / view.scale,
      };
    }

    // Content coordinates -> board cell {x, y}, or null outside the board.
    function cellAt(bx, by) {
      const x = Math.floor(bx / CELL);
      const y = Math.floor((by - HUD_H) / CELL);
      if (x < 0 || x >= N || y < 0 || y >= N) return null;
      return { x, y };
    }

    // Pinch gesture: change the scale from s0 to `scaleRaw` while keeping
    // the content point under (mid0x, mid0y) pinned to (mid1x, mid1y),
    // then clamp into the pannable range. Midpoints are in board units.
    function pinchView(
      s0, ox0, oy0, mid0x, mid0y, scaleRaw, mid1x, mid1y, w, h,
    ) {
      const scale = clampScale(scaleRaw);
      const bx = (mid0x - ox0) / s0;
      const by = (mid0y - oy0) / s0;
      return clampView(
        { scale, ox: mid1x - scale * bx, oy: mid1y - scale * by },
        w,
        h,
      );
    }

    // Tap/drag discrimination: client px of movement still counted as a
    // tap, max press duration for non-mouse pointers, and the window
    // after a pinch during which taps are swallowed.
    const TAP_SLOP = 10;
    const TAP_MS = 600;
    const PINCH_GRACE = 350;

    // ------------------------------------------------------------------
    // Device detection. Auto-switches between the desktop (row/side)
    // layout and the stacked mobile layout, and between mouse and touch
    // interaction. Listens for resize / orientation / pointer changes,
    // so rotating a tablet or dragging a window edge re-layouts live.
    // ------------------------------------------------------------------
    function touchCapable() {
      if (typeof window !== 'undefined' && 'ontouchstart' in window) {
        return true;
      }
      if (typeof navigator === 'undefined') return false;
      return (navigator.maxTouchPoints || 0) > 0;
    }

    function readDeviceInfo(el) {
      if (typeof window === 'undefined') {
        return {
          touch: false,
          coarse: false,
          panelW: 1280,
          stacked: false,
          touchUI: false,
        };
      }
      const touch = touchCapable();
      const coarse = window.matchMedia
        ? window.matchMedia('(pointer: coarse)').matches
        : false;
      const panelW = (el && el.clientWidth) || window.innerWidth || 1280;
      // Stacked (mobile) layout on narrow panels, or on coarse-pointer
      // devices whose panel is not comfortably wide.
      const stacked = panelW < 700 || (coarse && panelW < 900);
      return { touch, coarse, panelW, stacked, touchUI: coarse || touch };
    }

    function useDeviceInfo() {
      const rootRef = useRef(null);
      const [info, setInfo] = useState(() => readDeviceInfo(null));
      useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const update = () => setInfo(readDeviceInfo(rootRef.current));
        const mqs = [];
        if (window.matchMedia) {
          const mq = window.matchMedia('(pointer: coarse)');
          mqs.push(mq);
          if (mq.addEventListener) mq.addEventListener('change', update);
          else if (mq.addListener) mq.addListener(update);
        }
        window.addEventListener('resize', update);
        window.addEventListener('orientationchange', update);
        let ro = null;
        if (typeof ResizeObserver !== 'undefined' && rootRef.current) {
          ro = new ResizeObserver(update);
          ro.observe(rootRef.current);
        }
        return () => {
          for (const mq of mqs) {
            if (mq.removeEventListener) {
              mq.removeEventListener('change', update);
            } else if (mq.removeListener) {
              mq.removeListener(update);
            }
          }
          window.removeEventListener('resize', update);
          window.removeEventListener('orientationchange', update);
          if (ro) ro.disconnect();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return { ...info, rootRef };
    }

    // ------------------------------------------------------------------
    // Chess rules engine. Uppercase = white, lowercase = black.
    // Board is a length-64 array, index = y * 8 + x, y = 0 is black's side.
    // ------------------------------------------------------------------
    function startBoard() {
      const b = new Array(64).fill(null);
      const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
      for (let x = 0; x < N; x++) {
        b[x] = back[x]; // black back rank (y = 0)
        b[8 + x] = 'p'; // black pawns (y = 1)
        b[48 + x] = 'P'; // white pawns (y = 6)
        b[56 + x] = back[x].toUpperCase(); // white back rank (y = 7)
      }
      return b;
    }

    function colorOf(piece) {
      return piece === piece.toUpperCase() ? 'w' : 'b';
    }

    const KNIGHT_DELTAS = [
      [1, 2], [2, 1], [2, -1], [1, -2],
      [-1, -2], [-2, -1], [-2, 1], [-1, 2],
    ];
    const KING_DELTAS = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1],
    ];
    const BISHOP_RAYS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const ROOK_RAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    const inBounds = (x, y) => x >= 0 && x < N && y >= 0 && y < N;

    // Pseudo-legal moves for every piece of `color` (may leave king in check).
    // `castling` (optional) carries the rights {wk, wq, bk, bq}; without it
    // no castling moves are generated (scratch-board replays, tests).
    function pseudoMoves(board, color, castling) {
      const moves = [];
      const isOwn = (x, y) => {
        const p = board[y * N + x];
        return p !== null && colorOf(p) === color;
      };
      const isEnemy = (x, y) => {
        const p = board[y * N + x];
        return p !== null && colorOf(p) !== color;
      };
      const push = (fx, fy, tx, ty) => {
        const target = board[ty * N + tx];
        moves.push({
          fx, fy, tx, ty,
          capture: target !== null,
          promo: false,
        });
      };
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const piece = board[y * N + x];
          if (piece === null || colorOf(piece) !== color) continue;
          const t = piece.toLowerCase();
          if (t === 'p') {
            const dir = color === 'w' ? -1 : 1;
            const home = color === 'w' ? 6 : 1;
            const oneY = y + dir;
            if (inBounds(x, oneY) && board[oneY * N + x] === null) {
              const promo = oneY === 0 || oneY === N - 1;
              const mv = { fx: x, fy: y, tx: x, ty: oneY, capture: false, promo };
              moves.push(mv);
              const twoY = y + 2 * dir;
              if (y === home && board[twoY * N + x] === null) {
                moves.push({ fx: x, fy: y, tx: x, ty: twoY, capture: false, promo: false });
              }
            }
            for (const dx of [-1, 1]) {
              const cx2 = x + dx;
              if (inBounds(cx2, oneY) && isEnemy(cx2, oneY)) {
                moves.push({
                  fx: x, fy: y, tx: cx2, ty: oneY,
                  capture: true,
                  promo: oneY === 0 || oneY === N - 1,
                });
              }
            }
          } else if (t === 'n') {
            for (const [dx, dy] of KNIGHT_DELTAS) {
              const tx2 = x + dx;
              const ty2 = y + dy;
              if (inBounds(tx2, ty2) && !isOwn(tx2, ty2)) push(x, y, tx2, ty2);
            }
          } else if (t === 'k') {
            for (const [dx, dy] of KING_DELTAS) {
              const tx2 = x + dx;
              const ty2 = y + dy;
              if (inBounds(tx2, ty2) && !isOwn(tx2, ty2)) push(x, y, tx2, ty2);
            }
            // Castling: short castle (kingside, O-O) and castling
            // (queenside, O-O-O). Requires the right, the king and rook on
            // their home squares, empty squares in between, and no check
            // along the route: the king may not be in check and may not
            // cross an attacked square. The queenside rook's target (b1/b8)
            // and the kingside rook's path beyond g1/f1 are irrelevant —
            // only the king's route matters.
            if (
              castling &&
              x === 4 &&
              y === (color === 'w' ? N - 1 : 0)
            ) {
              const homeY = y;
              const enemy = color === 'w' ? 'b' : 'w';
              const kingSide = color === 'w' ? castling.wk : castling.bk;
              const queenSide = color === 'w' ? castling.wq : castling.bq;
              const ownRookAt = (rx) => {
                const p = board[homeY * N + rx];
                return (
                  p !== null && p.toLowerCase() === 'r' && colorOf(p) === color
                );
              };
              const emptyAt = (cx) => board[homeY * N + cx] === null;
              if (
                kingSide &&
                ownRookAt(N - 1) &&
                emptyAt(N - 2) &&
                emptyAt(N - 3) &&
                !attacked(board, 4, homeY, enemy) &&
                !attacked(board, N - 2, homeY, enemy) &&
                !attacked(board, N - 3, homeY, enemy)
              ) {
                moves.push({
                  fx: 4,
                  fy: homeY,
                  tx: N - 2,
                  ty: homeY,
                  capture: false,
                  promo: false,
                  rook: { fx: N - 1, fy: homeY, tx: N - 3, ty: homeY },
                });
              }
              if (
                queenSide &&
                ownRookAt(0) &&
                emptyAt(1) &&
                emptyAt(2) &&
                emptyAt(3) &&
                !attacked(board, 4, homeY, enemy) &&
                !attacked(board, 3, homeY, enemy) &&
                !attacked(board, 2, homeY, enemy)
              ) {
                moves.push({
                  fx: 4,
                  fy: homeY,
                  tx: 2,
                  ty: homeY,
                  capture: false,
                  promo: false,
                  rook: { fx: 0, fy: homeY, tx: 3, ty: homeY },
                });
              }
            }
          } else {
            const rays = t === 'b' ? BISHOP_RAYS : t === 'r' ? ROOK_RAYS : BISHOP_RAYS.concat(ROOK_RAYS);
            for (const [dx, dy] of rays) {
              let tx2 = x + dx;
              let ty2 = y + dy;
              while (inBounds(tx2, ty2)) {
                if (isOwn(tx2, ty2)) break;
                push(x, y, tx2, ty2);
                if (isEnemy(tx2, ty2)) break;
                tx2 += dx;
                ty2 += dy;
              }
            }
          }
        }
      }
      return moves;
    }

    function applyMove(board, m) {
      const nb = board.slice();
      const piece = nb[m.fy * N + m.fx];
      nb[m.ty * N + m.tx] = m.promo ? (colorOf(piece) === 'w' ? 'Q' : 'q') : piece;
      nb[m.fy * N + m.fx] = null;
      // Castling: the move carries the rook's from/to descriptor.
      if (m.rook) {
        nb[m.rook.ty * N + m.rook.tx] = nb[m.rook.fy * N + m.rook.fx];
        nb[m.rook.fy * N + m.rook.fx] = null;
      }
      return nb;
    }

    // Is square (x, y) attacked by `by` ('w' or 'b')?
    function attacked(board, x, y, by) {
      // Pawns.
      const pawnDir = by === 'w' ? 1 : -1; // attacker sits one row "behind" relative to target
      for (const dx of [-1, 1]) {
        const px = x + dx;
        const py = y + pawnDir;
        if (inBounds(px, py)) {
          const p = board[py * N + px];
          if (p !== null && colorOf(p) === by && p.toLowerCase() === 'p') return true;
        }
      }
      // Knights.
      for (const [dx, dy] of KNIGHT_DELTAS) {
        const px = x + dx;
        const py = y + dy;
        if (inBounds(px, py)) {
          const p = board[py * N + px];
          if (p !== null && colorOf(p) === by && p.toLowerCase() === 'n') return true;
        }
      }
      // King adjacency.
      for (const [dx, dy] of KING_DELTAS) {
        const px = x + dx;
        const py = y + dy;
        if (inBounds(px, py)) {
          const p = board[py * N + px];
          if (p !== null && colorOf(p) === by && p.toLowerCase() === 'k') return true;
        }
      }
      // Sliding rays.
      const scan = (rays, types) => {
        for (const [dx, dy] of rays) {
          let px = x + dx;
          let py = y + dy;
          while (inBounds(px, py)) {
            const p = board[py * N + px];
            if (p !== null) {
              if (colorOf(p) === by && types.includes(p.toLowerCase())) return true;
              break;
            }
            px += dx;
            py += dy;
          }
        }
        return false;
      };
      if (scan(BISHOP_RAYS, ['b', 'q'])) return true;
      if (scan(ROOK_RAYS, ['r', 'q'])) return true;
      return false;
    }

    function findKing(board, color) {
      const king = color === 'w' ? 'K' : 'k';
      for (let i = 0; i < 64; i++) {
        if (board[i] === king) return { x: i % N, y: Math.floor(i / N) };
      }
      return null;
    }

    function inCheck(board, color) {
      const king = findKing(board, color);
      if (!king) return false;
      return attacked(board, king.x, king.y, color === 'w' ? 'b' : 'w');
    }

    // Fully legal moves (never leaves own king in check). `castling` carries
    // the rights for castling-move generation (see pseudoMoves).
    function legalMoves(board, color, castling) {
      return pseudoMoves(board, color, castling).filter((m) => !inCheck(applyMove(board, m), color));
    }

    function hasLegalMove(board, color, castling) {
      return legalMoves(board, color, castling).length > 0;
    }

    // Castling-rights update after move `m` on the PRE-move `board`. Rights
    // are lost when the king moves, when a rook moves from its home square,
    // or when a rook is captured on its home square.
    function nextCastling(castling, board, m) {
      if (!castling) return null;
      const next = {
        wk: castling.wk,
        wq: castling.wq,
        bk: castling.bk,
        bq: castling.bq,
      };
      const drop = (color, side) => {
        if (color === 'w') {
          if (side === 'k') next.wk = false;
          else next.wq = false;
        } else {
          if (side === 'k') next.bk = false;
          else next.bq = false;
        }
      };
      const piece = board[m.fy * N + m.fx];
      if (piece !== null) {
        const t = piece.toLowerCase();
        const color = colorOf(piece);
        if (t === 'k') {
          drop(color, 'k');
          drop(color, 'q');
        } else if (t === 'r') {
          const homeY = color === 'w' ? N - 1 : 0;
          if (m.fy === homeY && m.fx === 0) drop(color, 'q');
          else if (m.fy === homeY && m.fx === N - 1) drop(color, 'k');
        }
      }
      const captured = board[m.ty * N + m.tx];
      if (captured !== null && captured.toLowerCase() === 'r') {
        const color = colorOf(captured);
        const homeY = color === 'w' ? N - 1 : 0;
        if (m.ty === homeY && m.tx === 0) drop(color, 'q');
        else if (m.ty === homeY && m.tx === N - 1) drop(color, 'k');
      }
      return next;
    }

    // ------------------------------------------------------------------
    // Stockfish engine wrapper. The block between the markers below is
    // generated by scripts/build.mjs from src/engine/stockfishEngine.ts;
    // everything outside the markers is hand-written.
    // ------------------------------------------------------------------
    /* __generated:stockfish-engine:start __ */
// Generated by scripts/build.mjs from src/engine/stockfishEngine.ts — do not edit.
/**
 * Promise-based wrapper around the Stockfish 19 "lite-single" WASM engine.
 *
 * The engine runs in a dedicated Web Worker loaded from the plugin's static
 * public route (served by the host half of this bundle at
 * `/plugins/@local/chess-lite/public/stockfish/`). The worker script resolves
 * its companion `stockfish-19-lite-single.wasm` relative to its own URL, so
 * both files must be served from the same directory without renaming.
 *
 * Communication is plain UCI over `postMessage`: commands go out as strings,
 * engine output arrives as string messages — the worker glue posts one
 * complete UCI line per message (occasionally several joined by newlines),
 * without a trailing newline. This class dispatches every message
 * line-by-line and maps the UCI protocol onto promises:
 *
 *   const engine = new StockfishLiteEngine(workerUrl);
 *   await engine.setElo(1800);
 *   const { bestMove } = await engine.getBestMove(fen, { depth: 12, moveTimeMs: 1500 });
 *
 * Scores reported by Stockfish are from the side-to-move's perspective at
 * search time; callers normalize to White's perspective when displaying.
 */
/** `UCI_Elo` option range reported by Stockfish 19 (min 1320, max 3190). */
const ELO_MIN = 1320;
const ELO_MAX = 3190;
/** Clamp an Elo rating into the engine's supported range. */
function clampElo(elo) {
    const value = Number.isFinite(elo) ? elo : ELO_MIN;
    return Math.round(Math.min(ELO_MAX, Math.max(ELO_MIN, value)));
}
/** Time to wait for `uciok` + `readyok` before declaring the engine dead. */
const BOOT_TIMEOUT_MS = 20000;
class StockfishLiteEngine {
    constructor(workerUrl) {
        this.waiters = [];
        this.search = null;
        this.failure = null;
        this.disposed = false;
        this.worker = new Worker(workerUrl);
        this.worker.onmessage = (event) => {
            this.consume(typeof event.data === 'string' ? event.data : String(event.data ?? ''));
        };
        this.worker.onerror = (event) => {
            this.fail(new Error(`stockfish worker error: ${event.message || 'unknown'}`));
        };
        this.readyPromise = this.boot();
        // The stored promise may reject before any caller attaches; swallow the
        // stray unhandled-rejection report here. Awaiting callers still observe
        // the rejection through ensureReady().
        this.readyPromise.catch(() => { });
    }
    // ------------------------------------------------------------------
    // Public API.
    // ------------------------------------------------------------------
    /**
     * Configure the engine's playing strength. Ratings are clamped into
     * [ELO_MIN, ELO_MAX]; at the maximum the strength limit is disabled so
     * the engine plays at full strength.
     */
    async setElo(elo) {
        const clamped = clampElo(elo);
        await this.ensureReady();
        if (this.disposed)
            return;
        if (clamped >= ELO_MAX) {
            this.send('setoption name UCI_LimitStrength value false');
        }
        else {
            this.send('setoption name UCI_LimitStrength value true');
            this.send(`setoption name UCI_Elo value ${clamped}`);
        }
    }
    /**
     * Search `fen` and resolve with the engine's best move, the last reported
     * depth/score, and the principal variation. Pass `onInfo` to receive
     * realtime evaluation snapshots while the search runs. Sending a new
     * search cancels (and rejects) any search still in flight.
     */
    async getBestMove(fen, options = {}) {
        await this.ensureReady();
        if (this.disposed)
            throw new Error('stockfish engine is disposed');
        this.cancelSearch(new Error('stockfish search superseded'));
        let resolveSearch;
        let rejectSearch;
        const settled = new Promise((resolve, reject) => {
            resolveSearch = resolve;
            rejectSearch = reject;
        });
        const search = {
            resolve: resolveSearch,
            reject: rejectSearch,
            depth: 0,
            scoreCp: null,
            mateIn: null,
            pv: [],
            onInfo: typeof options.onInfo === 'function' ? options.onInfo : null,
        };
        this.search = search;
        const go = ['go'];
        const depth = options.depth !== undefined ? Math.max(1, Math.floor(options.depth)) : undefined;
        const moveTimeMs = options.moveTimeMs !== undefined ? Math.max(1, Math.floor(options.moveTimeMs)) : undefined;
        if (depth !== undefined)
            go.push('depth', String(depth));
        if (moveTimeMs !== undefined)
            go.push('movetime', String(moveTimeMs));
        if (depth === undefined && moveTimeMs === undefined)
            go.push('depth', '12');
        this.send(`position fen ${fen}`);
        this.send(go.join(' '));
        return settled;
    }
    /** Ask the engine to abandon its current search (it still replies `bestmove`). */
    stop() {
        if (this.disposed)
            return;
        this.send('stop');
    }
    /** Terminate the worker; safe to call multiple times. */
    destroy() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.cancelSearch(new Error('stockfish engine destroyed'));
        for (const waiter of this.waiters.splice(0)) {
            waiter.reject(new Error('stockfish engine destroyed'));
        }
        this.worker.onmessage = null;
        this.worker.onerror = null;
        this.worker.terminate();
    }
    // ------------------------------------------------------------------
    // Internals.
    // ------------------------------------------------------------------
    async boot() {
        const initialize = async () => {
            this.send('uci');
            await this.waitFor((line) => line.startsWith('uciok'));
            this.send('isready');
            await this.waitFor((line) => line.startsWith('readyok'));
        };
        await this.withTimeout(initialize(), BOOT_TIMEOUT_MS, 'stockfish engine did not become ready');
    }
    async ensureReady() {
        if (this.failure !== null)
            throw this.failure;
        await this.readyPromise;
        if (this.failure !== null)
            throw this.failure;
    }
    send(command) {
        if (this.disposed)
            return;
        this.worker.postMessage(command);
    }
    /**
     * Handle one worker message. The stockfish glue posts complete UCI lines —
     * one line per message (occasionally several joined by newlines), without
     * a trailing newline — so every message is dispatched line-by-line instead
     * of being buffered across messages.
     */
    consume(chunk) {
        if (this.disposed || chunk.length === 0)
            return;
        const lines = chunk.split('\n');
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].replace(/\r$/, '');
            if (line.length > 0)
                this.handleLine(line);
        }
    }
    handleLine(line) {
        for (let i = this.waiters.length - 1; i >= 0; i--) {
            const waiter = this.waiters[i];
            if (waiter.predicate(line)) {
                this.waiters.splice(i, 1);
                waiter.resolve();
            }
        }
        const search = this.search;
        if (search === null)
            return;
        if (line.startsWith('info ')) {
            // Track whether this line adds anything new; `info string …` chatter
            // and duplicate depths must not spam the realtime callback.
            let fresh = false;
            const depth = /\bdepth (\d+)/.exec(line);
            if (depth !== null) {
                search.depth = Math.max(search.depth, Number(depth[1]));
                fresh = true;
            }
            const cp = /\bscore cp (-?\d+)/.exec(line);
            if (cp !== null) {
                search.scoreCp = Number(cp[1]);
                search.mateIn = null;
                fresh = true;
            }
            const mate = /\bscore mate (-?\d+)/.exec(line);
            if (mate !== null) {
                search.mateIn = Number(mate[1]);
                search.scoreCp = null;
                fresh = true;
            }
            // Principal variation: `pv e2e4 e7e5 ...` — keep the latest line's
            // moves (deepest info before `bestmove` wins).
            const pvAt = line.indexOf(' pv ');
            if (pvAt !== -1) {
                const pvMoves = line
                    .slice(pvAt + 4)
                    .split(/\s+/)
                    .filter((token) => /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(token));
                if (pvMoves.length > 0) {
                    search.pv = pvMoves;
                    fresh = true;
                }
            }
            if (fresh && search.onInfo !== null) {
                try {
                    search.onInfo({
                        depth: search.depth,
                        scoreCp: search.scoreCp,
                        mateIn: search.mateIn,
                        pv: search.pv.slice(),
                    });
                }
                catch {
                    // A buggy consumer callback must not corrupt the search.
                }
            }
            return;
        }
        if (line.startsWith('bestmove')) {
            this.search = null;
            const move = line.split(/\s+/)[1];
            if (move === undefined || move === '(none)') {
                search.reject(new Error('stockfish reported no legal move'));
                return;
            }
            search.resolve({
                bestMove: move,
                depth: search.depth,
                scoreCp: search.scoreCp,
                mateIn: search.mateIn,
                pv: search.pv,
            });
        }
    }
    waitFor(predicate) {
        return new Promise((resolve, reject) => {
            if (this.failure !== null) {
                reject(this.failure);
                return;
            }
            this.waiters.push({ predicate, resolve, reject });
        });
    }
    cancelSearch(err) {
        const search = this.search;
        if (search === null)
            return;
        this.search = null;
        search.reject(err);
    }
    /** Record a fatal engine error and fail everything still pending. */
    fail(err) {
        if (this.failure !== null || this.disposed)
            return;
        this.failure = err;
        this.cancelSearch(err);
        for (const waiter of this.waiters.splice(0))
            waiter.reject(err);
    }
    withTimeout(promise, ms, message) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.fail(new Error(message));
                reject(new Error(message));
            }, ms);
            promise.then((value) => {
                clearTimeout(timer);
                resolve(value);
            }, (err) => {
                clearTimeout(timer);
                reject(err instanceof Error ? err : new Error(String(err)));
            });
        });
    }
}
/* __generated:stockfish-engine:end __ */

    // ------------------------------------------------------------------
    // Engine settings.
    // ------------------------------------------------------------------
    const ENGINE_WORKER_PATH =
      'plugins/@local/chess-lite/public/stockfish/stockfish-19-lite-single.js';
    const ENGINE_DEPTH = 12;
    const ENGINE_MOVE_TIME_MS = 1200;
    const ELO_UI_MIN = 1350;
    const ELO_UI_MAX = 3190;
    // Analysis engine: same depth as play, slightly tighter time budget so
    // the per-move evaluation lands quickly; PV display is truncated.
    const ANALYSIS_DEPTH = 12;
    const ANALYSIS_MOVE_TIME_MS = 1000;
    const PV_DISPLAY_MOVES = 8;
    // Right-side info panel geometry + shared styles.
    const PANEL_WIDTH = 236;
    const MONO_FONT =
      'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const PANEL_HEADER_STYLE = {
      color: 'var(--dsw-alias-label-secondary)',
      fontSize: 11,
      letterSpacing: 0.3,
    };

    // ------------------------------------------------------------------
    // Futuristic robotic-terminal restyle of the Chess Lite panel. Rendered
    // as a <style> element that exists only while the panel is mounted, and
    // every rule is scoped under [data-cl-terminal] (the panel root), so no
    // other game or plugin is touched. The data-cl-* attributes used as
    // selectors are style-only markers; no game logic depends on them.
    // The board is a <canvas>, so its pixels and pieces are untouched by
    // CSS; the move list keeps its own inline monospace stack.
    // ------------------------------------------------------------------
    const CL_TERMINAL_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,200..800&family=Space+Mono:wght@400;700&display=swap');

[data-cl-terminal] {
  --cl-mono: 'Space Mono', ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace;
  --cl-disp: 'Bricolage Grotesque', 'Inter', var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Helvetica, Arial, sans-serif);
  --cl-edge: var(--dsw-alias-border-l1);
  font-family: var(--cl-disp);
  background:
    repeating-linear-gradient(0deg, transparent 0 23px, color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent) 23px 24px),
    repeating-linear-gradient(90deg, transparent 0 23px, color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent) 23px 24px),
    var(--dsw-alias-bg-base);
  border: 1px solid var(--dsw-alias-border-l1);
  box-sizing: border-box;
}

/* Buttons: Local / Stockfish / Online opponent modes, Analyze, Play as
   (White/Black), Undo and New game. Uppercase 11.5px bold Space Mono with
   8px cuts at top-left and bottom-right; the cut diagonals get an edge
   stroke (straight edges keep their 1px border). Selected buttons take the
   brand color. */
[data-cl-terminal] [data-cl-act] {
  font-family: var(--cl-mono) !important;
  font-size: 11.5px !important;
  font-weight: 700 !important;
  text-transform: uppercase !important;
  letter-spacing: 0.5px !important;
  color: var(--dsw-alias-label-primary) !important;
  border-radius: 0 !important;
  border: 1px solid var(--cl-edge) !important;
  background-color: var(--dsw-alias-bg-layer-2) !important;
  clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
  background-origin: border-box !important;
  background-repeat: no-repeat, no-repeat !important;
  background-position: top left, bottom right !important;
  background-size: 8px 8px, 8px 8px !important;
  background-image:
    linear-gradient(135deg, transparent calc(50% - 1px), var(--cl-edge) calc(50% - 1px), var(--cl-edge) calc(50% + 1px), transparent calc(50% + 1px)),
    linear-gradient(135deg, transparent calc(50% - 1px), var(--cl-edge) calc(50% - 1px), var(--cl-edge) calc(50% + 1px), transparent calc(50% + 1px)) !important;
}

[data-cl-terminal] [data-cl-act][data-cl-sel] {
  --cl-edge: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary) !important;
  background-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, var(--dsw-alias-bg-layer-2)) !important;
}

[data-cl-terminal] [data-cl-act]:hover:not(:disabled) {
  --cl-edge: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l1));
  background-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-2)) !important;
}

/* Labels: 10.5px uppercase notched tags with a 3px brand-color left bar.
   Only hooked labels (Opponent, Play as, Strength, Moves) match; the
   instruction sentence carries no hook and stays untagged. */
[data-cl-terminal] [data-cl-tag] {
  display: inline-flex !important;
  align-items: center !important;
  align-self: flex-start !important;
  font-family: var(--cl-mono) !important;
  font-size: 10.5px !important;
  font-weight: 700 !important;
  text-transform: uppercase !important;
  letter-spacing: 0.9px !important;
  line-height: 1.5 !important;
  color: var(--dsw-alias-label-secondary) !important;
  padding: 3px 10px !important;
  border-left: 3px solid var(--dsw-alias-brand-primary) !important;
  border-radius: 0 !important;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 75%, transparent) !important;
  clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);
}

/* Keyboard focus: inset 2px outline. */
[data-cl-terminal] button:focus-visible,
[data-cl-terminal] input:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary) !important;
  outline-offset: -2px !important;
}
`;

    // The host half serves public/ document-relatively, like every other
    // plugin route; resolve against the document base so the worker URL
    // always matches the page origin.
    function engineWorkerUrl() {
      return new URL(ENGINE_WORKER_PATH, document.baseURI).href;
    }

    // ------------------------------------------------------------------
    // FEN generation and Stockfish move handling.
    // ------------------------------------------------------------------
    // The FEN reports the tracked castling rights (KQkq), so Stockfish can
    // castle; en passant is not implemented and the ep field stays "-".
    // applyEngineMove validates every move against the local ruleset.
    function boardToFen(g) {
      let fen = '';
      for (let y = 0; y < N; y++) {
        let empty = 0;
        for (let x = 0; x < N; x++) {
          const p = g.board[y * N + x];
          if (p === null) {
            empty++;
            continue;
          }
          if (empty > 0) {
            fen += String(empty);
            empty = 0;
          }
          fen += p;
        }
        if (empty > 0) fen += String(empty);
        if (y < N - 1) fen += '/';
      }
      const turn = g.phase === 'white' ? 'w' : 'b';
      const c = g.castling;
      const castle =
        c == null
          ? '-'
          : (c.wk ? 'K' : '') + (c.wq ? 'Q' : '') + (c.bk ? 'k' : '') + (c.bq ? 'q' : '') || '-';
      return `${fen} ${turn} ${castle} - ${g.halfmove} ${g.fullmove}`;
    }

    // Parse a UCI move ("e2e4", "e7e8q", castling "e1g1") into board
    // coordinates. Board y = 0 is rank 8.
    function parseUciMove(uci) {
      const m = /^([a-h])([1-8])([a-h])([1-8])([qrbn])?$/i.exec(String(uci).trim());
      if (!m) return null;
      return {
        fx: m[1].charCodeAt(0) - 97,
        fy: 8 - Number(m[2]),
        tx: m[3].charCodeAt(0) - 97,
        ty: 8 - Number(m[4]),
        promo: m[5] ? m[5].toLowerCase() : false,
      };
    }

    // Attach the rook slide descriptor for a king moving two files
    // (castling): kingside h->f, queenside a->d.
    function attachCastleRook(m) {
      m.rook =
        m.tx > m.fx
          ? { fx: m.fx + 3, fy: m.fy, tx: m.fx + 1, ty: m.fy }
          : { fx: m.fx - 4, fy: m.fy, tx: m.fx - 1, ty: m.fy };
    }

    // Apply a Stockfish move to the board. Returns false when the move is
    // not representable in this ruleset; the caller then falls back to a
    // legal move.
    function applyEngineMove(g, uci) {
      const parsed = parseUciMove(uci);
      if (!parsed) return false;
      const side = g.phase === 'white' ? 'w' : 'b';
      const piece = g.board[parsed.fy * N + parsed.fx];
      if (piece === null || colorOf(piece) !== side) return false;
      const m = parsed;
      const t = piece.toLowerCase();
      // Promotions always carry a piece; default to queen defensively.
      if (t === 'p' && (m.ty === 0 || m.ty === N - 1) && !m.promo) m.promo = true;
      // Castling: a king moving two files also slides its rook.
      if (t === 'k' && Math.abs(m.tx - m.fx) === 2) attachCastleRook(m);
      // Defensive en passant: a pawn diagonal onto an empty square.
      if (t === 'p' && m.tx !== m.fx && g.board[m.ty * N + m.tx] === null) m.ep = true;
      if (!m.ep) {
        // Validate against this ruleset's legal moves (castling included —
        // the engine only castles when the FEN rights allow it, so this
        // mainly guards against desync).
        const ok = legalMoves(g.board, side, g.castling).some(
          (lm) =>
            lm.fx === m.fx &&
            lm.fy === m.fy &&
            lm.tx === m.tx &&
            lm.ty === m.ty &&
            Boolean(lm.promo) === Boolean(m.promo),
        );
        if (!ok) return false;
      }
      commitMove(g, m);
      return true;
    }

    // ------------------------------------------------------------------
    // Move notation (SAN-style; castling supported, en passant is not).
    // ------------------------------------------------------------------
    // Base SAN for a move on the PRE-move board: piece letter, disambiguation
    // when two pieces of the same type can reach the same square, capture
    // 'x', promotion '=Q', castling 'O-O'/'O-O-O'. The caller appends
    // '+'/'#' once the post-move board exists (check/mate depend on it).
    function moveToSan(board, m, side) {
      const piece = board[m.fy * N + m.fx];
      if (piece === null) return '?';
      const t = piece.toLowerCase();
      const dest = FILES[m.tx] + String(N - m.ty);
      const fromFile = FILES[m.fx];
      const capture = board[m.ty * N + m.tx] !== null || Boolean(m.ep);
      if (t === 'p') {
        let san = capture ? `${fromFile}x${dest}` : dest;
        if (m.promo) {
          const ch = m.promo === true ? 'q' : m.promo;
          san += `=${String(ch).toUpperCase()}`;
        }
        return san;
      }
      // Castling: a king moving two files toward its rook.
      if (t === 'k' && Math.abs(m.tx - m.fx) === 2) {
        return m.tx > m.fx ? 'O-O' : 'O-O-O';
      }
      // Disambiguate among other legal moves of the same piece type to the
      // same destination: file, then rank, then both when still ambiguous.
      let dis = '';
      const rivals = legalMoves(board, side).filter(
        (o) =>
          o.tx === m.tx &&
          o.ty === m.ty &&
          !(o.fx === m.fx && o.fy === m.fy) &&
          colorOf(board[o.fy * N + o.fx]) === side &&
          board[o.fy * N + o.fx].toLowerCase() === t,
      );
      if (rivals.length > 0) {
        const sameFile = rivals.some((o) => o.fx === m.fx);
        const sameRank = rivals.some((o) => o.fy === m.fy);
        if (!sameFile) dis = fromFile;
        else if (!sameRank) dis = String(N - m.fy);
        else dis = fromFile + String(N - m.fy);
      }
      return t.toUpperCase() + dis + (capture ? 'x' : '') + dest;
    }

    // Convert a UCI principal variation to SAN strings by replaying it on a
    // scratch board from `board`/`phase`. Stops at the first move the
    // position cannot represent (defensive; the engine only sees real
    // positions). Promotion replays as queen — display-only approximation.
    // `castling` (optional) seeds the rights simulation so check/mate
    // suffixes and castling replays stay in sync with the real game.
    function pvToSan(board, phase, pv, maxMoves, castling) {
      const out = [];
      let b = board.slice();
      let side = phase === 'white' ? 'w' : 'b';
      let rights = castling ? { ...castling } : null;
      for (const uci of pv.slice(0, maxMoves)) {
        const m = parseUciMove(uci);
        if (!m) break;
        const piece = b[m.fy * N + m.fx];
        if (piece === null || colorOf(piece) !== side) break;
        // King moving two files: replay castling so the rook stays in sync.
        if (piece.toLowerCase() === 'k' && Math.abs(m.tx - m.fx) === 2) {
          attachCastleRook(m);
        }
        const post = applyMove(b, m);
        const opp = side === 'w' ? 'b' : 'w';
        const oppInCheck = inCheck(post, opp);
        let san = moveToSan(b, m, side);
        const nextRights = nextCastling(rights, b, m);
        if (oppInCheck) san += hasLegalMove(post, opp, nextRights) ? '+' : '#';
        out.push(san);
        b = post;
        rights = nextRights;
        side = opp;
      }
      return out;
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | over
        outcome: null, // 'whiteWon' | 'blackWon' | 'draw'
        frame: 0,
        board: startBoard(),
        phase: 'white', // side to move: 'white' | 'black'
        mode: 'local', // 'local' (pass-and-play) | 'engine' (vs Stockfish) | 'online' (vs a remote human)
        playerColor: 'w', // color the human plays in engine mode
        onlineColor: null, // 'w' | 'b' assigned by the seat lottery in online mode
        net: null, // live P2P Relay session ({room, channel, status, …} or null)
        elo: 1800, // Stockfish rating target (UI range 1350..3190)
        sel: null, // {x, y} selected piece
        legal: [], // legal destination moves for the selected piece
        lastMove: null,
        anim: null, // {fx, fy, tx, ty, piece, t}
        cursor: { x: 3, y: 4 },
        pressed: { start: false },
        history: [], // pre-move snapshots for undo
        moves: [], // played-move records for the history strip (SAN + evals)
        pendingAnalyze: false, // set by moves/undo/new game; drained by the frame loop
        halfmove: 0, // halfmove clock, carried into the FEN
        fullmove: 1, // fullmove number, carried into the FEN
        castling: { wk: true, wq: true, bk: true, bq: true }, // rights per side
        engineGen: 0, // bumped to invalidate stale engine results
        engineCtl: null, // engine controller (installed by the panel)
      };
      return g;
    }

    // The phase name the human is responsible for right now.
    function humanPhase(g) {
      if (g.mode === 'local') return g.phase;
      if (g.mode === 'online') {
        return g.onlineColor === 'b' ? 'black' : 'white';
      }
      return g.playerColor === 'w' ? 'white' : 'black';
    }

    // True when it is the engine's turn to move.
    function isEngineSide(g) {
      return g.mode === 'engine' && g.phase !== humanPhase(g);
    }

    // True when a human may interact with the board right now.
    function humanCanMove(g) {
      if (g.state !== 'playing' || g.anim) return false;
      if (g.mode === 'online') {
        // Until the seat handshake assigns a color there is no "my" side.
        return g.onlineColor !== null && g.phase === humanPhase(g);
      }
      return g.phase === humanPhase(g);
    }

    function startGame(g) {
      g.state = 'playing';
      g.outcome = null;
      g.board = startBoard();
      g.phase = 'white';
      g.sel = null;
      g.legal = [];
      g.lastMove = null;
      g.anim = null;
      g.cursor = { x: 3, y: 4 };
      g.history = [];
      g.moves = [];
      g.pendingAnalyze = true; // re-evaluate the fresh opening position
      g.halfmove = 0;
      g.fullmove = 1;
      g.castling = { wk: true, wq: true, bk: true, bq: true };
      g.engineCtl?.cancel();
    }

    function selectAt(g, x, y) {
      const side = g.phase === 'white' ? 'w' : 'b';
      const piece = g.board[y * N + x];
      if (piece === null || colorOf(piece) !== side) {
        g.sel = null;
        g.legal = [];
        return;
      }
      g.sel = { x, y };
      g.legal = legalMoves(g.board, side, g.castling).filter(
        (m) => m.fx === x && m.fy === y,
      );
    }

    function tryMoveTo(g, x, y) {
      const m = g.legal.find((mv) => mv.tx === x && mv.ty === y);
      if (!m) return false;
      commitMove(g, m);
      return true;
    }

    // Snapshot for undo (taken before a move mutates the state).
    function snapshot(g) {
      return {
        board: g.board.slice(),
        phase: g.phase,
        state: g.state,
        outcome: g.outcome,
        lastMove: g.lastMove,
        halfmove: g.halfmove,
        fullmove: g.fullmove,
        castling: g.castling ? { ...g.castling } : null,
      };
    }

    function restore(g, s) {
      g.board = s.board;
      g.phase = s.phase;
      g.state = s.state;
      g.outcome = s.outcome;
      g.lastMove = s.lastMove;
      g.halfmove = s.halfmove;
      g.fullmove = s.fullmove;
      g.castling = s.castling ? { ...s.castling } : null;
    }

    // Undo: pop one ply; in engine mode also pop the engine's reply so the
    // human is to move again. Cancels any in-flight engine search.
    function undo(g) {
      if (g.state === 'menu' || g.history.length === 0) return;
      g.engineCtl?.cancel();
      g.sel = null;
      g.legal = [];
      g.anim = null;
      restore(g, g.history.pop());
      g.moves.pop();
      if (g.mode === 'engine' && g.phase !== humanPhase(g) && g.history.length > 0) {
        restore(g, g.history.pop());
        g.moves.pop();
      }
      g.pendingAnalyze = true; // re-evaluate the restored position
    }

    /**
     * Commit a move. `m` is {fx, fy, tx, ty, promo} where promo is false,
     * true (queen), or a promotion piece character; optional `rook`
     * {fx, fy, tx, ty} carries the rook's slide for castling, and `ep`
     * marks an en passant capture. Castling rights are updated from the
     * pre-move board and snapshotted for undo. `broadcast` (online mode
     * only) relays the move to the remote peer; remote replays pass
     * `false` so they are never echoed back.
     */
    function commitMove(g, m, broadcast = true) {
      const pre = snapshot(g);
      g.history.push(pre);
      if (g.history.length > 512) g.history.shift();
      if (g.moves.length > 512) g.moves.shift(); // keep the two logs aligned
      const piece = g.board[m.fy * N + m.fx];
      const mover = colorOf(piece);
      // SAN needs the pre-move board (piece identity + disambiguation);
      // the check/mate suffix is appended once the board has mutated.
      const baseSan = moveToSan(pre.board, m, mover);
      const rec = {
        mover,
        san: baseSan,
        fx: m.fx,
        fy: m.fy,
        tx: m.tx,
        ty: m.ty,
        promo: m.promo || false,
        evalCp: null, // analysis fills these in (White's perspective)
        evalMate: null,
      };
      let dest = piece;
      if (m.promo) {
        const ch = m.promo === true ? 'q' : m.promo;
        dest = mover === 'w' ? ch.toUpperCase() : ch;
      }
      const epCapture = Boolean(m.ep);
      const captured = g.board[m.ty * N + m.tx] !== null || epCapture;
      g.board[m.ty * N + m.tx] = dest;
      g.board[m.fy * N + m.fx] = null;
      if (epCapture) g.board[m.fy * N + m.tx] = null; // pawn beside destination
      if (m.rook) {
        g.board[m.rook.ty * N + m.rook.tx] = g.board[m.rook.fy * N + m.rook.fx];
        g.board[m.rook.fy * N + m.rook.fx] = null;
      }
      g.castling = nextCastling(g.castling, pre.board, m);
      g.halfmove = piece.toLowerCase() === 'p' || captured ? 0 : g.halfmove + 1;
      if (g.phase === 'black') g.fullmove++;
      g.lastMove = m;
      g.anim = {
        fx: m.fx,
        fy: m.fy,
        tx: m.tx,
        ty: m.ty,
        piece,
        t: 0,
        rook: m.rook
          ? {
              ...m.rook,
              piece: g.board[m.rook.ty * N + m.rook.tx],
            }
          : null,
      };
      g.sel = null;
      g.legal = [];
      const opp = g.phase === 'white' ? 'black' : 'white';
      const oppColor = opp === 'white' ? 'w' : 'b';
      const oppInCheck = inCheck(g.board, oppColor);
      if (!hasLegalMove(g.board, oppColor, g.castling)) {
        g.state = 'over';
        g.outcome = oppInCheck
          ? mover === 'w'
            ? 'whiteWon'
            : 'blackWon'
          : 'draw';
        rec.san = baseSan + (oppInCheck ? '#' : '');
        g.moves.push(rec);
        g.pendingAnalyze = true;
        broadcastMove(g, m, broadcast);
        return;
      }
      g.phase = opp;
      rec.san = baseSan + (oppInCheck ? '+' : '');
      g.moves.push(rec);
      g.pendingAnalyze = true;
      broadcastMove(g, m, broadcast);
    }

    // Relay a locally committed move to the peer. Rook slides (castling)
    // and en passant are reconstructed by the receiver from its own
    // legal-move table — identical on both peers — so only the king's
    // from/to squares and the promotion flag need to travel.
    function broadcastMove(g, m, broadcast) {
      if (!broadcast || g.mode !== 'online') return;
      const net = g.net;
      if (!net || !net.connected || !net.channel) return;
      try {
        net.channel.send({
          t: 'move',
          fx: m.fx,
          fy: m.fy,
          tx: m.tx,
          ty: m.ty,
          promo: Boolean(m.promo),
        });
      } catch {
        // A dead data channel surfaces through onPeerLeave.
      }
    }

    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        if (g.anim) {
          g.anim.t++;
          if (g.anim.t >= ANIM_TICKS) g.anim = null;
        } else if (g.engineCtl) {
          g.engineCtl.tick();
        }
      } else if (g.pressed.start) {
        if (g.mode === 'online') {
          // Online: a restart only makes sense (and only syncs) while a
          // peer is seated.
          if (g.net && g.net.connected) newGameOnline(g);
        } else {
          startGame(g);
        }
      }
      g.pressed.start = false;
    }

    // ------------------------------------------------------------------
    // Online (remote) play over the P2P Relay bridge.
    // ------------------------------------------------------------------
    // Chess Lite can hand the board to a second human through the
    // dsh-plugin-p2p-relay bridge (the `window.dshP2P` global, or its ES
    // module when the global has not loaded yet). Both peers join the same
    // room id + password; seats are decided by a random lottery exchanged
    // in `hello` messages (lower seat plays White), then every committed
    // move is replayed verbatim on the far side. The rules engine is
    // deterministic and identical on both peers, so replaying a legal move
    // keeps the two boards in lockstep; an illegal or out-of-order message
    // triggers a bounded full-state resync instead.

    const ONLINE_APP_ID = 'dsh-chess-lite';
    const ONLINE_NAMESPACE = 'chess'; // <= 12 bytes per the bridge contract
    // Resolved relative to the document so the bridge is found both at the
    // domain root (Harness web UI) and on subpath hosts (GitHub Pages sites
    // like https://user.github.io/<repo>/), where a leading-slash absolute
    // path would escape the site and 404.
    const BRIDGE_URL = new URL(
      'plugins/@local/dsh-plugin-p2p-relay/public/p2p-bridge.js',
      document.baseURI,
    ).href;
    const IDLE_NET_VIEW = { status: 'idle', color: null, peerLeft: false, error: null };

    // Resolve the bridge: prefer the global the relay plugin exposes, fall
    // back to importing its module directly (which also registers the
    // global), then re-check the global in case it loaded meanwhile.
    async function loadOnlineBridge() {
      if (typeof window !== 'undefined') {
        if (window.dshP2P && typeof window.dshP2P.joinRoom === 'function') {
          return window.dshP2P;
        }
        try {
          const mod = await import(BRIDGE_URL);
          const api = mod && mod.default ? mod.default : mod;
          if (api && typeof api.joinRoom === 'function') return api;
        } catch {
          // Fall through to the global re-check below.
        }
        if (window.dshP2P && typeof window.dshP2P.joinRoom === 'function') {
          return window.dshP2P;
        }
      }
      throw new Error('P2P Relay bridge is unavailable — enable the dsh-plugin-p2p-relay bundle');
    }

    function onlineRandomSeat() {
      return Math.floor(Math.random() * 0x7fffffff) + 1;
    }

    // True when the board accepts input in the current mode. Online play
    // only becomes interactive once a seat has been assigned to a live peer.
    function onlineReady(g) {
      return g.mode !== 'online' || !!(g.net && g.net.connected);
    }

    function sendHello(g) {
      const net = g.net;
      if (!net || !net.channel) return;
      try {
        net.channel.send({ t: 'hello', seat: net.mySeat });
      } catch {
        // A dead data channel surfaces through onPeerLeave; nothing else to do.
      }
    }

    // Pop `n` plies (undo snapshots + move records) off the game.
    function popPlies(g, n) {
      let popped = 0;
      for (let i = 0; i < n && g.history.length > 0; i++) {
        restore(g, g.history.pop());
        g.moves.pop();
        popped++;
      }
      if (popped > 0) {
        g.sel = null;
        g.legal = [];
        g.anim = null;
        g.pendingAnalyze = true;
      }
      return popped;
    }

    // Undo in online mode: always rewind to the requester's turn — two
    // plies when the opponent just moved (taking back the last exchange),
    // one ply right after our own move — and ask the peer to rewind the
    // same amount so both sides stay in lockstep.
    function undoOnline(g) {
      const net = g.net;
      if (g.state === 'menu' || g.history.length === 0) return;
      if (!net || !net.connected) {
        undo(g);
        return;
      }
      const myPhase = g.onlineColor === 'w' ? 'white' : 'black';
      const wanted = g.phase === myPhase ? 2 : 1;
      const n = Math.min(wanted, g.history.length);
      popPlies(g, n);
      try {
        net.channel.send({ t: 'undo', plies: n });
      } catch {
        // Peer gone; the local rewind still stands.
      }
    }

    // Restart in online mode: reset locally and ask the peer to do the
    // same. Seats (colors) persist for the whole room session.
    function newGameOnline(g) {
      startGame(g);
      const net = g.net;
      if (net && net.channel) {
        try {
          net.channel.send({ t: 'newGame' });
        } catch {
          // Peer gone; the local restart still stands.
        }
      }
    }

    // Full-state snapshot for resync (board, clocks, move log). Undo
    // history cannot be reconstructed from a snapshot, so it is dropped.
    function serializeState(g) {
      return {
        board: g.board.slice(),
        phase: g.phase,
        state: g.state,
        outcome: g.outcome,
        lastMove: g.lastMove ? { ...g.lastMove } : null,
        halfmove: g.halfmove,
        fullmove: g.fullmove,
        castling: g.castling ? { ...g.castling } : null,
        moves: g.moves.map((rec) => ({ ...rec })),
      };
    }

    function applyState(g, s) {
      if (!s || !Array.isArray(s.board) || s.board.length !== N * N) return;
      g.board = s.board.slice();
      g.phase = s.phase === 'black' ? 'black' : 'white';
      g.state =
        s.state === 'over' ? 'over' : s.state === 'menu' ? 'menu' : 'playing';
      g.outcome =
        s.outcome === 'whiteWon' || s.outcome === 'blackWon' || s.outcome === 'draw'
          ? s.outcome
          : null;
      g.lastMove =
        s.lastMove && typeof s.lastMove === 'object' ? { ...s.lastMove } : null;
      g.halfmove = Number.isFinite(s.halfmove) ? s.halfmove : 0;
      g.fullmove = Number.isFinite(s.fullmove) ? s.fullmove : 1;
      g.castling =
        s.castling && typeof s.castling === 'object'
          ? { ...s.castling }
          : { wk: true, wq: true, bk: true, bq: true };
      g.moves = Array.isArray(s.moves)
        ? s.moves
            .filter((r) => r && typeof r.san === 'string')
            .map((r) => ({ ...r }))
        : [];
      g.history = []; // not reconstructible from a snapshot; undo until a new game
      g.sel = null;
      g.legal = [];
      g.anim = null;
      g.pendingAnalyze = true;
    }

    // Ask the peer for a full-state snapshot, at most once every 5s so a
    // disagreement cannot turn into a message storm.
    function requestSync(g) {
      const net = g.net;
      if (!net || !net.channel) return;
      const now = Date.now();
      if (now - net.lastSyncReq < 5000) return;
      net.lastSyncReq = now;
      try {
        net.channel.send({ t: 'syncReq' });
      } catch {
        // Peer gone.
      }
    }

    // Replay one opponent move. The move must be legal for the side to move
    // (which must be the peer); anything else means the boards diverged and
    // a resync is requested. Castling rook slides and en passant are
    // reconstructed from the local legal-move table, which is identical on
    // both peers.
    function applyRemoteMove(g, msg) {
      const net = g.net;
      if (!net || g.mode !== 'online' || g.state !== 'playing' || g.anim) return;
      if (g.onlineColor === null) return;
      const side = g.phase === 'white' ? 'w' : 'b';
      if (side === g.onlineColor) return; // our own ply echoed back; ignore
      const fx = msg.fx;
      const fy = msg.fy;
      const tx = msg.tx;
      const ty = msg.ty;
      const valid = (v) => Number.isInteger(v) && v >= 0 && v < N;
      if (!valid(fx) || !valid(fy) || !valid(tx) || !valid(ty)) {
        requestSync(g);
        return;
      }
      const cand = legalMoves(g.board, side, g.castling).find(
        (mv) =>
          mv.fx === fx &&
          mv.fy === fy &&
          mv.tx === tx &&
          mv.ty === ty &&
          Boolean(mv.promo) === Boolean(msg.promo),
      );
      if (!cand) {
        requestSync(g);
        return;
      }
      commitMove(g, cand, false);
    }

    // Handle one decoded bridge message. `notify` re-syncs the React view.
    function handleOnlineMessage(g, msg, meta, notify) {
      const net = g.net;
      if (!net || !msg || typeof msg !== 'object') return;
      switch (msg.t) {
        case 'hello': {
          net.peerLeft = false;
          if (typeof msg.seat === 'number') net.peerSeat = msg.seat;
          if (
            net.myColor === null &&
            net.mySeat !== null &&
            net.peerSeat !== null
          ) {
            if (net.mySeat === net.peerSeat) {
              // Tie: reroll locally, ask the peer to do the same, and
              // announce the new seat so both sides end up comparing the
              // same pair of numbers.
              net.mySeat = onlineRandomSeat();
              try {
                net.channel.send({ t: 'reroll' });
              } catch {
                // Peer gone.
              }
              sendHello(g);
            } else {
              net.myColor = net.mySeat < net.peerSeat ? 'w' : 'b';
              g.onlineColor = net.myColor;
              net.connected = true;
              net.status = 'connected';
              startGame(g); // seats decided: deal the first game
            }
          }
          // Answer a hello we may have missed (simultaneous joins). Only
          // the first hello per peer triggers an answer, so the exchange
          // always terminates.
          if (!net.helloExchanged) {
            net.helloExchanged = true;
            sendHello(g);
          }
          if (notify) notify();
          break;
        }
        case 'reroll': {
          if (net.myColor === null) {
            net.mySeat = onlineRandomSeat();
            sendHello(g);
          }
          break;
        }
        case 'move': {
          applyRemoteMove(g, msg);
          break;
        }
        case 'undo': {
          popPlies(g, Number(msg.plies) > 0 ? Math.floor(Number(msg.plies)) : 1);
          break;
        }
        case 'newGame': {
          startGame(g);
          break;
        }
        case 'syncReq': {
          if (net.channel) {
            try {
              net.channel.send({ t: 'sync', state: serializeState(g) });
            } catch {
              // Peer gone.
            }
          }
          break;
        }
        case 'sync': {
          // Only the side that requested a snapshot applies it, and only
          // shortly after asking — everyone else ignores stray snapshots.
          if (Date.now() - net.lastSyncReq < 15000) {
            applyState(g, msg.state);
            if (notify) notify();
          }
          break;
        }
        default:
          break;
      }
    }

    // Join (or create) a room and wire the message plumbing. Failures land
    // on net.status 'error' with a message on net.error.
    async function connectOnline(g, roomId, password, notify) {
      await disconnectOnline(g);
      g.onlineColor = null;
      const net = {
        roomId,
        status: 'joining',
        mySeat: onlineRandomSeat(),
        myColor: null,
        peerSeat: null,
        peerLeft: false,
        connected: false,
        helloExchanged: false,
        lastSyncReq: 0,
        error: null,
        room: null,
        bridge: null,
        channel: null,
        unsub: [],
      };
      g.net = net;
      if (notify) notify();
      try {
        const bridge = await loadOnlineBridge();
        if (g.net !== net) return; // superseded by a newer attempt
        const room = await bridge.joinRoom({
          appId: ONLINE_APP_ID,
          roomId,
          password: password || undefined,
          maxUsers: 2,
        });
        if (g.net !== net) {
          try {
            await bridge.leaveRoom(room);
          } catch {
            // Best effort.
          }
          return;
        }
        net.room = room;
        net.bridge = bridge;
        net.channel = bridge.createChannel(room, ONLINE_NAMESPACE);
        net.unsub.push(
          net.channel.onReceive((msg, meta) => {
            if (g.net !== net) return;
            handleOnlineMessage(g, msg, meta, notify);
          }),
        );
        net.unsub.push(
          bridge.onPeerJoin(room, () => {
            if (g.net !== net) return;
            net.peerLeft = false;
            net.helloExchanged = false;
            if (!net.connected) net.status = 'waiting';
            sendHello(g);
            if (notify) notify();
          }),
        );
        net.unsub.push(
          bridge.onPeerLeave(room, () => {
            if (g.net !== net) return;
            net.peerLeft = true;
            net.connected = false;
            net.myColor = null;
            net.peerSeat = null;
            net.helloExchanged = false;
            g.onlineColor = null;
            net.status = 'waiting';
            if (notify) notify();
          }),
        );
        // Identity is not required for messaging; kick it off so the panel
        // can show it later, but never block the session on it.
        if (room.selfPromise) {
          room.selfPromise.then(() => {
            if (g.net === net && notify) notify();
          });
        }
        net.status = 'waiting';
        sendHello(g);
        if (notify) notify();
      } catch (err) {
        if (g.net !== net) return;
        net.status = 'error';
        net.error = err instanceof Error ? err.message : String(err);
        if (notify) notify();
      }
    }

    // Tear the current session down (best effort, never throws).
    async function disconnectOnline(g) {
      const net = g.net;
      g.net = null;
      if (!net) return;
      for (const un of net.unsub) {
        try {
          un();
        } catch {
          // Already gone.
        }
      }
      net.unsub = [];
      net.channel = null;
      if (net.room) {
        try {
          if (net.bridge) await net.bridge.leaveRoom(net.room);
          else if (typeof net.room.leave === 'function') await net.room.leave();
        } catch {
          // Best effort.
        }
      }
    }

    // ------------------------------------------------------------------
    // Captured material.
    // ------------------------------------------------------------------
    // Material points lost by each side (diff > 0 favors white).
    function capturedInfo(g) {
      let whiteLost = 0;
      let blackLost = 0;
      for (const t of ['q', 'r', 'b', 'n', 'p']) {
        let blackOnBoard = 0;
        let whiteOnBoard = 0;
        for (const p of g.board) {
          if (p === null || p.toLowerCase() !== t) continue;
          if (colorOf(p) === 'b') blackOnBoard++;
          else whiteOnBoard++;
        }
        blackLost += (START_COUNT[t] - blackOnBoard) * VALUE[t];
        whiteLost += (START_COUNT[t] - whiteOnBoard) * VALUE[t];
      }
      return { whiteLost, blackLost, diff: blackLost - whiteLost };
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;
    const checkBlinkOn = (g) => (g.frame >> 3) % 2 === 0;

    function drawBoardCells(ctx, g) {
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const light = (x + y) % 2 === 0;
          ctx.fillStyle = light ? '#2a3448' : '#1a2233';
          ctx.fillRect(x * CELL, HUD_H + y * CELL, CELL, CELL);
        }
      }
      // Last-move highlight (castling: king and rook squares too).
      if (g.lastMove) {
        ctx.fillStyle = 'rgba(255, 210, 62, 0.16)';
        ctx.fillRect(g.lastMove.fx * CELL, HUD_H + g.lastMove.fy * CELL, CELL, CELL);
        ctx.fillRect(g.lastMove.tx * CELL, HUD_H + g.lastMove.ty * CELL, CELL, CELL);
        if (g.lastMove.rook) {
          ctx.fillRect(g.lastMove.rook.fx * CELL, HUD_H + g.lastMove.rook.fy * CELL, CELL, CELL);
          ctx.fillRect(g.lastMove.rook.tx * CELL, HUD_H + g.lastMove.rook.ty * CELL, CELL, CELL);
        }
      }
      // Selected piece glow + outline (kept bold so it reads on touch).
      if (g.sel) {
        ctx.fillStyle = 'rgba(90, 200, 250, 0.28)';
        ctx.fillRect(g.sel.x * CELL, HUD_H + g.sel.y * CELL, CELL, CELL);
        ctx.strokeStyle = 'rgba(90, 200, 250, 0.9)';
        ctx.lineWidth = 2;
        ctx.strokeRect(
          g.sel.x * CELL + 1,
          HUD_H + g.sel.y * CELL + 1,
          CELL - 2,
          CELL - 2,
        );
      }
      // Check indicator: flashing red border on the king's square.
      if (g.state === 'playing') {
        const side = g.phase === 'white' ? 'w' : 'b';
        if (inCheck(g.board, side)) {
          const king = findKing(g.board, side);
          if (king && checkBlinkOn(g)) {
            ctx.strokeStyle = '#ff4d5a';
            ctx.lineWidth = 3;
            ctx.strokeRect(
              king.x * CELL + 1.5,
              HUD_H + king.y * CELL + 1.5,
              CELL - 3,
              CELL - 3,
            );
          }
        }
      }
      // Legal destination dots / capture rings.
      for (const m of g.legal) {
        const cx = m.tx * CELL + CELL / 2;
        const cy = HUD_H + m.ty * CELL + CELL / 2;
        if (m.capture) {
          ctx.strokeStyle = 'rgba(255, 120, 120, 0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, CELL / 2 - 5, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(140, 220, 160, 0.75)';
          ctx.beginPath();
          ctx.arc(cx, cy, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Keyboard cursor.
      if (humanCanMove(g)) {
        ctx.strokeStyle = 'rgba(232, 234, 240, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(
          g.cursor.x * CELL + 1,
          HUD_H + g.cursor.y * CELL + 1,
          CELL - 2,
          CELL - 2,
        );
      }
    }

    function drawPiece(ctx, piece, x, y) {
      const white = colorOf(piece) === 'w';
      const cx = x * CELL + CELL / 2;
      const cy = HUD_H + y * CELL + CELL / 2 + 2;
      ctx.font = '40px "Segoe UI Symbol", "Noto Sans Symbols 2", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 1.4;
      if (white) {
        ctx.fillStyle = '#e8eaf0';
        ctx.strokeStyle = 'rgba(13, 17, 23, 0.7)';
      } else {
        ctx.fillStyle = '#0d1117';
        ctx.strokeStyle = 'rgba(190, 205, 230, 0.6)';
      }
      const glyph = GLYPHS[piece.toLowerCase()];
      ctx.strokeText(glyph, cx, cy);
      ctx.fillText(glyph, cx, cy);
    }

    function drawPieces(ctx, g) {
      const anim = g.anim;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const piece = g.board[y * N + x];
          if (piece === null) continue;
          if (anim && x === anim.tx && y === anim.ty) continue; // drawn sliding
          // Castling: the rook slides too, so skip its destination.
          if (anim && anim.rook && x === anim.rook.tx && y === anim.rook.ty) continue;
          drawPiece(ctx, piece, x, y);
        }
      }
      if (anim) {
        const k = Math.min(1, anim.t / ANIM_TICKS);
        const ease = k * (2 - k); // ease-out
        const x = anim.fx + (anim.tx - anim.fx) * ease;
        const y = anim.fy + (anim.ty - anim.fy) * ease;
        drawPiece(ctx, anim.piece, x, y);
        if (anim.rook) {
          const rx = anim.rook.fx + (anim.rook.tx - anim.rook.fx) * ease;
          const ry = anim.rook.fy + (anim.rook.ty - anim.rook.fy) * ease;
          drawPiece(ctx, anim.rook.piece, rx, ry);
        }
      }
    }

    function drawLabels(ctx) {
      ctx.font = '9px "Segoe UI", system-ui, sans-serif';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(159, 179, 209, 0.5)';
      ctx.textAlign = 'right';
      for (let x = 0; x < N; x++) {
        ctx.fillText(FILES[x], (x + 1) * CELL - 3, H - 4);
      }
      ctx.textAlign = 'left';
      for (let y = 0; y < N; y++) {
        ctx.fillText(String(8 - y), 3, HUD_H + y * CELL + 12);
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(120, 160, 220, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';

      // Turn indicator: localized text + side glyph.
      ctx.textAlign = 'left';
      const white = g.phase === 'white';
      let turnText;
      if (g.mode === 'engine' && isEngineSide(g)) turnText = tk('stockfishTurn');
      else if (g.mode === 'engine') turnText = tk('yourTurn');
      else if (g.mode === 'online') {
        turnText =
          g.onlineColor !== null && g.phase === humanPhase(g)
            ? tk('yourTurn')
            : tk('onlineWaiting');
      } else turnText = white ? tk('whiteToMove') : tk('blackToMove');
      ctx.fillStyle = white ? '#e8eaf0' : '#9fb3d1';
      ctx.fillText(turnText, 10, cy);
      const turnW = textWidth(ctx, turnText);
      ctx.font = '16px "Segoe UI Symbol", serif';
      ctx.fillStyle = white ? '#e8eaf0' : '#8fa3c4';
      ctx.fillText(white ? '♔' : '♚', 18 + turnW, cy);

      // Check indicator.
      if (g.state === 'playing') {
        const side = g.phase === 'white' ? 'w' : 'b';
        if (inCheck(g.board, side) && checkBlinkOn(g)) {
          ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = '#ff4d5a';
          ctx.textAlign = 'center';
          ctx.fillText(tk('check'), W / 2, cy);
        }
      }

      // Captured material advantage.
      const info = capturedInfo(g);
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd23e';
      const diffTxt = info.diff > 0 ? '+' + formatPts(info.diff) : info.diff < 0 ? formatPts(info.diff) : '±0';
      ctx.fillText(diffTxt, W - 8, cy);
      const diffW = textWidth(ctx, diffTxt);
      // Small glyphs of pieces white has captured.
      ctx.font = '13px "Segoe UI Symbol", serif';
      ctx.fillStyle = 'rgba(232, 234, 240, 0.6)';
      ctx.fillText(lostGlyphs(g, 'b'), W - 12 - diffW, cy);
    }

    function textWidth(ctx, s) {
      return ctx.measureText(s).width;
    }

    function formatPts(v) {
      const r = Math.round(v * 10) / 10;
      return Number.isInteger(r) ? String(r) : r.toFixed(1);
    }

    // Glyphs for pieces of `color` missing from the board.
    function lostGlyphs(g, color) {
      const byType = { p: [0, 0], n: [0, 0], b: [0, 0], r: [0, 0], q: [0, 0] };
      for (const p of g.board) {
        if (p === null) continue;
        const t = p.toLowerCase();
        if (!(t in byType)) continue;
        byType[t][color === 'b' ? 0 : 1]++;
      }
      const idx = color === 'b' ? 0 : 1;
      let out = '';
      for (const t of ['q', 'r', 'b', 'n', 'p']) {
        const gone = START_COUNT[t] - byType[t][idx];
        for (let i = 0; i < gone; i++) out += GLYPHS[t];
      }
      return out;
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.8)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'menu') {
        ctx.fillStyle = '#e8eaf0';
        ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(tk('title'), W / 2, HUD_H + 150);
        ctx.fillStyle = '#9fb3d1';
        ctx.font = '11px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(tk(g.touchUI ? 'controlsTouch' : 'controls'), W / 2, HUD_H + 195);
        if (blinkOn(g)) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(tk('pressStart'), W / 2, HUD_H + 250);
        }
      } else if (g.state === 'over') {
        let text;
        let color;
        if (g.outcome === 'draw') {
          text = tk('draw');
          color = '#ffd23e';
        } else if (g.mode === 'online') {
          if (g.onlineColor === null) {
            // Peer left after the game ended: neutral winner text.
            text = g.outcome === 'whiteWon' ? tk('whiteWins') : tk('blackWins');
            color = '#3ddc68';
          } else {
            const iWon =
              g.outcome === (g.onlineColor === 'w' ? 'whiteWon' : 'blackWon');
            text = iWon ? tk('youWin') : tk('opponentWins');
            color = iWon ? '#3ddc68' : '#ff5560';
          }
        } else if (g.mode === 'engine') {
          const playerWon =
            g.outcome === (g.playerColor === 'w' ? 'whiteWon' : 'blackWon');
          text = playerWon ? tk('youWin') : tk('stockfishWins');
          color = playerWon ? '#3ddc68' : '#ff5560';
        } else {
          text = g.outcome === 'whiteWon' ? tk('whiteWins') : tk('blackWins');
          color = '#3ddc68';
        }
        ctx.fillStyle = color;
        ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(text, W / 2, HUD_H + 160);
        if (blinkOn(g)) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(tk('pressStart'), W / 2, HUD_H + 215);
        }
      }
    }

    // Draw one frame. `view` ({scale, ox, oy}) is applied to the board
    // content (HUD included) as translate+scale on top of the caller's
    // base transform; the untransformed background fill avoids seams at
    // the viewport edges while zoomed/panned.
    function draw(ctx, g, view) {
      ctx.fillStyle = '#0d1322';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.translate(view.ox, view.oy);
      ctx.scale(view.scale, view.scale);
      drawBoardCells(ctx, g);
      drawPieces(ctx, g);
      drawLabels(ctx);
      ctx.strokeStyle = 'rgba(120, 160, 220, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, HUD_H + 1, W - 2, H - HUD_H - 2);
      drawHUD(ctx, g);
      if (g.state !== 'playing') drawOverlay(ctx, g);
      ctx.restore();
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile, checkerboard corner, knight glyph.
    // ------------------------------------------------------------------
    function ChessLiteIcon(props) {
      const size = props && props.size ? props.size : 24;
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: { display: 'block', pointerEvents: 'none' },
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(120, 160, 220, 0.45)',
          strokeWidth: 2,
        }),
        // Checkerboard corner (top-left 2x2).
        h('rect', { x: 10, y: 10, width: 10, height: 10, fill: '#3a4660' }),
        h('rect', { x: 20, y: 10, width: 10, height: 10, fill: '#1a2233' }),
        h('rect', { x: 10, y: 20, width: 10, height: 10, fill: '#1a2233' }),
        h('rect', { x: 20, y: 20, width: 10, height: 10, fill: '#3a4660' }),
        // Knight glyph.
        h(
          'text',
          {
            x: 40,
            y: 50,
            fontSize: 34,
            fill: '#e8eaf0',
            textAnchor: 'middle',
            style: { fontFamily: '"Segoe UI Symbol", serif' },
          },
          '♞',
        ),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + controls row + letterboxed canvas.
    // ------------------------------------------------------------------
    function controlButtonStyle(active, touch) {
      return {
        appearance: 'none',
        border: `1px solid ${active ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l1)'}`,
        background: active ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-bg-layer-2)',
        color: active
          ? 'var(--dsw-alias-label-primary-foreground)'
          : 'var(--dsw-alias-label-primary)',
        borderRadius: 6,
        padding: touch ? '9px 12px' : '4px 10px',
        fontSize: touch ? 13 : 12,
        fontWeight: active ? 600 : 400,
        lineHeight: 1.4,
        cursor: 'pointer',
        touchAction: 'manipulation',
      };
    }

    function ChessLiteGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const gameRef = useRef(null);
      const [mode, setMode] = useState('local');
      const [playerColor, setPlayerColor] = useState('w');
      const [elo, setEloState] = useState(1800);
      const [thinking, setThinking] = useState(false);
      const [evalInfo, setEvalInfo] = useState(null); // {cp, mate}, White-positive
      const [engineError, setEngineError] = useState(null);
      const [analyze, setAnalyze] = useState(false);
      const [analyzing, setAnalyzing] = useState(false);
      const [analysisInfo, setAnalysisInfo] = useState(null); // {cp, mate, pv, depth}, White-positive
      const [analysisError, setAnalysisError] = useState(null);
      const [movesVersion, setMovesVersion] = useState(0); // re-render trigger for the move strip
      const analyzeRef = useRef(false); // mirror of `analyze` for engine closures
      const movesScrollRef = useRef(null);
      const dev = useDeviceInfo();
      const stacked = dev.stacked;
      // Collapsible sections of the stacked (mobile) layout.
      const [showSettings, setShowSettings] = useState(false);
      const [showMoves, setShowMoves] = useState(false);
      // Online (P2P Relay) session mirrors, for rendering. The authoritative
      // session lives on the game object as g.net; netNotifyRef copies it
      // into React state whenever it changes.
      const [roomInput, setRoomInput] = useState('');
      const [passInput, setPassInput] = useState('');
      const [netView, setNetView] = useState(IDLE_NET_VIEW);
      const netNotifyRef = useRef(() => {});
      netNotifyRef.current = () => {
        const ref = gameRef.current;
        const net = ref ? ref.g.net : null;
        setNetView({
          status: net ? net.status : 'idle',
          color: net ? net.myColor : null,
          peerLeft: net ? net.peerLeft : false,
          error: net ? net.error : null,
        });
      };
      // Live zoom/pan view, in board units. Mutated during gestures — the
      // always-running rAF loop picks the changes up on the next frame —
      // so no React state changes mid-gesture; viewTick re-renders at
      // gesture end / on button zooms so the overlay controls stay in sync.
      const [, setViewTick] = useState(0);
      const viewRef = useRef({ scale: 1, ox: 0, oy: 0 });
      // Multi-touch gesture state: active pointers, current mode, pinch
      // anchor, pending-tap info, and the timestamp of the last pinch end.
      const gestRef = useRef({
        pointers: new Map(),
        mode: 'idle', // idle | drag | pinch
        pinch: null,
        down: null,
        pinchEndAt: 0,
      });

      const setView = (next) => {
        viewRef.current = clampView(next, W, H);
        setViewTick((x) => x + 1);
      };

      // Zoom by `factor` around a point given in board-unit coordinates.
      const zoomAt = (sx, sy, factor) => {
        const vw = viewRef.current;
        const scale = clampScale(vw.scale * factor);
        if (scale === vw.scale) return;
        const bx = (sx - vw.ox) / vw.scale;
        const by = (sy - vw.oy) / vw.scale;
        setView({ scale, ox: sx - scale * bx, oy: sy - scale * by });
      };

      const resetView = () => {
        viewRef.current = { scale: 1, ox: 0, oy: 0 };
        setViewTick((x) => x + 1);
      };

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        const g = createGame();
        let mounted = true;

        // Engine controller: lazily spawns the Stockfish worker, runs one
        // search per engine turn, and drops results invalidated by
        // engineGen (new game, undo, side/mode switch).
        const ctl = {
          engine: null,
          inFlight: false,
          // Invalidate any running search; every position reset goes
          // through here so stale bestmoves are never applied.
          cancel() {
            g.engineGen++;
            ctl.engine?.stop();
            setThinking(false);
          },
          ensureEngine() {
            if (ctl.engine) return ctl.engine;
            let eng;
            try {
              eng = new StockfishLiteEngine(engineWorkerUrl());
            } catch (err) {
              // Synchronous spawn failure (e.g. CSP blocking workers):
              // degrade instead of throwing inside the frame loop.
              ctl.failover(err);
              return null;
            }
            ctl.engine = eng;
            eng.setElo(g.elo).catch((err) => {
              console.warn('[chess-lite] setElo failed:', err);
            });
            return eng;
          },
          // The engine is unusable (missing assets, worker crash): degrade
          // to local pass-and-play so the game stays playable.
          failover(err) {
            console.warn('[chess-lite] engine failure:', err);
            ctl.engine?.destroy();
            ctl.engine = null;
            ctl.inFlight = false;
            g.mode = 'local';
            setMode('local');
            setThinking(false);
            setEngineError(err instanceof Error ? err.message : String(err));
          },
          tick() {
            if (g.mode !== 'engine' || g.state !== 'playing' || g.anim) return;
            if (!isEngineSide(g) || ctl.inFlight) return;
            const eng = ctl.ensureEngine();
            if (!eng) return; // spawn failed; failover already handled it
            const gen = g.engineGen;
            ctl.inFlight = true;
            setThinking(true);
            eng
              .getBestMove(boardToFen(g), {
                depth: ENGINE_DEPTH,
                moveTimeMs: ENGINE_MOVE_TIME_MS,
                // Realtime eval bar: stream depth-by-depth scores while
                // Stockfish thinks, with the same White-perspective flip
                // applied to the final result below.
                onInfo: (info) => {
                  if (!mounted || gen !== g.engineGen) return;
                  const flip = g.playerColor === 'w';
                  setEvalInfo({
                    cp:
                      info.scoreCp === null
                        ? null
                        : flip
                          ? -info.scoreCp
                          : info.scoreCp,
                    mate:
                      info.mateIn === null
                        ? null
                        : flip
                          ? -info.mateIn
                          : info.mateIn,
                  });
                },
              })
              .then((result) => {
                ctl.inFlight = false;
                if (!mounted || gen !== g.engineGen) return; // stale search
                setThinking(false);
                // Stockfish scores from the side-to-move's perspective;
                // the engine plays the color opposite the human, so flip
                // to White's perspective for display.
                const flip = g.playerColor === 'w';
                setEvalInfo({
                  cp:
                    result.scoreCp === null
                      ? null
                      : flip
                        ? -result.scoreCp
                        : result.scoreCp,
                  mate:
                    result.mateIn === null
                      ? null
                      : flip
                        ? -result.mateIn
                        : result.mateIn,
                });
                if (!applyEngineMove(g, result.bestMove)) {
                  // Unrepresentable move: fall back to the first legal move.
                  const side = g.phase === 'white' ? 'w' : 'b';
                  const fallback = legalMoves(g.board, side, g.castling)[0];
                  if (fallback) commitMove(g, fallback);
                  else {
                    g.state = 'over';
                    g.outcome = 'draw';
                  }
                }
              })
              .catch((err) => {
                ctl.inFlight = false;
                if (!mounted || gen !== g.engineGen) return;
                ctl.failover(err);
              });
          },
          // --- Analysis: a dedicated second engine instance so position
          // evaluation never interferes with the play search. Results are
          // dropped when invalidated by analysisGen (undo, new game,
          // toggle-off) or unmount.
          analysisEngine: null,
          analysisGen: 0,
          cancelAnalysis() {
            ctl.analysisGen++;
            ctl.analysisEngine?.stop();
            setAnalyzing(false);
          },
          ensureAnalysisEngine() {
            if (ctl.analysisEngine) return ctl.analysisEngine;
            let eng;
            try {
              eng = new StockfishLiteEngine(engineWorkerUrl());
            } catch (err) {
              // Synchronous spawn failure: analysis is optional, degrade.
              ctl.analysisFail(err);
              return null;
            }
            ctl.analysisEngine = eng;
            return eng;
          },
          analysisFail(err) {
            console.warn('[chess-lite] analysis failure:', err);
            ctl.analysisEngine?.destroy();
            ctl.analysisEngine = null;
            ctl.analysisGen++;
            setAnalyzing(false);
            setAnalyze(false);
            analyzeRef.current = false;
            setAnalysisError(err instanceof Error ? err.message : String(err));
          },
          // Evaluate the current position; annotate the move record that
          // led to it (the last one) when it is still the last one. With
          // `onInfo` the readout and badges update realtime, depth by
          // depth, while the engine is still searching.
          analyzePosition() {
            if (!analyzeRef.current) return;
            if (g.state !== 'playing') {
              setAnalysisInfo(null);
              return;
            }
            const eng = ctl.ensureAnalysisEngine();
            if (!eng) return; // spawn failed; analysisFail already handled it
            const gen = ++ctl.analysisGen;
            const rec = g.moves.length > 0 ? g.moves[g.moves.length - 1] : null;
            const fen = boardToFen(g);
            const phase = g.phase;
            const boardAtStart = g.board.slice();
            const castlingAtStart = g.castling ? { ...g.castling } : null;
            // Stockfish scores the side to move; normalize to White.
            const whiteToMove = phase === 'white';
            const normalize = (scoreCp, mateIn) => ({
              cp: scoreCp === null ? null : whiteToMove ? scoreCp : -scoreCp,
              mate: mateIn === null ? null : whiteToMove ? mateIn : -mateIn,
            });
            // Apply one evaluation snapshot (realtime or final) to the
            // readout and — when the analyzed move is still the last one —
            // to its history badge.
            const applyEval = (scoreCp, mateIn, pv, depth) => {
              if (!mounted || gen !== ctl.analysisGen) return; // stale search
              const { cp, mate } = normalize(scoreCp, mateIn);
              setAnalysisInfo({
                cp,
                mate,
                pv: pvToSan(
                  boardAtStart,
                  phase,
                  pv,
                  PV_DISPLAY_MOVES,
                  castlingAtStart,
                ),
                depth,
              });
              if (rec !== null && g.moves[g.moves.length - 1] === rec) {
                rec.evalCp = cp;
                rec.evalMate = mate;
                setMovesVersion((v) => v + 1);
              }
            };
            setAnalyzing(true);
            eng
              .getBestMove(fen, {
                depth: ANALYSIS_DEPTH,
                moveTimeMs: ANALYSIS_MOVE_TIME_MS,
                onInfo: (info) => applyEval(info.scoreCp, info.mateIn, info.pv, info.depth),
              })
              .then((result) => {
                if (!mounted || gen !== ctl.analysisGen) return; // stale analysis
                setAnalyzing(false);
                applyEval(result.scoreCp, result.mateIn, result.pv, result.depth);
              })
              .catch((err) => {
                if (!mounted || gen !== ctl.analysisGen) return; // superseded/stale
                ctl.analysisFail(err);
              });
          },
          // Drain point for the frame loop: invalidate anything in flight,
          // clear the readout, then re-analyze if the toggle is on.
          refreshAnalysis() {
            ctl.cancelAnalysis();
            setAnalysisInfo(null);
            ctl.analyzePosition();
          },
        };
        g.engineCtl = ctl;
        gameRef.current = { g, ctl };

        let vw = 0;
        let vh = 0;
        let dpr = 1;
        let scale = 1;
        function applySize() {
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          // Measure the wrap's real padding instead of assuming 16: the
          // stacked layout pads 6 per side, the desktop row 8, and this
          // mount-time closure must stay exact across layout switches.
          let padX = 16;
          let padY = 16;
          try {
            const cs = window.getComputedStyle(wrap);
            padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
            padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
          } catch (e) {
            // Keep the fallback above.
          }
          const aw = Math.max(10, vw - padX);
          const ah = Math.max(10, vh - padY);
          scale = Math.min(aw / W, ah / H);
          const cw = Math.max(1, Math.round(W * scale));
          const ch = Math.max(1, Math.round(H * scale));
          canvas.width = Math.round(cw * dpr);
          canvas.height = Math.round(ch * dpr);
          canvas.style.width = cw + 'px';
          canvas.style.height = ch + 'px';
        }
        function resize() {
          const r = wrap.getBoundingClientRect();
          vw = r.width;
          vh = r.height;
          applySize();
        }

        // Keyboard: arrows move the cell cursor, Space/Enter select/move
        // (and start/restart on menus), R restarts, U undoes. Game keys
        // are preventDefault'ed so the page never scrolls while playing.
        const GAME_KEYS = new Set([
          'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
          'Enter', 'Space', 'KeyR', 'KeyU',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat && e.code !== 'ArrowUp' && e.code !== 'ArrowDown' &&
              e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return;
          // Online mode is inert until a peer is seated.
          if (!onlineReady(g)) return;
          if (g.state !== 'playing') {
            if (e.code === 'Enter' || e.code === 'Space') g.pressed.start = true;
            else if (e.code === 'KeyR') {
              if (g.mode === 'online') newGameOnline(g);
              else startGame(g);
              setEvalInfo(null);
              setEngineError(null);
              resetView();
            } else if (e.code === 'KeyU') {
              if (g.mode === 'online') undoOnline(g);
              else undo(g);
              setEvalInfo(null);
            }
            return;
          }
          if (e.code === 'KeyR') {
            if (g.mode === 'online') newGameOnline(g);
            else startGame(g);
            setEvalInfo(null);
            setEngineError(null);
            resetView();
            return;
          }
          if (e.code === 'KeyU') {
            if (g.mode === 'online') undoOnline(g);
            else undo(g);
            setEvalInfo(null);
            return;
          }
          if (e.code === 'ArrowUp') g.cursor.y = Math.max(0, g.cursor.y - 1);
          else if (e.code === 'ArrowDown') g.cursor.y = Math.min(7, g.cursor.y + 1);
          else if (e.code === 'ArrowLeft') g.cursor.x = Math.max(0, g.cursor.x - 1);
          else if (e.code === 'ArrowRight') g.cursor.x = Math.min(7, g.cursor.x + 1);
          else if (e.code === 'Enter' || e.code === 'Space') {
            if (!humanCanMove(g)) return;
            const { x, y } = g.cursor;
            if (g.sel && g.sel.x === x && g.sel.y === y) {
              // Re-activating the selected piece clears the selection.
              g.sel = null;
              g.legal = [];
            } else if (g.sel && g.legal.some((m) => m.tx === x && m.ty === y)) {
              tryMoveTo(g, x, y);
            } else {
              selectAt(g, x, y);
            }
          }
        };

        // ----- board interaction: one pointer-event system for mouse
        // and touch. Tap a piece of the side to move to select it, tap
        // its destination to move; tap the selected piece again to
        // deselect. Drag pans while zoomed; two fingers pinch-zoom;
        // taps right after a pinch are swallowed (PINCH_GRACE) so
        // lifting fingers never plays a move. Mouse clicks stay
        // immediate; only non-mouse pointers get the TAP_MS limit.
        const handleTap = (ev) => {
          // Online mode is inert until a peer is seated.
          if (!onlineReady(g)) return;
          // Menus/game-over: any tap starts or restarts (mirrors
          // Enter/Space/R on the keyboard).
          if (g.state !== 'playing') {
            g.pressed.start = true;
            return;
          }
          if (!humanCanMove(g)) return;
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const p = clientToBoard(ev.clientX, ev.clientY, rect);
          if (p === null) return;
          const c = viewToContent(p, viewRef.current);
          const cell = cellAt(c.x, c.y);
          if (cell === null) {
            g.sel = null;
            g.legal = [];
            return;
          }
          const { x, y } = cell;
          g.cursor = { x, y };
          if (g.sel && g.sel.x === x && g.sel.y === y) {
            g.sel = null;
            g.legal = [];
            return;
          }
          if (g.sel && g.legal.some((m) => m.tx === x && m.ty === y)) {
            tryMoveTo(g, x, y);
            return;
          }
          selectAt(g, x, y);
        };

        const onPointerDown = (ev) => {
          if (ev.pointerType === 'mouse' && ev.button !== 0) return;
          ev.preventDefault();
          if (canvas.setPointerCapture) {
            try {
              canvas.setPointerCapture(ev.pointerId);
            } catch {
              /* capture is best-effort */
            }
          }
          const gest = gestRef.current;
          gest.pointers.set(ev.pointerId, {
            x: ev.clientX,
            y: ev.clientY,
            t: nowMs(),
            type: ev.pointerType,
            moved: false,
          });
          if (gest.pointers.size === 1) {
            gest.mode = 'idle';
            gest.down = {
              id: ev.pointerId,
              x: ev.clientX,
              y: ev.clientY,
              t: nowMs(),
              type: ev.pointerType,
            };
          } else if (gest.pointers.size === 2) {
            // Second finger down: start a pinch anchored at the current
            // view, so later moves cannot drift the anchor.
            const pts = [...gest.pointers.values()];
            const rect = canvas.getBoundingClientRect();
            const mid =
              rect && rect.width > 0
                ? clientToBoard(
                    (pts[0].x + pts[1].x) / 2,
                    (pts[0].y + pts[1].y) / 2,
                    rect,
                  )
                : null;
            if (mid === null) return;
            gest.mode = 'pinch';
            gest.down = null;
            gest.pinch = {
              dist0: Math.max(
                1,
                Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
              ),
              scale0: viewRef.current.scale,
              ox0: viewRef.current.ox,
              oy0: viewRef.current.oy,
              mid0x: mid.x,
              mid0y: mid.y,
            };
          }
        };

        const onPointerMove = (ev) => {
          const gest = gestRef.current;
          const p = gest.pointers.get(ev.pointerId);
          if (!p) return; // plain mouse hover: nothing to track
          const dx = ev.clientX - p.x;
          const dy = ev.clientY - p.y;
          p.x = ev.clientX;
          p.y = ev.clientY;
          if (gest.mode === 'pinch' && gest.pinch) {
            const pts = [...gest.pointers.values()].slice(0, 2);
            if (pts.length < 2) return;
            const dist = Math.max(
              1,
              Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
            );
            const rect = canvas.getBoundingClientRect();
            const mid =
              rect && rect.width > 0
                ? clientToBoard(
                    (pts[0].x + pts[1].x) / 2,
                    (pts[0].y + pts[1].y) / 2,
                    rect,
                  )
                : null;
            if (mid !== null) {
              // Mutate the view only; the rAF loop redraws next frame.
              viewRef.current = pinchView(
                gest.pinch.scale0,
                gest.pinch.ox0,
                gest.pinch.oy0,
                gest.pinch.mid0x,
                gest.pinch.mid0y,
                gest.pinch.scale0 * (dist / gest.pinch.dist0),
                mid.x,
                mid.y,
                W,
                H,
              );
            }
            return;
          }
          if (gest.down && ev.pointerId === gest.down.id) {
            const total = Math.hypot(
              ev.clientX - gest.down.x,
              ev.clientY - gest.down.y,
            );
            if (total > TAP_SLOP) p.moved = true;
            if (p.moved) {
              if (gest.mode === 'idle') gest.mode = 'drag';
              if (gest.mode === 'drag' && viewRef.current.scale > 1) {
                // Pan: convert the client-px delta into board units.
                const rect = canvas.getBoundingClientRect();
                const s = rect
                  ? Math.min(rect.width / W, rect.height / H)
                  : 0;
                if (s > 0) {
                  viewRef.current = clampView(
                    {
                      scale: viewRef.current.scale,
                      ox: viewRef.current.ox + dx / s,
                      oy: viewRef.current.oy + dy / s,
                    },
                    W,
                    H,
                  );
                }
              }
            }
          }
        };

        const onPointerUp = (ev) => {
          const gest = gestRef.current;
          const p = gest.pointers.get(ev.pointerId);
          gest.pointers.delete(ev.pointerId);
          if (canvas.releasePointerCapture) {
            try {
              canvas.releasePointerCapture(ev.pointerId);
            } catch {
              /* capture is best-effort */
            }
          }
          if (!p) return;
          if (gest.mode === 'pinch') {
            if (gest.pointers.size === 1) {
              // One finger left after a pinch: keep panning with it.
              const restId = [...gest.pointers.keys()][0];
              const rest = gest.pointers.get(restId);
              gest.mode = viewRef.current.scale > 1 ? 'drag' : 'idle';
              gest.down = {
                id: restId,
                x: rest.x,
                y: rest.y,
                t: nowMs(),
                type: rest.type,
              };
            } else {
              gest.mode = 'idle';
              gest.pinch = null;
              gest.pinchEndAt = nowMs();
              viewRef.current = clampView(viewRef.current, W, H);
              setViewTick((x) => x + 1);
            }
            return;
          }
          const wasDrag = gest.mode === 'drag' || p.moved;
          gest.mode = 'idle';
          gest.down = null;
          if (wasDrag) return;
          // A tap: short press, no slop — unless it lands right after a
          // pinch. The press-duration limit guards against long touches
          // on touch screens; a slow deliberate mouse click still counts.
          const now = nowMs();
          if (now - gest.pinchEndAt < PINCH_GRACE) return;
          if (ev.pointerType !== 'mouse' && now - p.t > TAP_MS) return;
          handleTap(ev);
        };

        const onPointerCancel = (ev) => {
          const gest = gestRef.current;
          gest.pointers.delete(ev.pointerId);
          if (gest.pointers.size === 0) {
            gest.mode = 'idle';
            gest.down = null;
            gest.pinch = null;
          } else if (gest.mode === 'pinch' && gest.pointers.size === 1) {
            // A finger was cancelled mid-pinch: continue with the remainder.
            const restId = [...gest.pointers.keys()][0];
            const rest = gest.pointers.get(restId);
            gest.mode = viewRef.current.scale > 1 ? 'drag' : 'idle';
            gest.down = {
              id: restId,
              x: rest.x,
              y: rest.y,
              t: nowMs(),
              type: rest.type,
            };
          }
        };

        // Mouse wheel over the board zooms around the cursor (desktop).
        // Native listener so preventDefault works (React wheel is passive).
        const onWheel = (ev) => {
          ev.preventDefault();
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const p = clientToBoard(ev.clientX, ev.clientY, rect);
          if (p === null) return;
          zoomAt(p.x, p.y, ev.deltaY < 0 ? 1.18 : 1 / 1.18);
        };

        // Fixed 60 Hz simulation step with a frame accumulator; rendering
        // happens once per animation frame.
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;
        const loop = (now) => {
          raf = requestAnimationFrame(loop);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          // Position changed (move played, undo, new game): refresh the
          // analysis readout. Drained here so game logic stays setState-free.
          if (g.pendingAnalyze) {
            g.pendingAnalyze = false;
            setMovesVersion((v) => v + 1);
            ctl.refreshAnalysis();
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g, viewRef.current);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        if (vw === 0) {
          // Panel not laid out yet; a fallback keeps the first frames
          // sane until the observer fires.
          vw = 640;
          vh = 700;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointercancel', onPointerCancel);
        canvas.addEventListener('wheel', onWheel, { passive: false });

        return () => {
          mounted = false;
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerCancel);
          canvas.removeEventListener('wheel', onWheel);
          // Never leak a live P2P session when the panel unmounts.
          if (g.net) void disconnectOnline(g);
          // Never leak the engine workers when the panel unmounts.
          ctl.engine?.destroy();
          ctl.analysisEngine?.destroy();
          g.engineCtl = null;
          gameRef.current = null;
        };
      }, []);

      // --- UI handlers: mirror settings into the game object. ---
      const changeMode = (next) => {
        const ref = gameRef.current;
        if (!ref || ref.g.mode === next) return;
        const prev = ref.g.mode;
        ref.g.mode = next;
        setMode(next);
        ref.ctl.cancel(); // side/mode switch: stop any running search
        setEvalInfo(null);
        if (prev === 'online') {
          // Leaving online play: tear the room session down.
          void disconnectOnline(ref.g).then(() => {
            if (gameRef.current) gameRef.current.g.onlineColor = null;
            netNotifyRef.current();
          });
        }
        if (next === 'online') {
          // Online play needs a room session; park at the menu until the
          // seat handshake deals the first game.
          ref.g.net = null;
          ref.g.onlineColor = null;
          ref.g.state = 'menu';
          ref.g.outcome = null;
          setNetView(IDLE_NET_VIEW);
          if (dev.stacked) setShowSettings(true);
        }
        if (next === 'engine') {
          setEngineError(null);
          ref.ctl.ensureEngine(); // pre-warm the worker before the game starts
        }
      };

      const changeColor = (next) => {
        const ref = gameRef.current;
        if (!ref || ref.g.playerColor === next) return;
        ref.g.playerColor = next;
        setPlayerColor(next);
        ref.ctl.cancel(); // side switch: stop any running search
        setEvalInfo(null);
      };

      const changeElo = (value) => {
        const v = Math.round(value);
        setEloState(v);
        const ref = gameRef.current;
        if (!ref) return;
        ref.g.elo = v;
        ref.ctl.engine?.setElo(v).catch(() => {});
      };

      const changeAnalyze = () => {
        const next = !analyze;
        setAnalyze(next);
        analyzeRef.current = next;
        const ref = gameRef.current;
        if (!ref) return;
        ref.ctl.cancelAnalysis();
        setAnalysisInfo(null);
        if (next) {
          setAnalysisError(null);
          ref.ctl.ensureAnalysisEngine(); // pre-warm the worker
          ref.ctl.analyzePosition(); // score the current position right away
        } else {
          // Release the worker; toggling back on spawns a fresh one.
          ref.ctl.analysisEngine?.destroy();
          ref.ctl.analysisEngine = null;
        }
      };

      const doUndo = () => {
        const ref = gameRef.current;
        if (!ref) return;
        if (ref.g.mode === 'online') undoOnline(ref.g);
        else undo(ref.g);
        setEvalInfo(null);
      };

      const doNewGame = () => {
        const ref = gameRef.current;
        if (!ref) return;
        if (ref.g.mode === 'online') newGameOnline(ref.g);
        else startGame(ref.g);
        setEvalInfo(null);
        setEngineError(null);
        resetView();
      };

      const doConnectOnline = () => {
        const ref = gameRef.current;
        const id = roomInput.trim();
        if (!ref || !id) return;
        void connectOnline(ref.g, id, passInput.trim(), () =>
          netNotifyRef.current(),
        );
      };

      const doDisconnectOnline = () => {
        const ref = gameRef.current;
        if (!ref) return;
        void disconnectOnline(ref.g).then(() => {
          if (gameRef.current) gameRef.current.g.onlineColor = null;
          netNotifyRef.current();
        });
      };

      // Evaluation readout: White-positive fraction for the bar, compact
      // text for the label.
      const evalFraction = (() => {
        if (!evalInfo) return null;
        if (evalInfo.mate !== null) return evalInfo.mate > 0 ? 1 : 0;
        if (evalInfo.cp !== null) return 1 / (1 + Math.pow(10, -evalInfo.cp / 400));
        return null;
      })();
      // Compact evaluation text from the White-positive perspective:
      // signed pawns for cp scores, `M<n>` for forced mates.
      const fmtEval = (cp, mate) => {
        if (mate !== null && mate !== undefined) return `M${mate}`;
        if (cp !== null && cp !== undefined) {
          const v = Math.round((cp / 100) * 10) / 10;
          return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
        }
        return '—';
      };
      const evalText = evalInfo ? fmtEval(evalInfo.cp, evalInfo.mate) : '—';

      // Keep the newest move visible in the panel's history list.
      useEffect(() => {
        const el = movesScrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      }, [movesVersion]);

      // Mirror the touch-UI flag into the game object so the canvas
      // overlay (menu help line) can pick the right controls hint.
      useEffect(() => {
        const ref = gameRef.current;
        if (ref) ref.g.touchUI = dev.touchUI;
      }, [dev.touchUI]);

      // Move-history rows for the side panel: numbered pairs of SAN with
      // optional eval badges; the ply just played is highlighted.
      const gNow = gameRef.current ? gameRef.current.g : null;
      const moveList = gNow ? gNow.moves : [];
      const lastIdx = moveList.length - 1;
      const sanStyle = { marginRight: 2 };
      const sanStyleActive = {
        marginRight: 2,
        fontWeight: 700,
        color: 'var(--dsw-alias-brand-primary)',
      };
      const evalBadge = (rec) => {
        if (rec.evalMate === null && rec.evalCp === null) return null;
        return h(
          'span',
          {
            style: {
              marginLeft: 3,
              marginRight: 10,
              fontSize: 10,
              color: 'var(--dsw-alias-label-secondary)',
            },
          },
          fmtEval(rec.evalCp, rec.evalMate),
        );
      };
      const moveNodes = [];
      for (let i = 0; i < moveList.length; i += 2) {
        const wRec = moveList[i];
        const bRec = moveList[i + 1];
        moveNodes.push(
          h(
            'div',
            {
              key: i,
              style: {
                display: 'flex',
                alignItems: 'baseline',
                gap: 6,
                padding: '1px 0',
              },
            },
            h(
              'span',
              {
                style: {
                  color: 'var(--dsw-alias-label-secondary)',
                  minWidth: 20,
                  textAlign: 'right',
                  flexShrink: 0,
                },
              },
              `${i / 2 + 1}.`,
            ),
            h(
              'span',
              {
                style: {
                  ...(i === lastIdx ? sanStyleActive : sanStyle),
                  minWidth: 48,
                },
              },
              wRec.san,
              evalBadge(wRec),
            ),
            bRec
              ? h(
                  'span',
                  {
                    style: {
                      ...(i + 1 === lastIdx ? sanStyleActive : sanStyle),
                      minWidth: 48,
                    },
                  },
                  bRec.san,
                  evalBadge(bRec),
                )
              : h('span', { style: sanStyle }),
          ),
        );
      }

      // ----- controls shared between the desktop and stacked layouts -----
      const btnStyle = (active) => controlButtonStyle(active, dev.touchUI);

      const opponentRow = h(
        'div',
        { key: 'opponentRow', style: { display: 'flex', alignItems: 'center', gap: 6 } },
        [
          h(
            'span',
            { key: 'l', 'data-cl-tag': '', style: { color: 'var(--dsw-alias-label-secondary)' } },
            t('opponent'),
          ),
          h('div', { key: 'b', style: { display: 'flex', gap: 4 } }, [
            h(
              'button',
              {
                key: 'local',
                type: 'button',
                'data-cl-act': 'local',
                'data-cl-sel': mode === 'local' ? '' : undefined,
                'aria-pressed': mode === 'local',
                onClick: () => changeMode('local'),
                style: btnStyle(mode === 'local'),
              },
              t('modeLocal'),
            ),
            h(
              'button',
              {
                key: 'engine',
                type: 'button',
                'data-cl-act': 'engine',
                'data-cl-sel': mode === 'engine' ? '' : undefined,
                'aria-pressed': mode === 'engine',
                onClick: () => changeMode('engine'),
                style: btnStyle(mode === 'engine'),
              },
              t('modeEngine'),
            ),
            h(
              'button',
              {
                key: 'online',
                type: 'button',
                'data-cl-act': 'online',
                'data-cl-sel': mode === 'online' ? '' : undefined,
                'aria-pressed': mode === 'online',
                onClick: () => changeMode('online'),
                style: btnStyle(mode === 'online'),
              },
              t('modeOnline'),
            ),
          ]),
        ],
      );

      // Online session controls: room id + password + connect/disconnect,
      // with a live status line. Only rendered in online mode.
      const onlineActive =
        netView.status === 'joining' ||
        netView.status === 'waiting' ||
        netView.status === 'connected';
      let onlineStatusText = null;
      if (netView.status === 'joining') onlineStatusText = t('onlineConnecting');
      else if (netView.status === 'waiting') {
        onlineStatusText = netView.peerLeft
          ? t('onlinePeerLeft')
          : t('onlineWaiting');
      } else if (netView.status === 'connected') {
        onlineStatusText =
          netView.color === 'b' ? t('onlinePlayAsBlack') : t('onlinePlayAsWhite');
      } else if (netView.status === 'error') {
        onlineStatusText = netView.error || t('onlineError');
      }
      const onlineInputStyle = {
        padding: '3px 6px',
        borderRadius: 4,
        border: '1px solid var(--dsh-alias-border-l1)',
        background: '#141b2c',
        color: '#e8eaf0',
        font: 'inherit',
      };
      const onlineRow =
        mode === 'online'
          ? h(
              'div',
              {
                key: 'onlineRow',
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  flexWrap: 'wrap',
                },
              },
              [
                h(
                  'span',
                  {
                    key: 'rl',
                    style: { color: 'var(--dsw-alias-label-secondary)' },
                  },
                  t('onlineRoom'),
                ),
                h('input', {
                  key: 'roomId',
                  type: 'text',
                  value: roomInput,
                  onChange: (e) => setRoomInput(e.target.value),
                  placeholder: 'my-game',
                  'aria-label': t('onlineRoom'),
                  disabled: onlineActive,
                  style: { ...onlineInputStyle, width: 110 },
                }),
                h(
                  'span',
                  {
                    key: 'pl',
                    style: { color: 'var(--dsw-alias-label-secondary)' },
                  },
                  t('onlinePassword'),
                ),
                h('input', {
                  key: 'roomPass',
                  type: 'password',
                  value: passInput,
                  onChange: (e) => setPassInput(e.target.value),
                  'aria-label': t('onlinePassword'),
                  disabled: onlineActive,
                  style: { ...onlineInputStyle, width: 90 },
                }),
                h(
                  'button',
                  {
                    key: 'connBtn',
                    type: 'button',
                    'data-cl-act': 'connect',
                    'data-cl-sel': onlineActive ? '' : undefined,
                    onClick: onlineActive ? doDisconnectOnline : doConnectOnline,
                    disabled: !onlineActive && !roomInput.trim(),
                    style: btnStyle(onlineActive),
                  },
                  onlineActive ? t('onlineDisconnect') : t('onlineConnect'),
                ),
                onlineStatusText
                  ? h(
                      'span',
                      {
                        key: 'status',
                        style: {
                          color:
                            netView.status === 'error'
                              ? 'var(--dsh-alias-state-warn-primary)'
                              : 'var(--dsw-alias-label-secondary)',
                          whiteSpace: 'nowrap',
                        },
                      },
                      onlineStatusText,
                    )
                  : null,
              ].filter(Boolean),
            )
          : null;

      const analyzeRow = h(
        'div',
        { key: 'analyzeRow', style: { display: 'flex', alignItems: 'center', gap: 6 } },
        [
          h(
            'button',
            {
              key: 'btn',
              type: 'button',
              'data-cl-act': 'analyze',
              'data-cl-sel': analyze ? '' : undefined,
              'aria-pressed': analyze,
              onClick: changeAnalyze,
              title: t('analyze'),
              style: btnStyle(analyze),
            },
            t('analyze'),
          ),
          analyze && analyzing
            ? h(
                'span',
                {
                  key: 'pulse',
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    color: 'var(--dsw-alias-label-secondary)',
                  },
                },
                [
                  h('span', {
                    key: 'dot',
                    style: {
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: 'var(--dsw-alias-brand-primary)',
                      display: 'inline-block',
                      animation: 'chess-lite-pulse 1s ease-in-out infinite',
                    },
                  }),
                  t('analyzing'),
                ],
              )
            : null,
          analysisError
            ? h(
                'span',
                {
                  key: 'err',
                  style: { color: 'var(--dsw-alias-state-warn-primary)' },
                  title: analysisError,
                },
                t('analysisUnavailable'),
              )
            : null,
        ].filter(Boolean),
      );

      const playAsRow =
        mode === 'engine'
          ? h(
              'div',
              { key: 'playAsRow', style: { display: 'flex', alignItems: 'center', gap: 6 } },
              [
                h(
                  'span',
                  { key: 'l', 'data-cl-tag': '', style: { color: 'var(--dsw-alias-label-secondary)' } },
                  t('playAs'),
                ),
                h('div', { key: 'b', style: { display: 'flex', gap: 4 } }, [
                  h(
                    'button',
                    {
                      key: 'w',
                      type: 'button',
                      'data-cl-act': 'color-w',
                      'data-cl-sel': playerColor === 'w' ? '' : undefined,
                      'aria-pressed': playerColor === 'w',
                      onClick: () => changeColor('w'),
                      style: btnStyle(playerColor === 'w'),
                    },
                    t('colorWhite'),
                  ),
                  h(
                    'button',
                    {
                      key: 'b',
                      type: 'button',
                      'data-cl-act': 'color-b',
                      'data-cl-sel': playerColor === 'b' ? '' : undefined,
                      'aria-pressed': playerColor === 'b',
                      onClick: () => changeColor('b'),
                      style: btnStyle(playerColor === 'b'),
                    },
                    t('colorBlack'),
                  ),
                ]),
              ],
            )
          : null;

      const eloRow =
        mode === 'engine'
          ? h(
              'div',
              { key: 'eloRow', style: { display: 'flex', alignItems: 'center', gap: 6 } },
              [
                h(
                  'span',
                  { key: 'l', 'data-cl-tag': '', style: { color: 'var(--dsw-alias-label-secondary)' } },
                  t('strength'),
                ),
                h('input', {
                  key: 'slider',
                  type: 'range',
                  min: ELO_UI_MIN,
                  max: ELO_UI_MAX,
                  step: 10,
                  value: elo,
                  onChange: (e) => changeElo(Number(e.target.value)),
                  'aria-label': t('strength'),
                  'aria-valuetext': String(elo),
                  style: {
                    width: 120,
                    accentColor: 'var(--dsw-alias-brand-primary)',
                  },
                }),
                h(
                  'span',
                  {
                    key: 'v',
                    style: {
                      minWidth: 34,
                      fontVariantNumeric: 'tabular-nums',
                    },
                  },
                  String(elo),
                ),
              ],
            )
          : null;

      const thinkingRow = thinking
        ? h(
            'span',
            {
              key: 'thinking',
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: 'var(--dsw-alias-label-secondary)',
              },
            },
            [
              h('span', {
                key: 'dot',
                style: {
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: 'var(--dsw-alias-brand-primary)',
                  display: 'inline-block',
                  animation: 'chess-lite-pulse 1s ease-in-out infinite',
                },
              }),
              t('thinking'),
            ],
          )
        : null;

      const engineErrorRow =
        engineError && mode === 'local'
          ? h(
              'span',
              {
                key: 'engineError',
                style: { color: 'var(--dsw-alias-state-warn-primary)' },
                title: engineError,
              },
              t('engineUnavailable'),
            )
          : null;

      // Evaluation bar + compact readout.
      const evalBar = h(
        'div',
        {
          key: 'evalBar',
          role: 'img',
          'aria-label': `${t('evalLabel')}: ${evalText}`,
          title: `${t('evalLabel')} ${evalText}`,
          style: {
            width: 120,
            height: 8,
            borderRadius: 4,
            overflow: 'hidden',
            background: '#141b2c',
            border: '1px solid var(--dsw-alias-border-l1)',
          },
        },
        evalFraction === null
          ? null
          : h('div', {
              key: 'fill',
              style: {
                width: `${Math.round(evalFraction * 100)}%`,
                height: '100%',
                background: '#e8eaf0',
                transition: 'width 300ms ease',
              },
            }),
      );
      const evalReadout = h(
        'span',
        {
          key: 'evalText',
          style: {
            minWidth: 40,
            textAlign: 'right',
            fontVariantNumeric: 'tabular-nums',
            color: 'var(--dsw-alias-label-secondary)',
          },
        },
        evalText,
      );

      const undoBtn = h(
        'button',
        { key: 'undo', type: 'button', 'data-cl-act': 'undo', onClick: doUndo, style: btnStyle(false) },
        t('undo'),
      );
      const newGameBtn = h(
        'button',
        { key: 'newGame', type: 'button', 'data-cl-act': 'new', onClick: doNewGame, style: btnStyle(false) },
        t('newGame'),
      );

      // ----- move list + analysis section (shared by both layouts) -----
      const movesListNode = (scrollStyle) =>
        h(
          'div',
          {
            key: 'movesList',
            ref: movesScrollRef,
            style: {
              overflowX: 'hidden',
              padding: '2px 10px 6px',
              fontFamily: MONO_FONT,
              ...scrollStyle,
            },
          },
          moveNodes.length > 0
            ? moveNodes
            : h(
                'span',
                {
                  key: 'empty',
                  style: { color: 'var(--dsw-alias-label-secondary)' },
                },
                '—',
              ),
        );

      const analysisNode = analyze
        ? h(
            'div',
            {
              key: 'analysis',
              style: {
                borderTop: '1px solid var(--dsw-alias-border-l1)',
                padding: '6px 10px 8px',
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              },
            },
            [
              h('div', { key: 'head', style: PANEL_HEADER_STYLE }, t('analysis')),
              h(
                'div',
                {
                  key: 'score',
                  style: {
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 6,
                    flexWrap: 'wrap',
                  },
                },
                [
                  h(
                    'span',
                    { key: 'val', style: { fontWeight: 700, fontSize: 14 } },
                    analysisInfo
                      ? fmtEval(analysisInfo.cp, analysisInfo.mate)
                      : '—',
                  ),
                  analysisInfo
                    ? h(
                        'span',
                        {
                          key: 'depth',
                          style: {
                            fontSize: 10,
                            color: 'var(--dsw-alias-label-secondary)',
                          },
                          title: `depth ${analysisInfo.depth}`,
                        },
                        `d${analysisInfo.depth}`,
                      )
                    : null,
                  analyzing
                    ? h(
                        'span',
                        {
                          key: 'pulse',
                          style: {
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 10,
                            color: 'var(--dsw-alias-label-secondary)',
                          },
                        },
                        [
                          h('span', {
                            key: 'dot',
                            style: {
                              width: 5,
                              height: 5,
                              borderRadius: '50%',
                              background:
                                'var(--dsw-alias-brand-primary)',
                              display: 'inline-block',
                              animation:
                                'chess-lite-pulse 1s ease-in-out infinite',
                            },
                          }),
                          t('analyzing'),
                        ],
                      )
                    : null,
                ].filter(Boolean),
              ),
              h(
                'div',
                {
                  key: 'pv',
                  style: {
                    fontFamily: MONO_FONT,
                    fontSize: 11,
                    lineHeight: 1.5,
                    whiteSpace: 'normal',
                    wordBreak: 'break-word',
                  },
                },
                [
                  h(
                    'span',
                    {
                      key: 'label',
                      style: {
                        color: 'var(--dsw-alias-label-secondary)',
                        marginRight: 4,
                      },
                    },
                    `${t('bestLine')}:`,
                  ),
                  analysisInfo && analysisInfo.pv.length > 0
                    ? analysisInfo.pv.join(' ') +
                      (analysisInfo.pv.length >= PV_DISPLAY_MOVES ? ' …' : '')
                    : '—',
                ],
              ),
              // Failure notice (the toggle also switches itself off).
              analysisError
                ? h(
                    'div',
                    {
                      key: 'err',
                      style: {
                        color: 'var(--dsw-alias-state-warn-primary)',
                      },
                      title: analysisError,
                    },
                    t('analysisUnavailable'),
                  )
                : null,
            ].filter(Boolean),
          )
        : null;

      // ----- zoom controls overlaying the board -----
      const zoomBtn = (glyph, label, onClick) =>
        h(
          'button',
          {
            key: glyph,
            type: 'button',
            onClick,
            'aria-label': label,
            title: label,
            style: {
              width: 34,
              height: 34,
              borderRadius: 8,
              border: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-2)',
              color: 'var(--dsw-alias-label-primary)',
              fontSize: 16,
              lineHeight: '32px',
              padding: 0,
              cursor: 'pointer',
              font: 'inherit',
              touchAction: 'manipulation',
            },
          },
          glyph,
        );

      // Shown on touch devices (pinch is not discoverable otherwise) and
      // whenever the view is zoomed/panned, so desktop wheel-zoom users
      // get a way back. The reset glyph only appears off the default view.
      const zoomed =
        viewRef.current.scale !== 1 ||
        viewRef.current.ox !== 0 ||
        viewRef.current.oy !== 0;
      const zoomCtrls =
        dev.touchUI || zoomed
          ? h(
              'div',
              {
                key: 'zoomCtrls',
                style: {
                  position: 'absolute',
                  right: 6,
                  bottom: 6,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  zIndex: 2,
                },
              },
              [
                zoomBtn('+', t('zoomIn'), () => zoomAt(W / 2, H / 2, 1.4)),
                zoomBtn('\u2212', t('zoomOut'), () =>
                  zoomAt(W / 2, H / 2, 1 / 1.4),
                ),
                zoomed ? zoomBtn('\u2316', t('zoomReset'), resetView) : null,
              ].filter(Boolean),
            )
          : null;

      // ----- board area (shared by both layouts) -----
      // One node, one key, used by the row AND the stacked layout: React's
      // keyed reconciliation reuses this subtree (and the canvas inside)
      // when the breakpoint flips, so the mount-time canvas effect keeps
      // live nodes instead of detached ones.
      const boardWrapNode = h(
        'div',
        {
          key: 'boardWrap',
          ref: wrapRef,
          style: {
            ...(stacked
              ? { flex: '1 1 auto', minHeight: 280 }
              : { flex: 1, minHeight: 0 }),
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            padding: stacked ? 6 : 8,
            position: 'relative',
            touchAction: 'none',
          },
        },
        [
          h(
            'div',
            {
              key: 'boardBox',
              style: {
                position: 'relative',
                display: 'flex',
                maxWidth: '100%',
                maxHeight: '100%',
              },
            },
            [
              h('canvas', {
                key: 'canvas',
                ref: canvasRef,
                role: 'img',
                'aria-label': t('title'),
                style: {
                  display: 'block',
                  background: '#0d1322',
                  borderRadius: 4,
                  touchAction: 'none',
                  userSelect: 'none',
                },
              }),
              zoomCtrls,
            ],
          ),
        ],
      );

      const headerNode = h(
        'div',
        {
          key: 'header',
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: stacked ? '8px 12px' : '10px 16px',
            borderBottom: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-1)',
            flexShrink: 0,
          },
        },
        [
          h(
            'span',
            {
              key: 'label',
              style: {
                fontWeight: 700,
                fontSize: stacked ? 14 : 15,
                whiteSpace: 'nowrap',
              },
            },
            t('panel.label'),
          ),
          // Stacked layouts show the touch hint under the board instead.
          stacked
            ? null
            : h(
                'span',
                {
                  key: 'controlsHint',
                  style: {
                    marginLeft: 'auto',
                    fontSize: 12,
                    color: 'var(--dsw-alias-label-secondary)',
                    textAlign: 'right',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  },
                },
                t(dev.touchUI ? 'controlsTouch' : 'controls'),
              ),
        ].filter(Boolean),
      );

      // ----- desktop layout: controls row above, board + side panel -----
      const controlsRowNode = h(
        'div',
        {
          key: 'controlsRow',
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            padding: '8px 16px',
            borderBottom: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-1)',
            flexShrink: 0,
            fontSize: 12,
          },
        },
        [
          opponentRow,
          onlineRow,
          analyzeRow,
          playAsRow,
          eloRow,
          thinkingRow,
          engineErrorRow,
          h(
            'div',
            {
              key: 'evalGroup',
              style: {
                marginLeft: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              },
            },
            [evalBar, evalReadout, undoBtn, newGameBtn],
          ),
        ],
      );

      const sidePanelNode = h(
        'div',
        {
          key: 'side',
          style: {
            width: PANEL_WIDTH,
            flexShrink: 0,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            borderLeft: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-1)',
            fontSize: 12,
          },
        },
        [
          h(
            'div',
            {
              key: 'movesHead',
              'data-cl-tag': '',
              style: {
                ...PANEL_HEADER_STYLE,
                padding: '6px 10px 2px',
                flexShrink: 0,
              },
            },
            t('moveHistory'),
          ),
          movesListNode({ flex: 1, minHeight: 0, overflowY: 'auto' }),
          analysisNode,
        ].filter(Boolean),
      );

      // ----- stacked (mobile) layout: board above, controls below -----
      const toggleRow = (key, label, open, onToggle) =>
        h(
          'button',
          {
            key,
            type: 'button',
            onClick: onToggle,
            style: {
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              width: '100%',
              padding: '11px 12px',
              background: 'transparent',
              border: 'none',
              borderTop: '1px solid var(--dsw-alias-border-l1)',
              color: 'var(--dsw-alias-label-secondary)',
              fontSize: 11.5,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: 0.4,
              cursor: 'pointer',
              font: 'inherit',
              touchAction: 'manipulation',
            },
          },
          [
            h('span', { key: 'l' }, label),
            h('span', { key: 'c' }, open ? '\u25BE' : '\u25B8'),
          ],
        );

      // Touch hint under the board (stacked layouts only).
      const hintTextNode =
        stacked && dev.touchUI
          ? h(
              'div',
              {
                key: 'hint',
                style: {
                  padding: '0 10px 6px',
                  fontSize: 10.5,
                  color: 'var(--dsh-alias-label-secondary)',
                  textAlign: 'center',
                },
              },
              t('controlsTouch'),
            )
          : null;

      // Stacked-layout controls column: always-visible actions plus
      // collapsible Settings and Moves sections.
      const controlsNode = h(
        'div',
        {
          key: 'controls',
          style: {
            flexShrink: 0,
            borderTop: '1px solid var(--dsh-alias-border-l1)',
            background: 'var(--dsh-alias-bg-layer-1)',
          },
        },
        [
          // Always-visible actions: eval readout + undo/new game.
          h(
            'div',
            {
              key: 'actions',
              style: {
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
                padding: 8,
              },
            },
            [
              thinkingRow,
              engineErrorRow,
              evalBar,
              evalReadout,
              undoBtn,
              newGameBtn,
            ].filter(Boolean),
          ),
          toggleRow(
            'settingsToggle',
            t('settings'),
            showSettings,
            () => setShowSettings((s) => !s),
          ),
          showSettings
            ? h(
                'div',
                {
                  key: 'settingsBody',
                  style: {
                    padding: '10px 12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  },
                },
                [opponentRow, onlineRow, analyzeRow, playAsRow, eloRow].filter(Boolean),
              )
            : null,
          toggleRow(
            'movesToggle',
            t('moveHistory'),
            showMoves,
            () => setShowMoves((s) => !s),
          ),
          showMoves
            ? h(
                'div',
                {
                  key: 'movesBody',
                  style: {
                    maxHeight: 220,
                    overflowY: 'auto',
                    paddingBottom: 8,
                  },
                },
                [movesListNode({}), analysisNode].filter(Boolean),
              )
            : null,
        ].filter(Boolean),
      );

      // One body container for both layouts. boardWrapNode keeps the same
      // key and stays a direct child here in row AND stacked mode, so React
      // reuses the board/canvas DOM nodes across the breakpoint instead of
      // remounting them — a remount would detach the nodes captured by the
      // mount-time canvas effect (pointer listeners, ResizeObserver, rAF)
      // and brick the board when the window is resized across the switch.
      const bodyNode = h(
        'div',
        {
          key: 'body',
          style: {
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            display: 'flex',
            flexDirection: stacked ? 'column' : 'row',
            ...(stacked ? { overflowY: 'auto' } : {}),
          },
        },
        stacked
          ? [boardWrapNode, hintTextNode, controlsNode].filter(Boolean)
          : [boardWrapNode, sidePanelNode],
      );

      return h(
        'div',
        {
          ref: dev.rootRef,
          'data-cl-terminal': '',
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            minWidth: 0,
            minHeight: 0,
            overflow: 'hidden',
            background: 'var(--dsw-alias-bg-base)',
            color: 'var(--dsw-alias-label-primary)',
          },
        },
        [
          // Component-local style: the thinking-dot pulse, removed on unmount.
          h(
            'style',
            null,
            '@keyframes chess-lite-pulse { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }',
          ),
          // Robotic-terminal restyle: exists only while this panel is
          // mounted; every rule is scoped under [data-cl-terminal].
          h(
            'style',
            {
              key: 'terminalCss',
              'data-plugin': '@local/chess-lite',
              'data-plugin-css': 'chess-lite-terminal.css',
            },
            CL_TERMINAL_CSS,
          ),
          headerNode,
          ...(stacked ? [bodyNode] : [controlsRowNode, bodyNode]),
        ],
      );
    }

    // ------------------------------------------------------------------
    // Plugin entry: locale dictionaries, sidebar entry, main panel.
    // ------------------------------------------------------------------
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'chess-lite: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 76,
              locale: NS,
              label: () => t('panel.label'),
            },
            ChessLiteIcon,
          ),
        );
        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: PANEL_ID,
              locale: NS,
              inject: () => ({ t }),
            },
            ChessLiteGame,
          ),
        );
      },
      // Internals for node-based checks.
      // Ignored by the loader at runtime.
      _internals: {
        // Board geometry.
        CELL,
        N,
        BOARD,
        HUD_H,
        W,
        H,
        inBounds,
        // Gesture constants.
        MAX_SCALE,
        TAP_SLOP,
        TAP_MS,
        PINCH_GRACE,
        // Geometry / view-transform helpers (mobile layout + gestures).
        nowMs,
        clampScale,
        clampView,
        viewTransform,
        clientToBoard,
        viewToContent,
        cellAt,
        pinchView,
        // Device detection.
        touchCapable,
        readDeviceInfo,
        // Rules sanity (pure).
        startBoard,
        createGame,
        startGame,
        selectAt,
        tryMoveTo,
        undo,
        humanCanMove,
      },
    };
  },
});