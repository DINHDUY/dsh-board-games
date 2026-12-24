// Go (baduk) — a client panel plugin: a complete Go game as a native Harness
// Web UI panel. Board sizes 9×9 / 13×13 / 19×19; full rules — captures,
// suicide ban, positional superko, pass, and a scoring phase where dead
// groups are marked by tapping before Chinese area scoring with komi 7.5 is
// confirmed. Three opponent modes: local pass-and-play, a built-in UCT/MCTS
// engine (Easy/Normal/Hard) that time-slices its search on the main thread so
// the panel stays responsive, or remote play against a second human through
// the dsh-plugin-p2p-relay WebRTC bridge (same room id + password on both
// sides). Everything else (rules, engine, scoring, SVG board rendering,
// input) runs in the browser; the game itself has no host side.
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
        online: 'Online',
        onlineRoom: 'Room',
        onlinePassword: 'Password',
        onlineConnect: 'Connect',
        onlineDisconnect: 'Disconnect',
        onlineConnecting: 'Connecting…',
        onlineWaiting: 'Waiting for opponent…',
        onlinePlayAsBlack: 'You play Black',
        onlinePlayAsWhite: 'You play White',
        onlinePeerLeft: 'Opponent left the room',
        onlineError: 'Connection failed',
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
        online: '联机',
        onlineRoom: '房间',
        onlinePassword: '密码',
        onlineConnect: '连接',
        onlineDisconnect: '断开',
        onlineConnecting: '连接中…',
        onlineWaiting: '等待对手…',
        onlinePlayAsBlack: '你执黑',
        onlinePlayAsWhite: '你执白',
        onlinePeerLeft: '对手已离开房间',
        onlineError: '连接失败',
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
        // Online (remote) play over the P2P Relay bridge: the seated color
        // (BLACK/WHITE, null until the seat lottery assigns one) and the
        // live session object (see connectOnline). `mode` mirrors the UI's
        // opponent mode so the factory-level guards can read it.
        mode: 'local',
        onlineColor: null,
        net: null,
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

    function play(g, idx, broadcast = true) {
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
      if (broadcast) sendOnlineMsg(g, { t: 'move', idx });
      return true;
    }

    function passMove(g, broadcast = true) {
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
      if (broadcast) sendOnlineMsg(g, { t: 'move', pass: true });
      return true;
    }

    function resignGame(g, color, broadcast = true) {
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
      if (broadcast) sendOnlineMsg(g, { t: 'resign' });
      return true;
    }

    // Pops history until it is `humanColor`'s turn again (engine mode pops
    // the engine's reply as well). Works from playing/scoring/over states.
    function undoGame(g, humanColor, engineMode) {
      if (g.history.length === 0) return false;
      popHistoryEntry(g);
      if (engineMode && g.history.length > 0 && g.toPlay !== humanColor) {
        popHistoryEntry(g);
      }
      g.phase = 'playing';
      g.result = null;
      g.dead = new Set();
      return true;
    }

    // Restores the game to the state before the newest history entry.
    function popHistoryEntry(g) {
      if (g.history.length === 0) return false;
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
      return true;
    }

    // ------------------------------------------------------------------
    // Online (remote) play over the P2P Relay bridge.
    // ------------------------------------------------------------------
    // Go can hand the board to a second human through the
    // dsh-plugin-p2p-relay bridge (the `window.dshP2P` global, or its ES
    // module when the global has not loaded yet). Both peers join the same
    // room id + password; seats are decided by a random lottery exchanged
    // in `hello` messages (lower seat plays Black and therefore moves
    // first), then every stone, pass, resignation and scoring decision is
    // replayed verbatim on the far side. The rules engine is deterministic
    // and identical on both peers, so replaying a legal move keeps the two
    // boards in lockstep; an illegal or out-of-order message triggers a
    // bounded full-state resync instead.

    const ONLINE_APP_ID = 'dsh-go';
    const ONLINE_NAMESPACE = 'go'; // <= 12 bytes per the bridge contract
    // Resolved relative to the document so the bridge is found both at the
    // domain root (Harness web UI) and on subpath hosts (GitHub Pages sites
    // like https://user.github.io/<repo>/), where a leading-slash absolute
    // path would escape the site and 404.
    const BRIDGE_URL = new URL(
      'plugins/@local/dsh-plugin-p2p-relay/public/p2p-bridge.js',
      document.baseURI,
    ).href;
    const IDLE_NET_VIEW = { status: 'idle', peerLeft: false, error: null };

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

    // Send one protocol message to the peer. A no-op (false) unless an
    // online session is actually connected.
    function sendOnlineMsg(g, msg) {
      if (!onlineReady(g)) return false;
      const net = g.net;
      if (!net || !net.connected || !net.channel) return false;
      try {
        net.channel.send(msg);
        return true;
      } catch {
        // A dead data channel surfaces through onPeerLeave.
        return false;
      }
    }

    // The seat handshake runs before `connected` is set, so hello/reroll/
    // sync messages go through the raw channel rather than sendOnlineMsg.
    function sendHello(g) {
      const net = g.net;
      if (!net || !net.channel) return;
      try {
        net.channel.send({ t: 'hello', seat: net.mySeat });
      } catch {
        // A dead data channel surfaces through onPeerLeave; nothing else to do.
      }
    }

    // Reset the board in place (same size, same room session): used for
    // online restarts and for dealing the first game once seats are decided.
    function resetGame(g) {
      const board = new Uint8Array(g.N * g.N);
      g.board = board;
      g.toPlay = BLACK;
      g.captures = [0, 0];
      g.lastMove = -1;
      g.passCount = 0;
      g.positions = new Set([posKey(board)]);
      g.history = [];
      g.log = [];
      g.phase = 'playing';
      g.dead = new Set();
      g.result = null;
    }

    // Undo in online mode: always rewind to the requester's turn — two
    // plies when the opponent just moved (taking back the last exchange),
    // one ply right after the requester's own move — and ask the peer to
    // rewind the same amount so both sides stay in lockstep.
    function undoOnline(g) {
      const net = g.net;
      if (g.history.length === 0) return;
      if (!net || !net.connected) {
        undoGame(g, g.toPlay, false);
        return;
      }
      const wanted = g.toPlay === g.onlineColor ? 2 : 1;
      const n = Math.min(wanted, g.history.length);
      let popped = 0;
      for (let i = 0; i < n; i++) {
        if (popHistoryEntry(g)) popped++;
      }
      if (popped > 0) {
        g.phase = 'playing';
        g.result = null;
        g.dead = new Set();
      }
      sendOnlineMsg(g, { t: 'undo', plies: n });
    }

    // Restart in online mode: reset the board locally and ask the peer to
    // do the same. Seats (colors) and the room session persist.
    function newGameOnline(g) {
      resetGame(g);
      sendOnlineMsg(g, { t: 'newGame' });
    }

    // Full-state snapshot for resync (board, captures, log, scoring state).
    // Undo history cannot be reconstructed from a snapshot, so it is dropped.
    function serializeState(g) {
      return {
        N: g.N,
        board: Array.from(g.board),
        toPlay: g.toPlay,
        captures: [g.captures[0], g.captures[1]],
        lastMove: g.lastMove,
        passCount: g.passCount,
        phase: g.phase,
        result: g.result ? { ...g.result } : null,
        log: g.log.map((e) => ({ ...e })),
        dead: Array.from(g.dead),
        positions: Array.from(g.positions),
      };
    }

    function applyState(g, s) {
      if (
        !s ||
        s.N !== g.N ||
        !Array.isArray(s.board) ||
        s.board.length !== g.N * g.N
      ) {
        return;
      }
      g.board = Uint8Array.from(s.board);
      g.toPlay = s.toPlay === WHITE ? WHITE : BLACK;
      g.captures = Array.isArray(s.captures)
        ? [s.captures[0] | 0, s.captures[1] | 0]
        : [0, 0];
      g.lastMove = Number.isInteger(s.lastMove) ? s.lastMove : -1;
      g.passCount = Number.isInteger(s.passCount) ? s.passCount : 0;
      g.phase =
        s.phase === 'scoring' ? 'scoring' : s.phase === 'over' ? 'over' : 'playing';
      g.result =
        s.result && typeof s.result === 'object' ? { ...s.result } : null;
      g.log = Array.isArray(s.log) ? s.log.map((e) => ({ ...e })) : [];
      g.dead = new Set(Array.isArray(s.dead) ? s.dead : []);
      g.positions = new Set(
        Array.isArray(s.positions) ? s.positions : [posKey(g.board)],
      );
      g.history = []; // not reconstructible from a snapshot; undo until a new game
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

    // Handle one decoded bridge message. Game mutations validate against
    // the local (identical) rules engine; anything that does not fit means
    // the boards diverged and a resync is requested. `notify` re-syncs the
    // React view.
    function applyRemoteMessage(g, msg, notify) {
      const net = g.net;
      if (!net || !msg || typeof msg !== 'object') return;
      const peerColor = g.onlineColor === null ? null : 3 - g.onlineColor;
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
              // Lower seat plays Black, and Black moves first.
              net.myColor = net.mySeat < net.peerSeat ? BLACK : WHITE;
              g.onlineColor = net.myColor;
              net.connected = true;
              net.status = 'connected';
              resetGame(g); // seats decided: deal the first game
            }
          }
          // Answer a hello we may have missed (simultaneous joins). Only
          // the first hello per peer triggers an answer, so the exchange
          // always terminates.
          if (!net.helloExchanged) {
            net.helloExchanged = true;
            sendHello(g);
          }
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
          if (
            g.phase !== 'playing' ||
            peerColor === null ||
            g.toPlay !== peerColor
          ) {
            requestSync(g);
            break;
          }
          let ok = false;
          if (msg.pass === true) {
            ok = passMove(g, false);
          } else {
            const idx = msg.idx;
            if (
              Number.isInteger(idx) &&
              idx >= 0 &&
              idx < g.N * g.N &&
              simulate(g, idx, peerColor) !== null
            ) {
              ok = play(g, idx, false);
            }
          }
          if (!ok) requestSync(g);
          break;
        }
        case 'resign': {
          // The peer resigned: the loser is the sender, so the local board
          // records a resignation by the peer's color.
          if (
            peerColor !== null &&
            (g.phase === 'playing' || g.phase === 'scoring')
          ) {
            resignGame(g, peerColor, false);
          }
          break;
        }
        case 'score': {
          // The confirming peer's dead-stone marks decide the result for
          // both boards, keeping the two scores identical.
          if (!Array.isArray(msg.dead)) break;
          const marks = new Set(
            msg.dead.filter(
              (i) => Number.isInteger(i) && i >= 0 && i < g.N * g.N,
            ),
          );
          if (g.phase === 'scoring') {
            g.dead = marks;
            confirmScore(g, false);
          } else if (g.phase === 'over' && g.result !== null && !g.result.resign) {
            // We confirmed first with our own marks: adopt the peer's
            // result so both boards still agree on the final score.
            g.dead = marks;
            g.phase = 'scoring';
            confirmScore(g, false);
          }
          break;
        }
        case 'resume': {
          if (g.phase === 'scoring') resumePlay(g, false);
          break;
        }
        case 'undo': {
          const wanted = Math.floor(Number(msg.plies));
          const n = Math.min(
            Math.max(1, Number.isFinite(wanted) ? wanted : 1),
            g.history.length,
          );
          let popped = 0;
          for (let i = 0; i < n; i++) {
            if (popHistoryEntry(g)) popped++;
          }
          if (popped > 0) {
            g.phase = 'playing';
            g.result = null;
            g.dead = new Set();
          }
          break;
        }
        case 'newGame': {
          resetGame(g);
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
          }
          break;
        }
        default:
          break;
      }
      if (notify) notify();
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
          net.channel.onReceive((msg) => {
            if (g.net !== net) return;
            applyRemoteMessage(g, msg, notify);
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

    function confirmScore(g, broadcast = true) {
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
      // The confirming peer's dead-stone marks decide the result, so they
      // travel with the confirmation and both boards land on the same score.
      if (broadcast) sendOnlineMsg(g, { t: 'score', dead: Array.from(g.dead) });
      return g.result;
    }

    function resumePlay(g, broadcast = true) {
      if (g.phase !== 'scoring') return false;
      g.phase = 'playing';
      g.passCount = 0;
      g.dead = new Set();
      if (broadcast) sendOnlineMsg(g, { t: 'resume' });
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
      color: 'var(--dsw-alias-label-primary)',
      cursor: 'pointer',
      font: 'inherit',
      touchAction: 'manipulation',
    };
    const btnOff = { ...btnBase, opacity: 0.45, cursor: 'default' };

    // ------------------------------------------------------------------
    // Futuristic robotic-terminal restyle of the Go panel. Rendered as a
    // <style> element that exists only while the Go panel is mounted, and
    // every rule is scoped under [data-go-terminal] (the panel root), so no
    // other game or plugin is touched. The data-go-* attributes used as
    // selectors are style-only markers; no game logic depends on them.
    // ------------------------------------------------------------------
    const GO_TERMINAL_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,200..800&family=Space+Mono:wght@400;700&display=swap');

/* Board and stones are untouched: the SVG keeps the app's inherited font
   stack, and stone/gradient fills are inline SVG attributes no rule
   overrides here. */

[data-go-terminal] {
  /* fg-primary carries the label-primary value in both themes. */
  --dsw-alias-fg-primary: var(--dsw-alias-label-primary);
  --go-mono: 'Space Mono', ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace;
  --go-disp: 'Bricolage Grotesque', 'Inter', var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Helvetica, Arial, sans-serif);
  --go-edge: var(--dsw-alias-border-l1);
  font-family: var(--go-disp);
  background:
    repeating-linear-gradient(0deg, transparent 0 23px, color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent) 23px 24px),
    repeating-linear-gradient(90deg, transparent 0 23px, color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent) 23px 24px),
    var(--dsw-alias-bg-base);
  border: 1px solid var(--dsw-alias-border-l1);
  box-sizing: border-box;
}

