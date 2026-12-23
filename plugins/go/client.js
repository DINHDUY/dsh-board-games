// Go (baduk) — a client panel plugin: a complete Go game as a native Harness
// Web UI panel. Board sizes 9×9 / 13×13 / 19×19; full rules — captures,
// suicide ban, positional superko, pass, and a scoring phase where dead
// groups are marked by tapping before Chinese area scoring with komi 7.5 is
// confirmed. Two opponent modes: local pass-and-play, or a built-in UCT/MCTS
// engine (Easy/Normal/Hard) that time-slices its search on the main thread so
// the panel stays responsive. Everything (rules, engine, scoring, SVG board
// rendering, input) runs in the browser; there is no host or network side.
// Responsive layout: the panel auto-detects desktop vs. mobile (coarse
// pointer, panel width) and switches between a side-panel layout and a
// stacked touch layout with large controls. Touch input supports tap-to-
// preview + tap-to-confirm moves, multi-touch pinch zoom, and drag panning;
// desktop keeps hover + click plus wheel zoom.
// Left-nav entry (sidebar.panellist, order 113) plus a main panel.
window.__ModuleLoader__.load({
  id: '@local/go',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'go.panel';
    const PANEL_ID = 'go';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Go',
        title: 'Go',
        controls: 'Click an intersection to play · Arrow keys move the cursor · Space/Enter plays · P pass · U undo',
        board: 'Board',
        opponent: 'Opponent',
        local: 'Two players',
        engine: 'Computer',
        strength: 'Strength',
        easy: 'Easy',
        normal: 'Normal',
        hard: 'Hard',
        playAs: 'Play as',
        black: 'Black',
        white: 'White',
        blackToMove: 'Black to move',
        whiteToMove: 'White to move',
        yourTurn: 'Your turn',
        engineTurn: 'Computer to move',
        thinking: 'Computer thinking…',
        captures: 'Captures',
        komi: 'Komi 7.5',
        moves: 'Moves',
        passMove: 'pass',
        resignMove: 'resign',
        pass: 'Pass',
        undo: 'Undo',
        resign: 'Resign',
        resignQ: 'Sure?',
        newGame: 'New game',
        scoring: 'Scoring',
        scoringHint: 'Click a group to mark it dead, then confirm',
        confirm: 'Confirm score',
        resume: 'Resume play',
        scoreLine: 'Black {b} · White {w}',
        gameOver: 'Game over',
        resultB: 'Black wins by {n}',
        resultW: 'White wins by {n}',
        resultResignB: 'Black wins — White resigned',
        resultResignW: 'White wins — Black resigned',
        controlsTouch:
          'Tap to preview · Tap again to play · Pinch to zoom · Drag to pan',
        tapAgain: 'Tap {c} again to play',
        settings: 'Settings',
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        zoomReset: 'Reset view',
      },

      zh: {
        'panel.label': '围棋',
        title: '围棋',
        controls: '点击交叉点落子 · 方向键移动光标 · 空格/回车落子 · P 停一手 · U 悔棋',
        board: '棋盘',
        opponent: '对手',
        local: '本地双人',
        engine: '电脑',
        strength: '棋力',
        easy: '简单',
        normal: '普通',
        hard: '困难',
        playAs: '执棋',
        black: '黑方',
        white: '白方',
        blackToMove: '黑方走棋',
        whiteToMove: '白方走棋',
        yourTurn: '你的回合',
        engineTurn: '电脑走棋',
        thinking: '电脑思考中…',
        captures: '提子',
        komi: '贴目 7.5',
        moves: '棋谱',
        passMove: '停一手',
        resignMove: '认输',
        pass: '停一手',
        undo: '悔棋',
        resign: '认输',
        resignQ: '确认?',
        newGame: '新对局',
        scoring: '数子',
        scoringHint: '点击棋块标记死活，然后确认',
        confirm: '确认结果',
        resume: '继续对局',
        scoreLine: '黑 {b} · 白 {w}',
        gameOver: '对局结束',
        resultB: '黑方胜 {n} 子',
        resultW: '白方胜 {n} 子',
        resultResignB: '黑方胜 — 白方认输',
        resultResignW: '白方胜 — 黑方认输',
        controlsTouch: '点选预览 · 再点落子 · 双指缩放 · 拖动平移',
        tapAgain: '再点一次 {c} 落子',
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
    // Constants and board geometry.
    // ------------------------------------------------------------------
    const EMPTY = 0;
    const BLACK = 1;
    const WHITE = 2;
    const PASS = -1; // log/history sentinel for a pass
    const RESIGN = -2; // log sentinel for a resignation
    const KOMI = 7.5; // Chinese area-scoring komi for White
    const COLS = 'ABCDEFGHJKLMNOPQRST'; // Go convention: no "I"
    const SIZES = [9, 13, 19];

    const MARGIN = 34; // logical space around the grid for coordinates
    const CELL = 32; // logical distance between intersections

    function geom(N) {
      const span = (N - 1) * CELL;
      return { span, size: span + MARGIN * 2 };
    }
    function px(i) {
      return MARGIN + i * CELL;
    }

    function starPoints(N) {
      if (N === 9) return [[2, 2], [6, 2], [2, 6], [6, 6], [4, 4]];
      if (N === 13) return [[3, 3], [9, 3], [3, 9], [9, 9], [6, 6]];
      if (N === 19) {
        return [
          [3, 3], [9, 3], [15, 3],
          [3, 9], [9, 9], [15, 9],
          [3, 15], [9, 15], [15, 15],
        ];
      }
      return [];
    }

    function coordOf(N, idx) {
      return COLS[idx % N] + String(N - ((idx / N) | 0));
    }

    function nowMs() {
      return typeof performance !== 'undefined' && performance.now
        ? performance.now()
        : Date.now();
    }
    const rng = Math.random;

    function fmt(n) {
      return Number.isInteger(n) ? String(n) : n.toFixed(1);
    }

    // ------------------------------------------------------------------
    // Board view transforms (zoom/pan) and pointer mapping. Pure helpers:
    // the view is {scale, ox, oy} applied to the board content as
    // `translate(ox, oy) scale(scale)`; all of these are exercised by the
    // headless tests through the _engine seam.
    // ------------------------------------------------------------------
    const MAX_SCALE = 4; // pinch/wheel zoom limit

    function clampScale(s) {
      return Math.min(MAX_SCALE, Math.max(1, s));
    }

    // Keep the board inside the viewport: at scale s each pan offset lives
    // in [size*(1-s), 0]; at scale 1 the view is pinned to the origin.
    function clampView(vw, size) {
      const scale = clampScale(vw.scale);
      const min = size * (1 - scale);
      return {
        scale,
        ox: Math.min(0, Math.max(min, vw.ox)),
        oy: Math.min(0, Math.max(min, vw.oy)),
      };
    }

    function viewTransform(vw) {
      return `translate(${vw.ox} ${vw.oy}) scale(${vw.scale})`;
    }

    // Map client (CSS px) coordinates into the SVG viewBox space, honouring
    // preserveAspectRatio="xMidYMid meet" (the content may be letterboxed
    // inside a non-square container).
    function clientToSvg(clientX, clientY, rect, size) {
      const s = Math.min(rect.width, rect.height) / size;
      if (!(s > 0)) return null;
      return {
        x: (clientX - rect.left - (rect.width - size * s) / 2) / s,
        y: (clientY - rect.top - (rect.height - size * s) / 2) / s,
      };
    }

    // ViewBox coordinates + the current view -> board intersection index,
    // or -1 when the point maps outside the grid.
    function svgToIdx(sx, sy, view, N) {
      const bx = (sx - view.ox) / view.scale;
      const by = (sy - view.oy) / view.scale;
      const gx = Math.round((bx - MARGIN) / CELL);
      const gy = Math.round((by - MARGIN) / CELL);
      if (gx < 0 || gx >= N || gy < 0 || gy >= N) return -1;
      return gy * N + gx;
    }

    // Pinch gesture: change the scale from s0 to `scaleRaw` while keeping
    // the board point under (mid0x, mid0y) pinned to (mid1x, mid1y), then
    // clamp into the pannable range. Midpoints are in viewBox coordinates.
    function pinchView(
      s0, ox0, oy0, mid0x, mid0y, scaleRaw, mid1x, mid1y, size,
    ) {
      const scale = clampScale(scaleRaw);
      const bx = (mid0x - ox0) / s0;
      const by = (mid0y - oy0) / s0;
      return clampView(
        { scale, ox: mid1x - scale * bx, oy: mid1y - scale * by },
        size,
      );
    }

    // ------------------------------------------------------------------
    // Rules engine.
    //
    // A game object `g` owns the board plus scratch buffers shared by every
    // group/liberty scan (single-threaded, never re-entrant):
    //   nb        neighbor lists per intersection
    //   finder    stamp arrays + explicit stack for flood fills
    //   stonesBuf live buffer of the most recent group's stones
    //   libsOut   liberty count of the most recent group
    //   scratch   throwaway board for what-if scans
    // ------------------------------------------------------------------
    function makeNeighbors(N) {
      const nb = new Array(N * N);
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const list = [];
          if (x > 0) list.push(y * N + x - 1);
          if (x < N - 1) list.push(y * N + x + 1);
          if (y > 0) list.push((y - 1) * N + x);
          if (y < N - 1) list.push((y + 1) * N + x);
          nb[y * N + x] = list;
        }
      }
      return nb;
    }

    function createGame(N) {
      const board = new Uint8Array(N * N);
      return {
        N,
        nb: makeNeighbors(N),
        finder: {
          stoneStamp: new Int32Array(N * N),
          libStamp: new Int32Array(N * N),
          mark: 0,
          stack: new Int32Array(N * N),
        },
        stonesBuf: [],
        libsOut: 0,
        scratch: new Uint8Array(N * N),
        candBuf: new Int32Array(N * N),
        weightBuf: new Float64Array(N * N),
        visitedBuf: new Uint8Array(N * N),
        board,
        toPlay: BLACK,
        captures: [0, 0], // stones captured BY black, BY white
        lastMove: -1,
        passCount: 0,
        // Positional superko: every board position that has occurred.
        positions: new Set([posKey(board)]),
        history: [], // undo stack
        log: [], // {color, idx} one entry per move/pass/resign
        phase: 'playing', // 'playing' | 'scoring' | 'over'
        dead: new Set(), // scoring: indices marked dead
        result: null, // {winner, margin|null, black?, white?, resign}
        cursor: { x: (N / 2) | 0, y: (N / 2) | 0 },
        keyboard: false,
      };
    }

    function posKey(board) {
      let s = '';
      for (let i = 0; i < board.length; i++) s += board[i];
      return s;
    }

    // Flood-fills the group containing `start` on `board`, marking stones and
    // liberties with a fresh stamp. Returns nothing; the group's stones end
    // up in g.stonesBuf (live buffer — copy before another scan) and its
    // liberty count in g.libsOut.
    function groupInfo(board, g, start) {
      const f = g.finder;
      let mark = f.mark + 1;
      if (mark > 2000000000) {
        f.stoneStamp.fill(0);
        f.libStamp.fill(0);
        mark = 1;
      }
      f.mark = mark;
      const nb = g.nb;
      const color = board[start];
      const stones = g.stonesBuf;
      stones.length = 0;
      const stack = f.stack;
      let sp = 0;
      f.stoneStamp[start] = mark;
      stack[sp++] = start;
      let libs = 0;
      while (sp > 0) {
        const cur = stack[--sp];
        stones.push(cur);
        const nbs = nb[cur];
        for (let i = 0; i < nbs.length; i++) {
          const n = nbs[i];
          const v = board[n];
          if (v === EMPTY) {
            if (f.libStamp[n] !== mark) {
              f.libStamp[n] = mark;
              libs++;
            }
          } else if (v === color && f.stoneStamp[n] !== mark) {
            f.stoneStamp[n] = mark;
            stack[sp++] = n;
          }
        }
      }
      g.libsOut = libs;
      return stones;
    }

    // Removes enemy groups adjacent to `idx` that would have zero liberties
    // after the stone at `idx`. Mutates `board`. Returns captures count.
    function removeCaptured(board, g, idx) {
      // Fresh stamp generation: the dedup check below treats "stamped with
      // the current mark" as "visited in this call", but the mark is shared
      // with every earlier groupInfo scan (ordering, capture counts, the
      // previous simulate). Without bumping, an enemy group stamped by the
      // most recent unrelated scan would be skipped here — missing a
      // capture and possibly misjudging the move as suicide.
      g.finder.mark += 1;
      const color = board[idx];
      const opp = 3 - color;
      let captured = 0;
      const nbs = g.nb[idx];
      for (let i = 0; i < nbs.length; i++) {
        const n = nbs[i];
        if (board[n] === opp && g.finder.stoneStamp[n] !== g.finder.mark) {
          groupInfo(board, g, n);
          if (g.libsOut === 0) {
            const stones = g.stonesBuf;
            for (let k = 0; k < stones.length; k++) {
              board[stones[k]] = EMPTY;
              captured++;
            }
          }
        }
      }
      return captured;
    }

    // Full-legality preview of playing `idx` for `color` on the real game:
    // occupancy, captures, suicide and positional superko. Returns
    // {board, captured, key} or null when the move is illegal.
    function simulate(g, idx, color) {
      if (g.board[idx] !== EMPTY) return null;
      const b = Uint8Array.from(g.board);
      b[idx] = color;
      const captured = removeCaptured(b, g, idx);
      groupInfo(b, g, idx);
      if (g.libsOut === 0) return null; // suicide
      const key = posKey(b);
      if (g.positions.has(key)) return null; // positional superko
      return { board: b, captured, key };
    }

    function play(g, idx) {
      if (g.phase !== 'playing') return false;
      const color = g.toPlay;
      const sim = simulate(g, idx, color);
      if (sim === null) return false;
      g.history.push({
        type: 'move',
        idx,
        color,
        boardBefore: Uint8Array.from(g.board),
        capsBefore: [g.captures[0], g.captures[1]],
        key: sim.key,
        lastBefore: g.lastMove,
        passBefore: g.passCount,
        logLen: g.log.length,
      });
      g.board = sim.board;
      g.positions.add(sim.key);
      if (color === BLACK) g.captures[0] += sim.captured;
      else g.captures[1] += sim.captured;
      g.lastMove = idx;
      g.passCount = 0;
      g.log.push({ color, idx });
      g.toPlay = 3 - color;
      return true;
    }

    function passMove(g) {
      if (g.phase !== 'playing') return false;
      const color = g.toPlay;
      g.history.push({
        type: 'pass',
        color,
        lastBefore: g.lastMove,
        passBefore: g.passCount,
        logLen: g.log.length,
      });
      g.log.push({ color, idx: PASS });
      g.lastMove = -1;
      g.passCount++;
      g.toPlay = 3 - color;
      if (g.passCount >= 2) {
        g.phase = 'scoring';
        g.dead = new Set();
      }
      return true;
    }

    function resignGame(g, color) {
      if (g.phase !== 'playing') return false;
      g.history.push({
        type: 'resign',
        color,
        lastBefore: g.lastMove,
        passBefore: g.passCount,
        logLen: g.log.length,
      });
      g.log.push({ color, idx: RESIGN });
      g.result = { winner: 3 - color, margin: null, resign: true };
      g.phase = 'over';
      return true;
    }

    // Pops history until it is `humanColor`'s turn again (engine mode pops
    // the engine's reply as well). Works from playing/scoring/over states.
    function undoGame(g, humanColor, engineMode) {
      if (g.history.length === 0) return false;
      const popOne = () => {
        const e = g.history.pop();
        if (e.type === 'move') {
          g.board = e.boardBefore;
          g.positions.delete(e.key);
          g.captures[0] = e.capsBefore[0];
          g.captures[1] = e.capsBefore[1];
        }
        g.lastMove = e.lastBefore;
        g.passCount = e.passBefore;
        g.log.length = e.logLen;
        g.toPlay = e.color;
      };
      popOne();
      if (engineMode && g.history.length > 0 && g.toPlay !== humanColor) {
        popOne();
      }
      g.phase = 'playing';
      g.result = null;
      g.dead = new Set();
      return true;
    }

    // Scoring phase: clicking a stone toggles its whole group dead/alive.
    function toggleDeadGroup(g, idx) {
      if (g.phase !== 'scoring') return false;
      if (g.board[idx] === EMPTY) return false;
      const list = groupInfo(g.board, g, idx).slice();
      const isDead = g.dead.has(list[0]);
      for (let i = 0; i < list.length; i++) {
        if (isDead) g.dead.delete(list[i]);
        else g.dead.add(list[i]);
      }
      return true;
    }

    // Chinese area scoring: alive stones + territory (empty regions — with
    // dead stones treated as empty — bordered by one color only), plus komi
    // for White. Also returns per-region ownership for rendering.
    function scoreArea(g) {
      const N = g.N;
      const b = g.board;
      const nb = g.nb;
      const isOpen = (i) => b[i] === EMPTY || g.dead.has(i);
      const visited = new Uint8Array(N * N);
      const regions = [];
      let blackTerr = 0;
      let whiteTerr = 0;
      for (let i = 0; i < N * N; i++) {
        if (!isOpen(i) || visited[i]) continue;
        visited[i] = 1;
        const stack = [i];
        const pts = [];
        let borderB = false;
        let borderW = false;
        while (stack.length > 0) {
          const cur = stack.pop();
          pts.push(cur);
          const nbs = nb[cur];
          for (let k = 0; k < nbs.length; k++) {
            const n = nbs[k];
            const v = b[n];
            if (isOpen(n)) {
              if (!visited[n]) {
                visited[n] = 1;
                stack.push(n);
              }
            } else if (v === BLACK) borderB = true;
            else borderW = true;
          }
        }
        let owner = 0;
        if (borderB && !borderW) {
          owner = BLACK;
          blackTerr += pts.length;
        } else if (borderW && !borderB) {
          owner = WHITE;
          whiteTerr += pts.length;
        }
        regions.push({ points: pts, owner });
      }
      let blackStones = 0;
      let whiteStones = 0;
      for (let i = 0; i < N * N; i++) {
        if (b[i] === BLACK && !g.dead.has(i)) blackStones++;
        else if (b[i] === WHITE && !g.dead.has(i)) whiteStones++;
      }
      const black = blackStones + blackTerr;
      const white = whiteStones + whiteTerr + KOMI;
      return {
        black,
        white,
        regions,
        blackStones,
        whiteStones,
        blackTerr,
        whiteTerr,
      };
    }

    function confirmScore(g) {
      if (g.phase !== 'scoring') return null;
      const sc = scoreArea(g);
      const winner = sc.black > sc.white ? BLACK : WHITE;
      g.result = {
        winner,
        margin: Math.abs(sc.black - sc.white),
        black: sc.black,
        white: sc.white,
        resign: false,
      };
      g.phase = 'over';
      return g.result;
    }

    function resumePlay(g) {
      if (g.phase !== 'scoring') return false;
      g.phase = 'playing';
      g.passCount = 0;
      g.dead = new Set();
      return true;
    }

    function firstLegal(g, color) {
      for (let i = 0; i < g.N * g.N; i++) {
        if (g.board[i] === EMPTY && simulate(g, i, color) !== null) return i;
      }
      return PASS;
    }

    // ------------------------------------------------------------------
    // Engine: UCT/MCTS over the local rules with a biased-random rollout
    // policy. The search is stepped in small time slices (step()) so the UI
    // thread stays responsive; the game loop calls step() from setTimeout
    // until it reports finished.
    // ------------------------------------------------------------------
    const STRENGTHS = {
      easy: { visits: 400, ms: 400, C: 2.5, blunder: 0.3, orderNoise: 3 },
      normal: { visits: 1000, ms: 800, C: 1.4, blunder: 0.06, orderNoise: 1.2 },
      hard: { visits: 2500, ms: 1600, C: 1.0, blunder: 0, orderNoise: 0.3 },
    };

    function cheb(idx, j, N) {
      const dx = Math.abs((idx % N) - (j % N));
      const dy = Math.abs(((idx / N) | 0) - ((j / N) | 0));
      return dx > dy ? dx : dy;
    }

    function hasNeighbor(board, g, idx) {
      const nbs = g.nb[idx];
      for (let i = 0; i < nbs.length; i++) {
        if (board[nbs[i]] !== EMPTY) return true;
      }
      return false;
    }

    // True when `idx` looks like an eye for `color`: every orthogonal
    // neighbor is own and no diagonal neighbor is enemy.
    function isEye(board, g, idx, color) {
      if (board[idx] !== EMPTY) return false;
      const N = g.N;
      const nbs = g.nb[idx];
      for (let i = 0; i < nbs.length; i++) {
        if (board[nbs[i]] !== color) return false;
      }
      const x = idx % N;
      const y = (idx / N) | 0;
      const dx = [1, 1, -1, -1];
      const dy = [1, -1, 1, -1];
      for (let i = 0; i < 4; i++) {
        const nx = x + dx[i];
        const ny = y + dy[i];
        if (nx < 0 || nx >= N || ny < 0 || ny >= N) continue;
        if (board[ny * N + nx] === 3 - color) return false;
      }
      return true;
    }

    // True when playing `idx` captures an adjacent enemy group. The group's
    // current liberty count is 1 only when its sole liberty is `idx`
    // (idx is empty and adjacent), so the stone at idx captures it.
    function hasCapture(board, g, idx, color) {
      const opp = 3 - color;
      const nbs = g.nb[idx];
      for (let i = 0; i < nbs.length; i++) {
        const n = nbs[i];
        if (board[n] === opp) {
          groupInfo(board, g, n);
          if (g.libsOut === 1) return true;
        }
      }
      return false;
    }

    // True when the stone at `idx` would leave its group with one liberty
    // (self-atari), ignoring the possibility of a capture saving it.
    function wouldSelfAtari(board, g, idx, color) {
      if (hasCapture(board, g, idx, color)) return false;
      const sc = g.scratch;
      sc.set(board);
      sc[idx] = color;
      groupInfo(sc, g, idx);
      return g.libsOut === 1;
    }

    // Applies `idx` for `color` on the mutable board `b` (captures included).
    // Returns captures count, or -1 for suicide (the board is left with the
    // stone removed; callers of scratch boards simply discard it).
    function applyRaw(b, g, idx, color) {
      b[idx] = color;
      const captured = removeCaptured(b, g, idx);
      groupInfo(b, g, idx);
      if (g.libsOut === 0) {
        b[idx] = EMPTY;
        return -1;
      }
      return captured;
    }

    function createSearch(g, strength, deadline) {
      const cfg = STRENGTHS[strength] || STRENGTHS.normal;
      const N = g.N;
      const total = N * N;
      // Bigger boards get proportionally fewer visits; the deadline caps
      // wall time regardless.
      const boardScale = N === 9 ? 1 : N === 13 ? 0.65 : 0.45;
      const visitBudget = Math.max(40, Math.round(cfg.visits * boardScale));
      const rootColor = g.toPlay;

      // Node shape:
      //   move    move that led here (PASS/-1, or null at the root)
      //   mover   color that played `move` to reach this node
      //   side    color to move at this node
      //   board   board after `move` (shared reference for pass nodes)
      //   n, w    visits and wins, both from `mover`'s perspective
      //   passed  previous move was a pass (pass-pass ends the node)
      //   terminal  pass-pass position: scored directly, no rollout
      const root = {
        move: null,
        mover: null,
        side: rootColor,
        board: Uint8Array.from(g.board),
        parent: null,
        children: [],
        untried: null,
        n: 0,
        w: 0,
        passed: false,
        terminal: false,
        lastMove: -1,
      };

      // Root candidates use full legality (including superko) against the
      // real game; deeper nodes use the fast suicide-only check.
      const cands = [];
      for (let i = 0; i < total; i++) {
        if (g.board[i] !== EMPTY) continue;
        if (simulate(g, i, rootColor) === null) continue;
        cands.push(i);
      }
      orderCands(cands, g.board, rootColor, -1);
      cands.push(PASS);
      root.untried = cands;

      let visits = 0;
      let finished = false;

      function orderCands(list, board, color, lastMove) {
        const scored = new Array(list.length);
        for (let i = 0; i < list.length; i++) {
          const idx = list[i];
          scored[i] = {
            idx,
            s: orderScore(board, idx, color, lastMove) + (rng() - 0.5) * cfg.orderNoise,
          };
        }
        scored.sort((a, b) => b.s - a.s);
        list.length = 0;
        for (let i = 0; i < scored.length; i++) list.push(scored[i].idx);
      }

      function orderScore(board, idx, color, lastMove) {
        const x = idx % N;
        const y = (idx / N) | 0;
        const edge = Math.min(x, N - 1 - x, y, N - 1 - y);
        let s = 0;
        if (edge === 0) s -= 2.5;
        else if (edge === 1) s -= 0.75;
        else if (edge <= 3) s += 0.75;
        if (hasNeighbor(board, g, idx)) s += 1.5;
        if (lastMove >= 0 && lastMove !== PASS && cheb(idx, lastMove, N) <= 2) {
          s += 1.25;
        }
        const cap = hasCapture(board, g, idx, color);
        if (cap) s += 3;
        if (wouldSelfAtari(board, g, idx, color)) s -= 2.5;
        if (isEye(board, g, idx, color)) s -= 12;
        return s;
      }

      // Fast legality scan for tree/rollout boards: occupancy + suicide only
      // (superko repetitions are astronomically rare in hypothetical lines).
      function legalMovesFor(board, color) {
        const out = [];
        const sc = g.scratch;
        for (let i = 0; i < total; i++) {
          if (board[i] !== EMPTY) continue;
          sc.set(board);
          if (applyRaw(sc, g, i, color) >= 0) out.push(i);
        }
        return out;
      }

      function expand(node, mv) {
        const side = node.side;
        if (mv === PASS) {
          const child = {
            move: PASS,
            mover: side,
            side: 3 - side,
            board: node.board,
            parent: node,
            children: [],
            untried: [],
            n: 0,
            w: 0,
            passed: true,
            terminal: node.passed,
            lastMove: -1,
          };
          if (!node.passed) {
            child.untried = legalMovesFor(node.board, 3 - side);
            orderCands(child.untried, node.board, 3 - side, -1);
          }
          node.children.push(child);
          return child;
        }
        const b = Uint8Array.from(node.board);
        const captured = applyRaw(b, g, mv, side);
        if (captured < 0) return null; // pre-filtered; safety net
        const child = {
          move: mv,
          mover: side,
          side: 3 - side,
          board: b,
          parent: node,
          children: [],
          untried: null,
          n: 0,
          w: 0,
          passed: false,
          terminal: false,
          lastMove: mv,
        };
        child.untried = legalMovesFor(b, 3 - side);
        orderCands(child.untried, b, 3 - side, mv);
        node.children.push(child);
        return child;
      }

      // Biased-random playout policy: positional weights only (adjacency,
      // response to the last move, edge penalty, eye skip). Capture and
      // self-atari awareness lives in the tree ordering, where it is
      // affordable.
      function pickPolicyMove(b, color, lastMove) {
        const cand = g.candBuf;
        const wbuf = g.weightBuf;
        let nc = 0;
        let weightSum = 0;
        for (let i = 0; i < total; i++) {
          if (b[i] !== EMPTY) continue;
          if (isEye(b, g, i, color)) continue;
          let w = 1;
          const nbr = hasNeighbor(b, g, i);
          if (nbr) w *= 2.2;
          if (lastMove >= 0 && lastMove !== PASS && cheb(i, lastMove, N) <= 1) {
            w *= 2.4;
          }
          const x = i % N;
          const y = (i / N) | 0;
          const edge = Math.min(x, N - 1 - x, y, N - 1 - y);
          if (edge === 0) w *= 0.3;
          else if (edge === 1 && !nbr) w *= 0.6;
          cand[nc] = i;
          wbuf[nc] = w;
          nc++;
          weightSum += w;
        }
        if (nc === 0) return PASS;
        let r = rng() * weightSum;
        for (let k = 0; k < nc; k++) {
          r -= wbuf[k];
          if (r <= 0) return cand[k];
        }
        return cand[nc - 1];
      }

      // Territory + stones on the final playout position (no dead-stone
      // detection, no komi — the value is only a rollout signal).
      function quickScore(b) {
        const visited = g.visitedBuf;
        visited.fill(0);
        const nb = g.nb;
        let blackTerr = 0;
        let whiteTerr = 0;
        for (let i = 0; i < total; i++) {
          if (b[i] !== EMPTY || visited[i]) continue;
          visited[i] = 1;
          const stack = [i];
          let size = 0;
          let borderB = false;
          let borderW = false;
          while (stack.length > 0) {
            const cur = stack.pop();
            size++;
            const nbs = nb[cur];
            for (let k = 0; k < nbs.length; k++) {
              const n = nbs[k];
              const v = b[n];
              if (v === EMPTY) {
                if (!visited[n]) {
                  visited[n] = 1;
                  stack.push(n);
                }
              } else if (v === BLACK) borderB = true;
              else borderW = true;
            }
          }
          if (borderB && !borderW) blackTerr += size;
          else if (borderW && !borderB) whiteTerr += size;
        }
        let blackStones = 0;
        let whiteStones = 0;
        for (let i = 0; i < total; i++) {
          if (b[i] === BLACK) blackStones++;
          else if (b[i] === WHITE) whiteStones++;
        }
        return { black: blackStones + blackTerr, white: whiteStones + whiteTerr };
      }

      function rollout(board, side, lastMove) {
        const b = Uint8Array.from(board);
        let s = side;
        let lm = lastMove;
        let passes = 0;
        let empties = 0;
        for (let i = 0; i < total; i++) if (b[i] === EMPTY) empties++;
        for (let step = 0; step < total + 2; step++) {
          if (passes >= 2 || empties === 0) break;
          const passP = empties <= N ? 0.55 : empties < total * 0.08 ? 0.05 : 0.004;
          if (rng() < passP) {
            passes++;
            s = 3 - s;
            lm = -1;
            continue;
          }
          const mv = pickPolicyMove(b, s, lm);
          if (mv === PASS) {
            passes++;
            s = 3 - s;
            lm = -1;
            continue;
          }
          const captured = applyRaw(b, g, mv, s);
          if (captured < 0) {
            // Should not happen (policy avoids self-atari/suicide shapes);
            // treat as a pass to stay safe.
            passes++;
            s = 3 - s;
            lm = -1;
            continue;
          }
          empties -= 1 - captured;
          lm = mv;
          passes = 0;
          s = 3 - s;
        }
        const sc = quickScore(b);
        return sc.black > sc.white ? BLACK : sc.white > sc.black ? WHITE : 0;
      }

      function winnerValue(winner, mover) {
        return winner === mover ? 1 : winner === 0 ? 0.5 : 0;
      }

      function iterate() {
        // Tree descent: pick the best-UCT child while the node is exhausted.
        let node = root;
        while (
          node.untried !== null &&
          node.untried.length === 0 &&
          node.children.length > 0
        ) {
          let bestC = null;
          let bestV = -Infinity;
          const ln = Math.log(node.n + 1);
          for (let i = 0; i < node.children.length; i++) {
            const c = node.children[i];
            const v = c.w / c.n + cfg.C * Math.sqrt(ln / c.n);
            if (v > bestV) {
              bestV = v;
              bestC = c;
            }
          }
          node = bestC;
        }
        // Expand one untried move (top-ordered most of the time).
        if (node.untried !== null && node.untried.length > 0) {
          let mi;
          if (node.untried.length > 4 && rng() < 0.7) mi = (rng() * 2) | 0;
          else mi = (rng() * node.untried.length) | 0;
          const mv = node.untried.splice(mi, 1)[0];
          const child = expand(node, mv);
          if (child === null) {
            visits++;
            return;
          }
          node = child;
        }
        // Evaluate: terminal pass-pass positions score directly; everything
        // else plays out a biased-random rollout.
        let value;
        let winner;
        if (node.terminal) {
          const sc = quickScore(node.board);
          winner = sc.black > sc.white ? BLACK : sc.white > sc.black ? WHITE : 0;
        } else {
          winner = rollout(node.board, node.side, node.lastMove);
        }
        value = winnerValue(winner, node.mover);
        // Backpropagate, alternating perspective up to (not including) root.
        let cur = node;
        let v = value;
        while (cur !== null && cur.mover !== null) {
          cur.n++;
          cur.w += v;
          v = 1 - v;
          cur = cur.parent;
        }
        root.n++;
        visits++;
      }

      // Runs until the visit/time budget is exhausted or a ~12ms slice ends.
      // Returns true when the search is finished.
      function step() {
        const t0 = nowMs();
        while (visits < visitBudget) {
          if (nowMs() > deadline) {
            finished = true;
            break;
          }
          if ((visits & 7) === 0 && nowMs() - t0 > 12) break; // yield to UI
          iterate();
        }
        if (visits >= visitBudget) finished = true;
        return finished;
      }

      // Stones captured by playing `idx` for `color` on the real board (0
      // when none). Adjacent enemy groups are deduplicated through the
      // finder stamps; a group whose only liberty is `idx` dies.
      function captureCountAt(idx, color) {
        // Fresh stamp generation, same reason as removeCaptured: a stale
        // mark from an earlier scan must not make the dedup check skip an
        // enemy group that this call has not visited yet.
        g.finder.mark += 1;
        const opp = 3 - color;
        let count = 0;
        const nbs = g.nb[idx];
        for (let i = 0; i < nbs.length; i++) {
          const n = nbs[i];
          if (
            g.board[n] === opp &&
            g.finder.stoneStamp[n] !== g.finder.mark
          ) {
            groupInfo(g.board, g, n);
            if (g.libsOut === 1) count += g.stonesBuf.length;
          }
        }
        return count;
      }

      // The biggest immediate capture of 2+ stones, or null. MCTS at lite
      // visit counts cannot reliably see multi-stone captures through
      // rollout noise (win rates compress when one side is already ahead),
      // so move selection overrides with this tactic.
      function bestCaptureMove() {
        let bestIdx = -1;
        let bestN = 1;
        for (let i = 0; i < total; i++) {
          if (g.board[i] !== EMPTY) continue;
          const n = captureCountAt(i, rootColor);
          if (n > bestN) {
            bestN = n;
            bestIdx = i;
          }
        }
        return bestIdx === -1 ? null : { idx: bestIdx, n: bestN };
      }

      // The move to play: the root child with the most visits, with an
      // easy-mode blunder chance, overridden when a 2+ stone capture is
      // available. PASS when nothing was explored.
      function result() {
        let bestC = null;
        for (let i = 0; i < root.children.length; i++) {
          const c = root.children[i];
          if (c.n === 0) continue;
          if (
            bestC === null ||
            c.n > bestC.n ||
            (c.n === bestC.n && c.w > bestC.w)
          ) {
            bestC = c;
          }
        }
        let mv;
        if (bestC === null) {
          mv = PASS;
        } else {
          mv = bestC.move;
          if (cfg.blunder > 0 && rng() < cfg.blunder && root.children.length > 1) {
            const sorted = root.children
              .filter((c) => c.n > 0)
              .sort((a, b) => b.n - a.n);
            if (sorted.length > 1 && rng() < 0.6) bestC = sorted[1];
            else bestC = sorted[(rng() * sorted.length) | 0];
            mv = bestC.move;
          }
        }
        const cap = bestCaptureMove();
        if (
          cap !== null &&
          (mv === PASS || captureCountAt(mv, rootColor) < cap.n)
        ) {
          if (simulate(g, cap.idx, rootColor) !== null) mv = cap.idx;
        }
        return mv;
      }

      return { step, result, root };
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark tile, wooden board, black and white stones.
    // ------------------------------------------------------------------
    function GoIcon() {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: 20,
          height: 20,
          'aria-hidden': true,
          fill: 'none',
        },
        [
          h('rect', {
            key: 'tile',
            x: 4,
            y: 4,
            width: 56,
            height: 56,
            rx: 9,
            fill: '#0b1020',
            stroke: 'rgba(214, 170, 110, 0.45)',
            strokeWidth: 2,
          }),
          h('rect', {
            key: 'wood',
            x: 12,
            y: 12,
            width: 40,
            height: 40,
            rx: 3,
            fill: '#c9974f',
          }),
          h('g', {
            key: 'grid',
            stroke: 'rgba(90, 62, 30, 0.8)',
            strokeWidth: 1,
          }, [
            h('line', { key: 'v1', x1: 20, y1: 16, x2: 20, y2: 48 }),
            h('line', { key: 'v2', x1: 32, y1: 16, x2: 32, y2: 48 }),
            h('line', { key: 'v3', x1: 44, y1: 16, x2: 44, y2: 48 }),
            h('line', { key: 'h1', x1: 16, y1: 20, x2: 48, y2: 20 }),
            h('line', { key: 'h2', x1: 16, y1: 32, x2: 48, y2: 32 }),
            h('line', { key: 'h3', x1: 16, y1: 44, x2: 48, y2: 44 }),
          ]),
          h('g', { key: 'hoshi', fill: 'rgba(90, 62, 30, 0.9)' }, [
            h('circle', { key: 's1', cx: 20, cy: 20, r: 1.6 }),
            h('circle', { key: 's2', cx: 44, cy: 20, r: 1.6 }),
            h('circle', { key: 's3', cx: 20, cy: 44, r: 1.6 }),
            h('circle', { key: 's4', cx: 44, cy: 44, r: 1.6 }),
            h('circle', { key: 's5', cx: 32, cy: 32, r: 1.6 }),
          ]),
          h('circle', {
            key: 'black',
            cx: 26,
            cy: 38,
            r: 6,
            fill: '#14141a',
            stroke: 'rgba(255, 255, 255, 0.22)',
            strokeWidth: 1,
          }),
          h('circle', {
            key: 'white',
            cx: 38,
            cy: 26,
            r: 6,
            fill: '#f2efe6',
            stroke: 'rgba(0, 0, 0, 0.18)',
            strokeWidth: 1,
          }),
        ],
      );
    }

    // ------------------------------------------------------------------
    // Main panel
    // ------------------------------------------------------------------
    const btnBase = {
      padding: '7px 0',
      fontSize: 12.5,
      borderRadius: 6,
      border: '1px solid var(--dsw-alias-border-l1)',
      background: 'var(--dsw-alias-bg-layer-2)',
      color: 'var(--dsw-alias-fg-primary)',
      cursor: 'pointer',
      font: 'inherit',
      touchAction: 'manipulation',
    };
    const btnOff = { ...btnBase, opacity: 0.45, cursor: 'default' };

    // ------------------------------------------------------------------
    // Device detection. Auto-switches between the desktop (row) layout and
    // the stacked mobile layout, and between mouse and touch interaction.
    // Listens for resize / orientation / pointer changes, so rotating a
    // tablet or dragging a window edge re-layouts the panel live.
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

    function GoGame(props) {
      const { t } = props;
      const [v, setV] = useState(0);
      const [hover, setHover] = useState(-1);
      const [preview, setPreview] = useState(-1);
      const [thinking, setThinking] = useState(false);
      const [resignArm, setResignArm] = useState(false);
      const [showSettings, setShowSettings] = useState(false);
      const [showLog, setShowLog] = useState(false);
      const [, setViewTick] = useState(0);
      const [settings, setSettings] = useState({
        N: 9,
        mode: 'engine',
        strength: 'normal',
        color: BLACK,
      });
      const dev = useDeviceInfo();
      const stacked = dev.stacked;
      const gameRef = useRef(null);
      if (gameRef.current === null) gameRef.current = createGame(settings.N);
      const g = gameRef.current;
      const svgRef = useRef(null);
      const contentRef = useRef(null);
      const logRef = useRef(null);
      const resignTimer = useRef(0);
      // Live zoom/pan view. Mutated during gestures (with the SVG transform
      // applied directly to the DOM for 60fps smoothness); viewTick re-
      // renders at gesture end / on button zooms so React stays in sync.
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

      const bump = () => setV((x) => x + 1);
      const engineColor = settings.color === BLACK ? WHITE : BLACK;
      const humanTurn =
        g.phase === 'playing' &&
        (settings.mode === 'local' || g.toPlay === settings.color);

      const newGameWith = (N) => {
        gameRef.current = createGame(N);
        setHover(-1);
        setPreview(-1);
        setThinking(false);
        setResignArm(false);
        viewRef.current = { scale: 1, ox: 0, oy: 0 };
        bump();
      };
      const doNewGame = () => newGameWith(settings.N);

      const doUndo = () => {
        if (g.history.length === 0) return;
        undoGame(g, settings.color, settings.mode === 'engine');
        setHover(-1);
        setPreview(-1);
        setResignArm(false);
        bump();
      };

      const doPass = () => {
        if (g.phase !== 'playing') return;
        if (settings.mode === 'engine' && g.toPlay !== settings.color) return;
        passMove(g);
        bump();
      };

      const doResign = () => {
        if (g.phase !== 'playing') return;
        if (!resignArm) {
          setResignArm(true);
          clearTimeout(resignTimer.current);
          resignTimer.current = setTimeout(() => setResignArm(false), 2500);
          return;
        }
        clearTimeout(resignTimer.current);
        setResignArm(false);
        const color =
          settings.mode === 'engine' ? settings.color : g.toPlay;
        resignGame(g, color);
        bump();
      };

      const confirmScoring = () => {
        confirmScore(g);
        bump();
      };
      const resumeScoring = () => {
        resumePlay(g);
        bump();
      };

      // ----- board interaction: mouse, touch, and multi-touch gestures -----
      // One finger / mouse button: tap previews a move (touch) or plays it
      // (mouse); a second tap on the same intersection confirms. Drag pans
      // while zoomed. Two fingers: pinch to zoom, drag to pan; taps are
      // ignored briefly after a pinch so lifting fingers never plays a
      // stone. Mouse wheel over the board zooms around the cursor.
      const TAP_SLOP = 10; // client px of movement still counted as a tap
      const TAP_MS = 600; // max press duration still counted as a tap
      const PINCH_GRACE = 350; // ms after a pinch during which taps are ignored

      const applyView = () => {
        const el = contentRef.current;
        if (el) el.setAttribute('transform', viewTransform(viewRef.current));
      };

      const setView = (next) => {
        viewRef.current = clampView(next, geom(g.N).size);
        applyView();
        setViewTick((x) => x + 1);
      };

      // Zoom by `factor` around a point given in viewBox coordinates.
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
        applyView();
        setViewTick((x) => x + 1);
      };

      const eventToSvg = (e) => {
        const el = svgRef.current;
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        return clientToSvg(e.clientX, e.clientY, rect, geom(g.N).size);
      };

      const eventToIdx = (e) => {
        const p = eventToSvg(e);
        if (p === null) return -1;
        return svgToIdx(p.x, p.y, viewRef.current, g.N);
      };

      const handleTap = (e) => {
        const idx = eventToIdx(e);
        if (g.phase === 'scoring') {
          // Marking dead stones is reversible, so touch taps act at once.
          if (idx >= 0 && toggleDeadGroup(g, idx)) bump();
          return;
        }
        if (g.phase !== 'playing' || !humanTurn || idx < 0) return;
        if (e.pointerType === 'mouse') {
          if (play(g, idx)) {
            setHover(-1);
            setPreview(-1);
            bump();
          }
          return;
        }
        // Touch/pen: first tap previews, a second tap on the same point
        // plays — a mis-tap on a dense board stays recoverable.
        if (preview === idx) {
          if (play(g, idx)) {
            setPreview(-1);
            bump();
          }
        } else {
          setPreview(
            g.board[idx] === EMPTY && simulate(g, idx, g.toPlay) !== null
              ? idx
              : -1,
          );
        }
      };

      const onPointerDown = (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        const el = svgRef.current;
        if (el && el.setPointerCapture) {
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            /* capture is best-effort */
          }
        }
        const gest = gestRef.current;
        gest.pointers.set(e.pointerId, {
          x: e.clientX,
          y: e.clientY,
          t: nowMs(),
          type: e.pointerType,
          moved: false,
        });
        if (gest.pointers.size === 1) {
          gest.mode = 'idle';
          gest.down = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            t: nowMs(),
            type: e.pointerType,
          };
        } else if (gest.pointers.size === 2) {
          // Second finger down: start a pinch, cancel any pending tap.
          const pts = [...gest.pointers.values()];
          const rect = el ? el.getBoundingClientRect() : null;
          const mid =
            rect && rect.width > 0
              ? clientToSvg(
                  (pts[0].x + pts[1].x) / 2,
                  (pts[0].y + pts[1].y) / 2,
                  rect,
                  geom(g.N).size,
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
          setPreview(-1);
        }
      };

      const onPointerMove = (e) => {
        const gest = gestRef.current;
        const p = gest.pointers.get(e.pointerId);
        if (!p) {
          // Plain mouse hover (no button pressed).
          if (e.pointerType === 'mouse' && gest.mode === 'idle') {
            g.keyboard = false;
            const idx = eventToIdx(e);
            setHover((prev) => (prev === idx ? prev : idx));
          }
          return;
        }
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (gest.mode === 'pinch' && gest.pinch) {
          const pts = [...gest.pointers.values()].slice(0, 2);
          if (pts.length < 2) return;
          const dist = Math.max(
            1,
            Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
          );
          const el = svgRef.current;
          const rect = el ? el.getBoundingClientRect() : null;
          const mid =
            rect && rect.width > 0
              ? clientToSvg(
                  (pts[0].x + pts[1].x) / 2,
                  (pts[0].y + pts[1].y) / 2,
                  rect,
                  geom(g.N).size,
                )
              : null;
          if (mid !== null) {
            viewRef.current = pinchView(
              gest.pinch.scale0,
              gest.pinch.ox0,
              gest.pinch.oy0,
              gest.pinch.mid0x,
              gest.pinch.mid0y,
              gest.pinch.scale0 * (dist / gest.pinch.dist0),
              mid.x,
              mid.y,
              geom(g.N).size,
            );
            applyView();
          }
          return;
        }
        if (gest.down && e.pointerId === gest.down.id) {
          const total = Math.hypot(
            e.clientX - gest.down.x,
            e.clientY - gest.down.y,
          );
          if (total > TAP_SLOP) p.moved = true;
          if (p.moved) {
            if (gest.mode === 'idle') gest.mode = 'drag';
            if (gest.mode === 'drag' && viewRef.current.scale > 1) {
              // Pan: convert the client-px delta into viewBox units.
              const el = svgRef.current;
              const rect = el ? el.getBoundingClientRect() : null;
              const s = rect
                ? Math.min(rect.width, rect.height) / geom(g.N).size
                : 0;
              if (s > 0) {
                viewRef.current = clampView(
                  {
                    scale: viewRef.current.scale,
                    ox: viewRef.current.ox + dx / s,
                    oy: viewRef.current.oy + dy / s,
                  },
                  geom(g.N).size,
                );
                applyView();
              }
            }
            if (e.pointerType === 'mouse') setHover(-1);
          }
        }
      };

      const onPointerUp = (e) => {
        const gest = gestRef.current;
        const p = gest.pointers.get(e.pointerId);
        gest.pointers.delete(e.pointerId);
        const el = svgRef.current;
        if (el && el.releasePointerCapture) {
          try {
            el.releasePointerCapture(e.pointerId);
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
            viewRef.current = clampView(viewRef.current, geom(g.N).size);
            applyView();
            setViewTick((x) => x + 1);
          }
          return;
        }
        const wasDrag = gest.mode === 'drag' || p.moved;
        gest.mode = 'idle';
        gest.down = null;
        if (wasDrag) return;
        // A tap: short press, no slop — unless it lands right after a pinch.
        const now = nowMs();
        if (now - gest.pinchEndAt < PINCH_GRACE) return;
        // The press-duration limit guards against long touches on touch
        // screens; a slow deliberate mouse click still counts.
        if (e.pointerType !== 'mouse' && now - p.t > TAP_MS) return;
        handleTap(e);
      };

      const onPointerCancel = (e) => {
        const gest = gestRef.current;
        gest.pointers.delete(e.pointerId);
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
      const onPointerLeave = () => setHover(-1);

      const moveCursor = (dx, dy) => {
        g.keyboard = true;
        g.cursor.x = Math.min(g.N - 1, Math.max(0, g.cursor.x + dx));
        g.cursor.y = Math.min(g.N - 1, Math.max(0, g.cursor.y + dy));
        bump();
      };

      // Engine turn: time-sliced UCT search on the main thread.
      useEffect(() => {
        if (settings.mode !== 'engine') return undefined;
        if (g.phase !== 'playing' || g.toPlay !== engineColor) {
          return undefined;
        }
        let cancelled = false;
        let timer = 0;
        setThinking(true);
        const search = createSearch(
          g,
          settings.strength,
          nowMs() + (STRENGTHS[settings.strength] || STRENGTHS.normal).ms,
        );
        const slice = () => {
          if (cancelled) return;
          const done = search.step();
          if (!done) {
            timer = setTimeout(slice, 0);
            return;
          }
          setThinking(false);
          if (cancelled) return;
          const mv = search.result();
          if (mv === PASS) passMove(g);
          else if (!play(g, mv)) {
            const fb = firstLegal(g, g.toPlay);
            if (fb === PASS) passMove(g);
            else play(g, fb);
          }
          bump();
        };
        timer = setTimeout(slice, 40);
        return () => {
          cancelled = true;
          clearTimeout(timer);
          setThinking(false);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [v, settings.mode, settings.strength, settings.color, g.phase, g.toPlay]);

      // Keyboard: arrows move a cursor, Space/Enter plays (or confirms the
      // score / starts a new game), P passes, U undoes, N starts a new game.
      useEffect(() => {
        const onKey = (e) => {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          const k = e.key;
          let handled = true;
          if (k === 'ArrowUp') moveCursor(0, -1);
          else if (k === 'ArrowDown') moveCursor(0, 1);
          else if (k === 'ArrowLeft') moveCursor(-1, 0);
          else if (k === 'ArrowRight') moveCursor(1, 0);
          else if (k === ' ' || k === 'Enter') {
            if (g.phase === 'playing') {
              if (humanTurn) {
                const idx = g.cursor.y * g.N + g.cursor.x;
                if (play(g, idx)) {
                  setPreview(-1);
                  bump();
                }
              }
            } else if (g.phase === 'scoring') confirmScoring();
            else doNewGame();
          } else if (k === 'p' || k === 'P') doPass();
          else if (k === 'u' || k === 'U') doUndo();
          else if (k === 'n' || k === 'N') doNewGame();
          else handled = false;
          if (handled) e.preventDefault();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [v, settings.mode, settings.color, g.phase, humanTurn]);

      // Keep the move log pinned to the latest entry.
      useEffect(() => {
        const el = logRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      }, [v]);

      useEffect(() => () => clearTimeout(resignTimer.current), []);

      // A pending tap-preview never survives a turn or phase change.
      useEffect(() => {
        if (g.phase !== 'playing' || !humanTurn) setPreview(-1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [v, g.phase, humanTurn]);

      // Mouse wheel over the board zooms around the cursor (desktop).
      // Native listener so preventDefault works (React wheel is passive).
      useEffect(() => {
        const el = svgRef.current;
        if (!el) return undefined;
        const onWheel = (e) => {
          e.preventDefault();
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const p = clientToSvg(e.clientX, e.clientY, rect, geom(g.N).size);
          if (p === null) return;
          zoomAt(p.x, p.y, e.deltaY < 0 ? 1.18 : 1 / 1.18);
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [v]);

      // ----- derived render data -----
      const N = g.N;
      const { size } = geom(N);
      const scoreInfo =
        g.phase === 'scoring' ||
        (g.phase === 'over' && g.result !== null && !g.result.resign)
          ? scoreArea(g)
          : null;

      const statusText = () => {
        if (g.phase === 'over') {
          if (g.result === null) return tk('gameOver');
          if (g.result.resign) {
            return g.result.winner === BLACK
              ? tk('resultResignB')
              : tk('resultResignW');
          }
          const key = g.result.winner === BLACK ? 'resultB' : 'resultW';
          return tk(key).replace('{n}', fmt(g.result.margin));
        }
        if (g.phase === 'scoring') {
          return `${tk('scoring')} — ${tk('scoringHint')}`;
        }
        if (thinking) return tk('thinking');
        if (settings.mode === 'engine') {
          return g.toPlay === settings.color ? tk('yourTurn') : tk('engineTurn');
        }
        return g.toPlay === BLACK ? tk('blackToMove') : tk('whiteToMove');
      };

      const rightInfo = () => {
        if (scoreInfo !== null) {
          return tk('scoreLine')
            .replace('{b}', fmt(scoreInfo.black))
            .replace('{w}', fmt(scoreInfo.white));
        }
        return `${tk('black')} \u25CF ${g.captures[0]} \u00B7 ${tk('white')} \u25CB ${g.captures[1]} \u00B7 ${tk('komi')}`;
      };

      // While a touch preview is pending, the status bar turns into the
      // confirm prompt ("Tap D4 again to play").
      const previewHint =
        preview >= 0 && g.phase === 'playing' && humanTurn
          ? tk('tapAgain').replace('{c}', coordOf(N, preview))
          : null;

      // ----- SVG board -----
      const gridEls = [];
      for (let i = 0; i < N; i++) {
        gridEls.push(
          h('line', {
            key: `v${i}`,
            x1: px(i),
            y1: px(0),
            x2: px(i),
            y2: px(N - 1),
            stroke: '#5a4326',
            strokeWidth: i === 0 || i === N - 1 ? 1.6 : 1,
          }),
        );
        gridEls.push(
          h('line', {
            key: `h${i}`,
            x1: px(0),
            y1: px(i),
            x2: px(N - 1),
            y2: px(i),
            stroke: '#5a4326',
            strokeWidth: i === 0 || i === N - 1 ? 1.6 : 1,
          }),
        );
      }

      const starEls = starPoints(N).map(([sx, sy]) =>
        h('circle', {
          key: `star${sx}-${sy}`,
          cx: px(sx),
          cy: px(sy),
          r: 3.2,
          fill: '#5a4326',
        }),
      );

      const labelEls = [];
      for (let i = 0; i < N; i++) {
        const letter = COLS[i];
        const num = String(N - i);
        labelEls.push(
          h('text', {
            key: `lt${i}`,
            x: px(i),
            y: MARGIN - 12,
            textAnchor: 'middle',
            fontSize: 11,
            fontWeight: 600,
            fill: 'rgba(74, 52, 28, 0.75)',
          }, letter),
          h('text', {
            key: `lb${i}`,
            x: px(i),
            y: size - MARGIN + 20,
            textAnchor: 'middle',
            fontSize: 11,
            fontWeight: 600,
            fill: 'rgba(74, 52, 28, 0.75)',
          }, letter),
          h('text', {
            key: `ln${i}`,
            x: MARGIN - 14,
            y: px(i) + 4,
            textAnchor: 'middle',
            fontSize: 11,
            fontWeight: 600,
            fill: 'rgba(74, 52, 28, 0.75)',
          }, num),
          h('text', {
            key: `lr${i}`,
            x: size - MARGIN + 14,
            y: px(i) + 4,
            textAnchor: 'middle',
            fontSize: 11,
            fontWeight: 600,
            fill: 'rgba(74, 52, 28, 0.75)',
          }, num),
        );
      }

      const territoryEls = [];
      if (scoreInfo !== null) {
        for (const region of scoreInfo.regions) {
          if (region.owner === 0) continue;
          for (const p of region.points) {
            territoryEls.push(
              h('rect', {
                key: `terr${p}`,
                x: px(p % N) - CELL * 0.15,
                y: px((p / N) | 0) - CELL * 0.15,
                width: CELL * 0.3,
                height: CELL * 0.3,
                fill:
                  region.owner === BLACK
                    ? 'rgba(18, 18, 24, 0.55)'
                    : 'rgba(250, 248, 240, 0.8)',
              }),
            );
          }
        }
      }

      const stoneEls = [];
      for (let i = 0; i < N * N; i++) {
        const c = g.board[i];
        if (c === EMPTY) continue;
        const cx = px(i % N);
        const cy = px((i / N) | 0);
        const dead = g.phase === 'scoring' && g.dead.has(i);
        stoneEls.push(
          h('circle', {
            key: `s${i}`,
            cx,
            cy,
            r: CELL * 0.46,
            fill: c === BLACK ? 'url(#goGradB)' : 'url(#goGradW)',
            stroke:
              c === BLACK ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.22)',
            strokeWidth: 1,
            opacity: dead ? 0.38 : 1,
          }),
        );
        if (dead) {
          const d = CELL * 0.28;
          stoneEls.push(
            h('g', {
              key: `x${i}`,
              stroke: '#d64545',
              strokeWidth: 2.4,
              opacity: 0.9,
            }, [
              h('line', { key: 'a', x1: cx - d, y1: cy - d, x2: cx + d, y2: cy + d }),
              h('line', { key: 'b', x1: cx - d, y1: cy + d, x2: cx + d, y2: cy - d }),
            ]),
          );
        }
      }

      let markerEl = null;
      if (g.lastMove >= 0 && g.board[g.lastMove] !== EMPTY) {
        const c = g.board[g.lastMove];
        markerEl = h('circle', {
          key: 'last',
          cx: px(g.lastMove % N),
          cy: px((g.lastMove / N) | 0),
          r: CELL * 0.15,
          fill: c === BLACK ? 'rgba(255, 255, 255, 0.85)' : 'rgba(18, 18, 24, 0.8)',
          pointerEvents: 'none',
        });
      }

      let ghostEl = null;
      if (
        hover >= 0 &&
        humanTurn &&
        g.board[hover] === EMPTY &&
        simulate(g, hover, g.toPlay) !== null
      ) {
        ghostEl = h('circle', {
          key: 'ghost',
          cx: px(hover % N),
          cy: px((hover / N) | 0),
          r: CELL * 0.46,
          fill: g.toPlay === BLACK ? 'rgba(13, 13, 18, 0.45)' : 'rgba(250, 248, 240, 0.55)',
          pointerEvents: 'none',
        });
      }

      // Touch preview: a translucent stone plus a dashed confirm ring.
      let previewEl = null;
      if (
        preview >= 0 &&
        g.phase === 'playing' &&
        humanTurn &&
        g.board[preview] === EMPTY
      ) {
        const pcx = px(preview % N);
        const pcy = px((preview / N) | 0);
        previewEl = h('g', { key: 'preview', pointerEvents: 'none' }, [
          h('circle', {
            key: 'st',
            cx: pcx,
            cy: pcy,
            r: CELL * 0.46,
            fill: g.toPlay === BLACK ? 'rgba(13, 13, 18, 0.45)' : 'rgba(250, 248, 240, 0.55)',
          }),
          h('circle', {
            key: 'ring',
            cx: pcx,
            cy: pcy,
            r: CELL * 0.62,
            fill: 'none',
            stroke: 'rgba(90, 150, 235, 0.95)',
            strokeWidth: 2,
            strokeDasharray: '4 3',
          }),
        ]);
      }

      let cursorEl = null;
      if (g.keyboard && g.phase === 'playing') {
        cursorEl = h('circle', {
          key: 'cursor',
          cx: px(g.cursor.x),
          cy: px(g.cursor.y),
          r: CELL * 0.5,
          fill: 'none',
          stroke: 'rgba(90, 150, 235, 0.9)',
          strokeWidth: 2,
          pointerEvents: 'none',
        });
      }

      const boardSvg = h(
        'svg',
        {
          key: 'board',
          ref: svgRef,
          viewBox: `0 0 ${size} ${size}`,
          preserveAspectRatio: 'xMidYMid meet',
          role: 'img',
          'aria-label': tk('title'),
          onPointerDown,
          onPointerMove,
          onPointerUp,
          onPointerCancel,
          onPointerLeave,
          style: {
            display: 'block',
            width: '100%',
            height: '100%',
            touchAction: 'none',
            userSelect: 'none',
            cursor:
              humanTurn || g.phase === 'scoring' ? 'pointer' : 'default',
          },
        },
        [
          h('defs', { key: 'defs' }, [
            h('linearGradient', {
              key: 'wood',
              id: 'goWood',
              x1: 0,
              y1: 0,
              x2: 1,
              y2: 1,
            }, [
              h('stop', { key: 'a', offset: '0%', stopColor: '#e2ba7c' }),
              h('stop', { key: 'b', offset: '100%', stopColor: '#cd9a4e' }),
            ]),
            h('radialGradient', {
              key: 'gb',
              id: 'goGradB',
              cx: '35%',
              cy: '32%',
              r: '80%',
            }, [
              h('stop', { key: 'a', offset: '0%', stopColor: '#494954' }),
              h('stop', { key: 'b', offset: '100%', stopColor: '#0c0c11' }),
            ]),
            h('radialGradient', {
              key: 'gw',
              id: 'goGradW',
              cx: '35%',
              cy: '32%',
              r: '80%',
            }, [
              h('stop', { key: 'a', offset: '0%', stopColor: '#ffffff' }),
              h('stop', { key: 'b', offset: '100%', stopColor: '#d6d2c6' }),
            ]),
          ]),
          h('g', {
            key: 'content',
            ref: contentRef,
            transform: viewTransform(viewRef.current),
          }, [
            h('rect', {
              key: 'woodBg',
              x: 1,
              y: 1,
              width: size - 2,
              height: size - 2,
              rx: 8,
              fill: 'url(#goWood)',
              stroke: 'rgba(90, 60, 25, 0.55)',
              strokeWidth: 2,
            }),
            ...gridEls,
            ...starEls,
            ...labelEls,
            ...territoryEls,
            ...stoneEls,
            markerEl,
            ghostEl,
            previewEl,
            cursorEl,
          ]),
        ],
      );

      // ----- side panel -----
      const segRow = (labelText, options, value, onPick, optLabel, big) =>
        h('div', {
          key: labelText,
          style: { display: 'flex', flexDirection: 'column', gap: big ? 6 : 4 },
        }, [
          h('span', {
            key: 'l',
            style: {
              fontSize: big ? 12 : 11,
              color: 'var(--dsw-alias-label-secondary)',
            },
          }, labelText),
          h('div', { key: 'r', style: { display: 'flex', gap: 4 } },
            options.map((opt) =>
              h('button', {
                key: opt,
                type: 'button',
                onClick: () => onPick(opt),
                style: {
                  flex: 1,
                  padding: big ? '9px 0' : '5px 0',
                  fontSize: big ? 13 : 12,
                  borderRadius: 6,
                  cursor: 'pointer',
                  font: 'inherit',
                  touchAction: 'manipulation',
                  border: `1px solid ${value === opt ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l1)'}`,
                  background:
                    value === opt
                      ? 'var(--dsw-alias-bg-layer-3)'
                      : 'transparent',
                  color:
                    value === opt
                      ? 'var(--dsw-alias-fg-primary)'
                      : 'var(--dsw-alias-label-secondary)',
                  fontWeight: value === opt ? 600 : 400,
                },
              }, optLabel(opt)),
            ),
          ),
        ]);

      const changeSize = (n) => {
        if (n === settings.N) return;
        setSettings((s) => ({ ...s, N: n }));
        newGameWith(n);
      };
      const changeMode = (m) => {
        if (m === settings.mode) return;
        setSettings((s) => ({ ...s, mode: m }));
      };
      const changeStrength = (st) => {
        if (st === settings.strength) return;
        setSettings((s) => ({ ...s, strength: st }));
      };
      const changeColor = (cStr) => {
        const c = cStr === 'black' ? BLACK : WHITE;
        if (c === settings.color) return;
        setSettings((s) => ({ ...s, color: c }));
        newGameWith(settings.N);
      };

      // ----- controls shared between the desktop and stacked layouts -----
      const settingsRows = [
        segRow(
          tk('board'),
          SIZES.map(String),
          String(settings.N),
          (val) => changeSize(Number(val)),
          (val) => `${val}\u00D7${val}`,
          dev.touchUI,
        ),
        segRow(
          tk('opponent'),
          ['local', 'engine'],
          settings.mode,
          changeMode,
          (val) => (val === 'local' ? tk('local') : tk('engine')),
          dev.touchUI,
        ),
        settings.mode === 'engine'
          ? segRow(
              tk('strength'),
              ['easy', 'normal', 'hard'],
              settings.strength,
              changeStrength,
              (val) => tk(val),
              dev.touchUI,
            )
          : null,
        segRow(
          tk('playAs'),
          ['black', 'white'],
          settings.color === BLACK ? 'black' : 'white',
          changeColor,
          (val) => tk(val),
          dev.touchUI,
        ),
      ].filter(Boolean);

      const actionBtn = (key, label, onClick, disabled) =>
        h('button', {
          key,
          type: 'button',
          onClick,
          disabled,
          style: disabled
            ? btnOff
            : { ...btnBase, padding: dev.touchUI ? '10px 0' : btnBase.padding },
        }, label);

      const actionBtns = [
        actionBtn('undo', tk('undo'), doUndo, g.history.length === 0),
        actionBtn('pass', tk('pass'), doPass, !humanTurn || thinking),
        actionBtn(
          'resign',
          resignArm ? tk('resignQ') : tk('resign'),
          doResign,
          g.phase !== 'playing',
        ),
        actionBtn('new', tk('newGame'), doNewGame, false),
      ];

      const toggleRow = (key, label, open, onToggle) =>
        h('button', {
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
        }, [
          h('span', { key: 'l' }, label),
          h('span', { key: 'c' }, open ? '\u25BE' : '\u25B8'),
        ]);

      const zoomBtn = (glyph, label, onClick) =>
        h('button', {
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
            color: 'var(--dsw-alias-fg-primary)',
            fontSize: 16,
            lineHeight: '32px',
            padding: 0,
            cursor: 'pointer',
            font: 'inherit',
            touchAction: 'manipulation',
          },
        }, glyph);

      // Zoom controls overlay the board on touch devices, or whenever the
      // view is zoomed/panned (desktop wheel zoom gets a reset button).
      const zoomCtrls =
        dev.touchUI ||
        viewRef.current.scale !== 1 ||
        viewRef.current.ox !== 0 ||
        viewRef.current.oy !== 0
          ? h('div', {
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
            }, [
              zoomBtn('+', tk('zoomIn'), () => zoomAt(size / 2, size / 2, 1.4)),
              zoomBtn(
                '\u2212',
                tk('zoomOut'),
                () => zoomAt(size / 2, size / 2, 1 / 1.4),
              ),
              viewRef.current.scale !== 1 ||
              viewRef.current.ox !== 0 ||
              viewRef.current.oy !== 0
                ? zoomBtn('\u2316', tk('zoomReset'), resetView)
                : null,
            ].filter(Boolean))
          : null;

      const logRows = g.log.map((entry, i) => {
        const num = ((i / 2) | 0) + 1;
        let text;
        if (entry.idx === PASS) text = tk('passMove');
        else if (entry.idx === RESIGN) text = tk('resignMove');
        else text = coordOf(N, entry.idx);
        return h('div', {
          key: i,
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '2px 0',
            color: 'var(--dsw-alias-fg-primary)',
          },
        }, [
          h('span', {
            key: 'n',
            style: {
              width: 24,
              color: 'var(--dsw-alias-label-secondary)',
              fontSize: 11,
            },
          }, `${num}.`),
          h('span', {
            key: 'd',
            style: {
              width: 10,
              height: 10,
              borderRadius: '50%',
              flexShrink: 0,
              background: entry.color === BLACK ? '#15151c' : '#f4f1e8',
              border:
                entry.color === BLACK
                  ? '1px solid rgba(255, 255, 255, 0.25)'
                  : '1px solid rgba(0, 0, 0, 0.3)',
            },
          }),
          h('span', { key: 'c' }, text),
        ]);
      });

      const logEl = h(
        'div',
        {
          key: 'log',
          ref: logRef,
          style: {
            flex: 1,
            overflowY: 'auto',
            padding: '0 12px 12px',
            fontSize: 12.5,
          },
        },
        logRows,
      );

      return h('div', {
        ref: dev.rootRef,
        style: {
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          background: 'var(--dsw-alias-bg-layer-1)',
          borderRadius: 8,
          overflow: 'hidden',
        },
      }, [
        h('div', {
          key: 'header',
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: stacked ? '8px 12px' : '10px 14px',
            borderBottom: '1px solid var(--dsw-alias-border-l1)',
          },
        }, [
          h('span', {
            key: 'label',
            style: {
              fontSize: stacked ? 14 : 15,
              fontWeight: 700,
              color: 'var(--dsw-alias-fg-primary)',
            },
          }, tk('panel.label')),
          stacked
            ? null
            : h('span', {
                key: 'controls',
                style: {
                  fontSize: 12,
                  color: 'var(--dsw-alias-label-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                },
              }, tk(dev.touchUI ? 'controlsTouch' : 'controls')),
        ]),
        h('div', {
          key: 'body',
          style: {
            flex: 1,
            display: 'flex',
            flexDirection: stacked ? 'column' : 'row',
            minHeight: 0,
            overflowY: stacked ? 'auto' : 'hidden',
          },
        }, [
          h('div', {
            key: 'boardCol',
            style: stacked
              ? {
                  flex: '1 1 auto',
                  minWidth: 0,
                  minHeight: 280,
                  display: 'flex',
                  flexDirection: 'column',
                }
              : {
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                },
          }, [
            h('div', {
              key: 'status',
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '7px 12px',
                borderBottom: '1px solid var(--dsw-alias-border-l1)',
                fontSize: 12.5,
                color: 'var(--dsw-alias-fg-primary)',
              },
            }, [
              h('span', {
                key: 'l',
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  minWidth: 0,
                },
              }, [
                g.phase === 'playing'
                  ? h('span', {
                      key: 'dot',
                      style: {
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        flexShrink: 0,
                        background: g.toPlay === BLACK ? '#15151c' : '#f4f1e8',
                        border:
                          g.toPlay === BLACK
                            ? '1px solid rgba(255, 255, 255, 0.25)'
                            : '1px solid rgba(0, 0, 0, 0.3)',
                      },
                    })
                  : null,
                h('span', {
                  key: 'txt',
                  style: {
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  },
                }, previewHint || statusText()),
              ]),
              h('span', {
                key: 'r',
                style: {
                  color: 'var(--dsw-alias-label-secondary)',
                  whiteSpace: 'nowrap',
                },
              }, rightInfo()),
            ]),
            h('div', {
              key: 'boardWrap',
              style: {
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 0,
                minWidth: 0,
                padding: stacked ? 6 : 10,
                position: 'relative',
              },
            }, [
              h('div', {
                key: 'boardBox',
                style: {
                  aspectRatio: '1 / 1',
                  height: '100%',
                  maxWidth: '100%',
                  position: 'relative',
                },
              }, [
                boardSvg,
                zoomCtrls,
                g.phase === 'over'
                  ? h('div', {
                      key: 'overlay',
                      style: {
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                      },
                    },
                    h('div', {
                      style: {
                        pointerEvents: 'auto',
                        background: 'var(--dsw-alias-bg-layer-2)',
                        border: '1px solid var(--dsw-alias-border-l1)',
                        borderRadius: 10,
                        padding: '18px 26px',
                        textAlign: 'center',
                        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.35)',
                      },
                    }, [
                      h('div', {
                        key: 'txt',
                        style: {
                          fontSize: 17,
                          fontWeight: 700,
                          color: 'var(--dsw-alias-fg-primary)',
                          marginBottom: 12,
                        },
                      }, statusText()),
                      h('button', {
                        key: 'btn',
                        type: 'button',
                        onClick: doNewGame,
                        style: { ...btnBase, padding: '7px 18px' },
                      }, tk('newGame')),
                    ]))
                  : null,
                g.phase === 'scoring'
                  ? h('div', {
                      key: 'scoreActions',
                      style: {
                        position: 'absolute',
                        left: '50%',
                        bottom: 6,
                        transform: 'translateX(-50%)',
                        display: 'flex',
                        gap: 8,
                      },
                    }, [
                      h('button', {
                        key: 'confirm',
                        type: 'button',
                        onClick: confirmScoring,
                        style: { ...btnBase, padding: '6px 14px' },
                      }, tk('confirm')),
                      h('button', {
                        key: 'resume',
                        type: 'button',
                        onClick: resumeScoring,
                        style: { ...btnBase, padding: '6px 14px' },
                      }, tk('resume')),
                    ])
                  : null,
              ]),
            ]),
            stacked && dev.touchUI
              ? h('div', {
                  key: 'hint',
                  style: {
                    padding: '0 10px 6px',
                    fontSize: 10.5,
                    color: 'var(--dsw-alias-label-secondary)',
                    textAlign: 'center',
                  },
                }, tk('controlsTouch'))
              : null,
          ]),
          stacked
            ? h('div', {
                key: 'controls',
                style: {
                  flexShrink: 0,
                  borderTop: '1px solid var(--dsw-alias-border-l1)',
                },
              }, [
                h('div', {
                  key: 'actions',
                  style: {
                    display: 'grid',
                    gridTemplateColumns:
                      dev.panelW < 380
                        ? '1fr 1fr'
                        : 'repeat(4, minmax(0, 1fr))',
                    gap: 6,
                    padding: 8,
                  },
                }, actionBtns),
                toggleRow(
                  'settingsToggle',
                  tk('settings'),
                  showSettings,
                  () => setShowSettings((s) => !s),
                ),
                showSettings
                  ? h('div', {
                      key: 'settingsBody',
                      style: {
                        padding: '10px 12px 14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                      },
                    }, settingsRows)
                  : null,
                toggleRow(
                  'logToggle',
                  tk('moves'),
                  showLog,
                  () => setShowLog((s) => !s),
                ),
                showLog
                  ? h('div', {
                      key: 'logBody',
                      ref: logRef,
                      style: {
                        maxHeight: 180,
                        overflowY: 'auto',
                        padding: '4px 12px 10px',
                        fontSize: 12.5,
                      },
                    }, logRows)
                  : null,
              ].filter(Boolean))
            : h('div', {
                key: 'side',
                style: {
                  width: 236,
                  flexShrink: 0,
                  borderLeft: '1px solid var(--dsw-alias-border-l1)',
                  display: 'flex',
                  flexDirection: 'column',
                  minHeight: 0,
                },
              }, [
                h('div', {
                  key: 'settings',
                  style: {
                    padding: 12,
                    borderBottom: '1px solid var(--dsw-alias-border-l1)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  },
                }, settingsRows),
                h('div', {
                  key: 'actions',
                  style: {
                    padding: 12,
                    borderBottom: '1px solid var(--dsw-alias-border-l1)',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                  },
                }, actionBtns),
                h('div', {
                  key: 'logHead',
                  style: {
                    padding: '8px 12px 4px',
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: 'var(--dsw-alias-label-secondary)',
                    textTransform: 'uppercase',
                    letterSpacing: 0.4,
                  },
                }, tk('moves')),
                logEl,
              ]),
        ]),
      ]);
    }

    // ------------------------------------------------------------------
    // Plugin entry: locale dictionaries, sidebar entry, main panel.
    // ------------------------------------------------------------------
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'go: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 113,
              locale: NS,
              label: () => t('panel.label'),
            },
            GoIcon,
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
            GoGame,
          ),
        );
      },
      // Headless test seam: pure engine internals for node-based checks.
      // Ignored by the loader at runtime.
      _engine: {
        EMPTY,
        BLACK,
        WHITE,
        PASS,
        RESIGN,
        KOMI,
        STRENGTHS,
        createGame,
        simulate,
        play,
        passMove,
        undoGame,
        resignGame,
        toggleDeadGroup,
        scoreArea,
        confirmScore,
        resumePlay,
        firstLegal,
        createSearch,
        coordOf,
        starPoints,
        // Geometry / view-transform helpers (mobile layout + gestures).
        MARGIN,
        CELL,
        geom,
        MAX_SCALE,
        clampScale,
        clampView,
        viewTransform,
        clientToSvg,
        svgToIdx,
        pinchView,
      },
    };
  },
});