[data-go-terminal] svg {
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Helvetica, Arial, sans-serif);
}

/* Buttons: board size / opponent / strength / color options and
   Undo / Pass / Resign / New game actions. Uppercase 11.5px bold Space
   Mono with 8px cuts at top-left and bottom-right; the cut diagonals get
   an edge stroke (straight edges keep their 1px border). */
[data-go-terminal] [data-go-act],
[data-go-terminal] [data-go-opt] {
  font-family: var(--go-mono) !important;
  font-size: 11.5px !important;
  font-weight: 700 !important;
  text-transform: uppercase !important;
  letter-spacing: 0.5px !important;
  color: var(--dsw-alias-fg-primary) !important;
  border-radius: 0 !important;
  border: 1px solid var(--go-edge) !important;
  clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
  background-origin: border-box !important;
  background-repeat: no-repeat, no-repeat !important;
  background-position: top left, bottom right !important;
  background-size: 8px 8px, 8px 8px !important;
  background-image:
    linear-gradient(135deg, transparent calc(50% - 1px), var(--go-edge) calc(50% - 1px), var(--go-edge) calc(50% + 1px), transparent calc(50% + 1px)),
    linear-gradient(135deg, transparent calc(50% - 1px), var(--go-edge) calc(50% - 1px), var(--go-edge) calc(50% + 1px), transparent calc(50% + 1px)) !important;
}

[data-go-terminal] [data-go-act] {
  background-color: var(--dsw-alias-bg-layer-2) !important;
}

[data-go-terminal] [data-go-opt] {
  background-color: transparent !important;
}

/* The selected option stays clearly highlighted in the brand color. */
[data-go-terminal] [data-go-opt][data-go-sel] {
  --go-edge: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary) !important;
  background-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, var(--dsw-alias-bg-layer-2)) !important;
}

[data-go-terminal] [data-go-act]:hover:not(:disabled),
[data-go-terminal] [data-go-opt]:hover:not([data-go-sel]) {
  --go-edge: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l1));
  background-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-2)) !important;
}

/* Labels: 10.5px uppercase notched tags with a 3px brand-color left bar.
   Only hooked labels (Board / Opponent / Strength / Play as / Moves) match;
   the instruction sentence carries no hook and stays untagged. */
[data-go-terminal] [data-go-tag] {
  display: inline-flex !important;
  align-items: center !important;
  align-self: flex-start !important;
  font-family: var(--go-mono) !important;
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
[data-go-terminal] button:focus-visible,
[data-go-terminal] input:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary) !important;
  outline-offset: -2px !important;
}
`;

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
      const [roomInput, setRoomInput] = useState('');
      const [passInput, setPassInput] = useState('');
      const [netView, setNetView] = useState(IDLE_NET_VIEW);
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
      // Mirror the UI mode onto the game object: the factory-level online
      // guards (onlineReady and the broadcast hooks) read it without React.
      g.mode = settings.mode;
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
      // Bridge callbacks fire outside React; they refresh the rendered
      // session view through this ref.
      const netNotifyRef = useRef(null);
      netNotifyRef.current = () => {
        const gg = gameRef.current;
        const net = gg ? gg.net : null;
        setNetView({
          status: net ? net.status : 'idle',
          peerLeft: net ? net.peerLeft : false,
          error: net ? net.error : null,
        });
      };
      const onlineNotify = () => {
        if (netNotifyRef.current) netNotifyRef.current();
      };
      const engineColor = settings.color === BLACK ? WHITE : BLACK;
      const humanTurn =
        g.phase === 'playing' &&
        (settings.mode === 'online'
          ? g.onlineColor !== null && g.toPlay === g.onlineColor
          : settings.mode === 'local' || g.toPlay === settings.color);

      const newGameWith = (N) => {
        gameRef.current = createGame(N);
        setHover(-1);
        setPreview(-1);
        setThinking(false);
        setResignArm(false);
        viewRef.current = { scale: 1, ox: 0, oy: 0 };
        bump();
      };
      const doNewGame = () => {
        if (settings.mode === 'online') {
          // Reset in place so the room session survives the restart; the
          // peer is only asked to restart when actually connected.
          newGameOnline(g);
          setHover(-1);
          setPreview(-1);
          setThinking(false);
          setResignArm(false);
          viewRef.current = { scale: 1, ox: 0, oy: 0 };
          bump();
        } else {
          newGameWith(settings.N);
        }
      };

      const doUndo = () => {
        if (settings.mode === 'online' && onlineReady(g)) {
          undoOnline(g);
        } else {
          if (g.history.length === 0) return;
          undoGame(g, settings.color, settings.mode === 'engine');
        }
        setHover(-1);
        setPreview(-1);
        setResignArm(false);
        bump();
      };

      const doPass = () => {
        if (g.phase !== 'playing') return;
        if (settings.mode === 'engine' && g.toPlay !== settings.color) return;
        if (
          settings.mode === 'online' &&
          (g.onlineColor === null || g.toPlay !== g.onlineColor)
        ) {
          return;
        }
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
        let color;
        if (settings.mode === 'online') {
          // Only the side to move may resign, and it must be us.
          if (g.onlineColor === null || g.toPlay !== g.onlineColor) return;
          color = g.onlineColor;
        } else {
          color = settings.mode === 'engine' ? settings.color : g.toPlay;
        }
        resignGame(g, color);
        bump();
      };

      const doConnectOnline = () => {
        const roomId = roomInput.trim();
        if (!roomId) return;
        setResignArm(false);
        void connectOnline(gameRef.current, roomId, passInput, onlineNotify);
      };

      const doDisconnectOnline = () => {
        void disconnectOnline(gameRef.current).then(() => {
          gameRef.current.onlineColor = null;
          setHover(-1);
          setPreview(-1);
          setThinking(false);
          setResignArm(false);
          setNetView(IDLE_NET_VIEW);
          bump();
        });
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

      // Tear down any live online session when the panel unmounts.
      useEffect(
        () => () => {
          const gg = gameRef.current;
          if (gg && gg.net) void disconnectOnline(gg);
        },
        [],
      );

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
        if (settings.mode === 'online') {
          if (g.onlineColor === null) {
            if (netView.status === 'joining') return tk('onlineConnecting');
            if (netView.peerLeft) return tk('onlinePeerLeft');
            if (netView.error) return tk('onlineError');
            return tk('onlineWaiting');
          }
          return g.toPlay === g.onlineColor
            ? tk('yourTurn')
            : tk('onlineWaiting');
        }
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
            'data-go-tag': '',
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
                'data-go-opt': '',
                'data-go-sel': value === opt ? '' : undefined,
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
                      ? 'var(--dsw-alias-label-primary)'
                      : 'var(--dsw-alias-label-secondary)',
                  fontWeight: value === opt ? 600 : 400,
                },
              }, optLabel(opt)),
            ),
          ),
        ]);

      const changeSize = (n) => {
        if (n === settings.N) return;
        // A board-size change invalidates any live session (the peer's
        // board would no longer match), so drop it first.
        const gg = gameRef.current;
        if (gg.net) {
          void disconnectOnline(gg);
          gg.onlineColor = null;
          setNetView(IDLE_NET_VIEW);
        }
        setSettings((s) => ({ ...s, N: n }));
        newGameWith(n);
      };
      const changeMode = (m) => {
        if (m === settings.mode) return;
        const gg = gameRef.current;
        if (settings.mode === 'online') {
          // Leaving online: tear the session down and hand the board back
          // to the local modes.
          if (gg.net) void disconnectOnline(gg);
          gg.onlineColor = null;
          setNetView(IDLE_NET_VIEW);
        }
        if (m === 'online') {
          setNetView(IDLE_NET_VIEW);
          if (dev.stacked) setShowSettings(true);
        }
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
      // ----- online (remote) session controls -----
      // Online controls follow the panel's label-above-control pattern (the
      // same as the Board/Opponent segments): one full-width field per value
      // stacked vertically, so narrow side panels never truncate the input.
      const onlineFieldLabel = (key, text) =>
        h(
          'span',
          {
            key,
            style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' },
          },
          text,
        );
      const onlineInputStyle = {
        width: '100%',
        boxSizing: 'border-box',
        padding: '7px 8px',
        borderRadius: 6,
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-2)',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: 12.5,
        font: 'inherit',
      };
      const onlineActive =
        !!g.net &&
        (g.net.status === 'joining' ||
          g.net.status === 'waiting' ||
          g.net.status === 'connected');
      const connDisabled = !onlineActive && !roomInput.trim();
      let onlineStatusText = null;
      if (netView.status === 'error') {
        onlineStatusText = netView.error || tk('onlineError');
      } else if (netView.peerLeft) {
        onlineStatusText = tk('onlinePeerLeft');
      } else if (netView.status === 'joining') {
        onlineStatusText = tk('onlineConnecting');
      } else if (netView.status === 'connected') {
        onlineStatusText =
          g.onlineColor === BLACK ? tk('onlinePlayAsBlack') : tk('onlinePlayAsWhite');
      } else if (netView.status === 'waiting') {
        onlineStatusText = tk('onlineWaiting');
      }
      const onlineRow = h(
        'div',
        {
          key: 'onlineRow',
          style: { display: 'flex', flexDirection: 'column', gap: 10 },
        },
        [
          h(
            'div',
            {
              key: 'roomField',
              style: { display: 'flex', flexDirection: 'column', gap: 4 },
            },
            [
              onlineFieldLabel('rl', tk('onlineRoom')),
              h('input', {
                key: 'room',
                type: 'text',
                value: roomInput,
                onChange: (e) => setRoomInput(e.target.value),
                placeholder: 'my-game',
                'aria-label': tk('onlineRoom'),
                disabled: onlineActive,
                style: {
                  ...onlineInputStyle,
                  opacity: onlineActive ? 0.55 : 1,
                },
              }),
            ],
          ),
          h(
            'div',
            {
              key: 'passField',
              style: { display: 'flex', flexDirection: 'column', gap: 4 },
            },
            [
              onlineFieldLabel('pl', tk('onlinePassword')),
              h('input', {
                key: 'pass',
                type: 'password',
                value: passInput,
                onChange: (e) => setPassInput(e.target.value),
                'aria-label': tk('onlinePassword'),
                disabled: onlineActive,
                style: {
                  ...onlineInputStyle,
                  opacity: onlineActive ? 0.55 : 1,
                },
              }),
            ],
          ),
          h(
            'button',
            {
              key: 'conn',
              type: 'button',
              onClick: onlineActive ? doDisconnectOnline : doConnectOnline,
              disabled: connDisabled,
              style: {
                ...btnBase,
                padding: dev.touchUI ? '9px 0' : '7px 0',
                opacity: connDisabled ? 0.45 : 1,
                cursor: connDisabled ? 'default' : 'pointer',
              },
            },
            onlineActive ? tk('onlineDisconnect') : tk('onlineConnect'),
          ),
          onlineStatusText
            ? h(
                'span',
                {
                  key: 'status',
                  style: {
                    fontSize: 11.5,
                    color:
                      netView.status === 'error'
                        ? 'var(--dsw-alias-state-warn-primary)'
                        : 'var(--dsw-alias-label-secondary)',
                  },
                },
                onlineStatusText,
              )
            : null,
        ],
      );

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
          ['local', 'engine', 'online'],
          settings.mode,
          changeMode,
          (val) =>
            val === 'local' ? tk('local') : val === 'engine' ? tk('engine') : tk('online'),
          dev.touchUI,
        ),
        settings.mode === 'online' ? onlineRow : null,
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
        // Online seats come from the lottery, so the local color choice
        // does not apply there.
        settings.mode === 'online'
          ? null
          : segRow(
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
          'data-go-act': key,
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
            color: 'var(--dsw-alias-label-primary)',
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
            color: 'var(--dsw-alias-label-primary)',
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

      return h(React.Fragment, null, [
        h('style', {
          key: 'terminalCss',
          'data-plugin': '@local/go',
          'data-plugin-css': 'go-terminal.css',
        }, GO_TERMINAL_CSS),
        h('div', {
          key: 'panelRoot',
          ref: dev.rootRef,
          'data-go-terminal': '',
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
              color: 'var(--dsw-alias-label-primary)',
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
                color: 'var(--dsw-alias-label-primary)',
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
                          color: 'var(--dsw-alias-label-primary)',
                          marginBottom: 12,
                        },
                      }, statusText()),
                      h('button', {
                        key: 'btn',
                        type: 'button',
                        'data-go-act': 'new',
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
                  'data-go-tag': '',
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