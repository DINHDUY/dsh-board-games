// dsh-plugin-p2p-relay — Client half.
//
// Contributes two things to the Harness Web UI:
//   - a `sidebar.panellist` entry (left-nav icon + label), order 120
//   - a `main` panel page: a P2P Relay diagnostics & lobby for creating /
//     joining a Trystero test room, watching peers, sending test JSON
//     payloads, and copying a shareable room config.
//
// The actual WebRTC / Nostr-relay messaging lives in the standalone ES module
// served at /plugins/@local/dsh-plugin-p2p-relay/public/p2p-bridge.js (and
// exposed on window.dshP2P). This file dynamically imports that module and
// drives the panel from its API. Room lifecycle is mirrored to the host
// (POST /api/p2p-relay.sync) so the host `p2p` service can report active
// rooms to other plugins. Styling uses host theme tokens only, so the page
// follows light and dark themes like every other Harness panel.
window.__ModuleLoader__.load({
  id: '@local/dsh-plugin-p2p-relay',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback } = React;

    const NS = 'p2p-relay.panel';
    const PANEL_ID = 'p2p-relay';
    // Document-relative so the import works at the domain root (Harness web
    // UI) and on subpath hosts (GitHub Pages sites), where a leading-slash
    // absolute path would escape the site and 404.
    const BRIDGE_URL = new URL(
      'plugins/@local/dsh-plugin-p2p-relay/public/p2p-bridge.js',
      document.baseURI,
    ).href;
    const SYNC_PATH = '/api/p2p-relay.sync';
    // Default test channel namespace (<= 12 bytes, per the bridge contract).
    const TEST_NAMESPACE = 'msg';

    // --- locale dictionaries ----------------------------------------------
    const DICTS = {
      en: {
        'panel.label': 'P2P Relay',
        'section.room': 'Room',
        'section.peers': 'Peers',
        'section.messages': 'Messages',
        'section.share': 'Share',
        'field.appId': 'App ID',
        'field.roomId': 'Room ID',
        'field.password': 'Password (optional)',
        'btn.join': 'Join',
        'btn.leave': 'Leave',
        'btn.send': 'Send',
        'btn.copy': 'Copy config',
        'btn.copied': 'Copied!',
        'btn.retry': 'Retry',
        'status.disconnected': 'Disconnected',
        'status.joining': 'Joining…',
        'status.connected': 'Connected',
        'status.error': 'Error',
        'peers.self': 'Self',
        'peers.count': 'peers',
        'peers.none': 'No peers yet — share the room config below.',
        'messages.empty': 'No messages yet.',
        'messages.placeholder': 'Type JSON to send, e.g. {"hello":"world"}',
        'share.hint': 'Share this config so others can join the same room.',
        'bridge.loading': 'Loading P2P bridge…',
        'bridge.error': 'P2P bridge failed to load.',
        'join.failed': 'Join failed',
        'btn.help': 'Help',
        'help.title': 'How to connect with another player',
        'help.intro': 'P2P Relay links two browsers directly. Public Nostr relays only introduce the peers — your messages travel peer-to-peer over WebRTC.',
        'help.step1': 'Pick a Room ID (plus an optional password). Both players must use the same App ID and Room ID.',
        'help.step2': 'Click Join, then share the room: press Copy config, or simply tell your friend the Room ID.',
        'help.step3': 'Your friend opens P2P Relay, enters the same App ID, Room ID and password, and clicks Join.',
        'help.step4': 'Once they appear under Peers, type JSON and press Send to exchange messages.',
        'help.note': 'Works across the internet — no account, no server, nothing to install.',
        'help.close': 'Close',
        'help.diag.relay': 'Public Nostr relays',
        'help.diag.relays': 'damus.io · nos.lol · relay.nostr.band',
        'help.diag.playerA': 'Player A',
        'help.diag.playerB': 'Player B',
        'help.diag.you': 'your browser',
        'help.diag.them': 'their browser',
        'help.diag.sig': '1 · meet via relays',
        'help.diag.rtc': '2 · WebRTC direct (encrypted)',
      },
      zh: {
        'panel.label': 'P2P 中继',
        'section.room': '房间',
        'section.peers': 'Peer',
        'section.messages': '消息',
        'section.share': '分享',
        'field.appId': '应用 ID',
        'field.roomId': '房间 ID',
        'field.password': '密码（可选）',
        'btn.join': '加入',
        'btn.leave': '离开',
        'btn.send': '发送',
        'btn.copy': '复制配置',
        'btn.copied': '已复制！',
        'btn.retry': '重试',
        'status.disconnected': '未连接',
        'status.joining': '加入中…',
        'status.connected': '已连接',
        'status.error': '错误',
        'peers.self': '自己',
        'peers.count': '个 peer',
        'peers.none': '暂无 peer —— 请分享下方房间配置。',
        'messages.empty': '暂无消息。',
        'messages.placeholder': '输入要发送的 JSON，例如 {"hello":"world"}',
        'share.hint': '分享此配置，其他人即可加入同一房间。',
        'bridge.loading': '正在加载 P2P 桥接…',
        'bridge.error': 'P2P 桥接加载失败。',
        'join.failed': '加入失败',
        'btn.help': '帮助',
        'help.title': '如何与另一名玩家连接',
        'help.intro': 'P2P 中继将两个浏览器直接相连。公共 Nostr 中继仅负责介绍 peer，消息通过 WebRTC 点对点传输。',
        'help.step1': '选择房间 ID（可加密码）。双方必须使用相同的 App ID 和房间 ID。',
        'help.step2': '点击「加入」，然后分享房间：按「复制配置」，或直接把房间 ID 告诉朋友。',
        'help.step3': '朋友打开 P2P 中继，输入相同的 App ID、房间 ID 和密码，点击「加入」。',
        'help.step4': '当对方出现在「Peer」列表后，输入 JSON 并按「发送」即可互发消息。',
        'help.note': '支持跨互联网连接——无需账户、无需服务器、无需安装。',
        'help.close': '关闭',
        'help.diag.relay': '公共 Nostr 中继',
        'help.diag.relays': 'damus.io · nos.lol · relay.nostr.band',
        'help.diag.playerA': '玩家 A',
        'help.diag.playerB': '玩家 B',
        'help.diag.you': '你的浏览器',
        'help.diag.them': '对方的浏览器',
        'help.diag.sig': '1 · 经中继相互发现',
        'help.diag.rtc': '2 · WebRTC 直连（加密）',
      },
    };

    // --- bridge loader (shared, memoized) ---------------------------------
    let bridgePromise = null;
    function loadBridge() {
      if (bridgePromise) return bridgePromise;
      bridgePromise = import(BRIDGE_URL)
        .then((mod) => (mod && mod.default ? mod.default : window.dshP2P))
        .catch((error) => {
          // Allow a later retry (e.g. from the panel's Retry button).
          bridgePromise = null;
          throw error;
        });
      return bridgePromise;
    }

    // Fire-and-forget mirror of room lifecycle into the host registry.
    function syncToHost(action, room) {
      try {
        fetch(SYNC_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, room }),
        }).catch(() => {});
      } catch {
        // Best-effort; the host registry is a convenience, not a requirement.
      }
    }

    // --- small UI helpers --------------------------------------------------
    function P2PIcon(props) {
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
          x: 2, y: 2, width: 60, height: 60, rx: 10,
          fill: '#0b1020', stroke: 'rgba(96, 205, 255, 0.45)', strokeWidth: 2,
        }),
        h('circle', { cx: 32, cy: 32, r: 5, fill: 'none', stroke: '#ffb347', strokeWidth: 2 }),
        h('circle', { cx: 32, cy: 32, r: 1.8, fill: '#ffb347' }),
        h('circle', { cx: 14, cy: 20, r: 5, fill: '#28c050' }),
        h('circle', { cx: 14, cy: 44, r: 5, fill: '#40e0ff' }),
        h('circle', { cx: 50, cy: 20, r: 5, fill: '#40e0ff' }),
        h('circle', { cx: 50, cy: 44, r: 5, fill: '#28c050' }),
        h('path', {
          d: 'M18 22 L28 30 M18 42 L28 34 M46 22 L36 30 M46 42 L36 34',
          fill: 'none', stroke: '#60cdff', strokeWidth: 2, strokeLinecap: 'round', opacity: 0.85,
        }),
        h('path', {
          d: 'M19 20 Q32 8 45 20',
          fill: 'none', stroke: '#28c050', strokeWidth: 2, strokeLinecap: 'round', opacity: 0.7,
        }),
      );
    }

    function Badge(props) {
      const tone = props.tone || 'idle';
      const colors = {
        idle: { bg: 'rgba(140,150,165,0.16)', fg: 'var(--dsw-alias-label-secondary)' },
        ok: { bg: 'rgba(40,192,80,0.16)', fg: 'var(--dsw-alias-state-success-primary, #28c050)' },
        warn: { bg: 'rgba(255,179,71,0.18)', fg: 'var(--dsw-alias-state-warn-primary, #ffb347)' },
        err: { bg: 'rgba(255,85,102,0.16)', fg: 'var(--dsw-alias-state-error-primary, #ff5566)' },
      };
      const c = colors[tone] || colors.idle;
      return h(
        'span',
        {
          style: {
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '2px 10px', borderRadius: 999,
            background: c.bg, color: c.fg,
            fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap',
          },
        },
        h('span', {
          style: {
            width: 7, height: 7, borderRadius: 999,
            background: 'currentColor', display: 'inline-block',
          },
        }),
        props.children,
      );
    }

    function Section(props) {
      return h(
        'section',
        {
          style: {
            display: 'flex', flexDirection: 'column', gap: 10,
            padding: 14, borderRadius: 10,
            background: 'var(--dsw-alias-bg-layer-1)',
            border: '1px solid var(--dsw-alias-border-l1)',
          },
        },
        h(
          'div',
          {
            style: {
              fontSize: 12, fontWeight: 700, letterSpacing: '0.04em',
              textTransform: 'uppercase', color: 'var(--dsw-alias-label-secondary)',
            },
          },
          props.title,
        ),
        props.children,
      );
    }

    function Field(props) {
      return h(
        'label',
        { style: { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 } },
        h(
          'span',
          { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
          props.label,
        ),
        h('input', {
          type: props.type || 'text',
          value: props.value,
          placeholder: props.placeholder,
          onChange: (e) => props.onChange(e.target.value),
          disabled: props.disabled,
          style: {
            padding: '7px 10px', borderRadius: 8,
            border: '1px solid var(--dsw-alias-border-l2)',
            background: 'var(--dsw-alias-bg-base)',
            color: 'var(--dsw-alias-label-primary)',
            fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
          },
        }),
      );
    }

    function Button(props) {
      const primary = props.primary;
      return h(
        'button',
        {
          type: 'button',
          onClick: props.onClick,
          disabled: props.disabled,
          style: {
            padding: '7px 14px', borderRadius: 8, cursor: props.disabled ? 'default' : 'pointer',
            border: primary ? 'none' : '1px solid var(--dsw-alias-border-l2)',
            background: primary
              ? 'var(--dsw-alias-brand-primary, #3b82f6)'
              : 'var(--dsw-alias-bg-layer-2)',
            color: primary ? '#fff' : 'var(--dsw-alias-label-primary)',
            fontSize: 13, fontWeight: 600, opacity: props.disabled ? 0.55 : 1,
            whiteSpace: 'nowrap',
          },
        },
        props.children,
      );
    }

    // --- help overlay ------------------------------------------------------
    // Escape text interpolated into the inline SVG so a localized label can
    // never break the markup.
    function esc(value) {
      return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    // A compact topology diagram: two browsers meet through the public relays
    // (dashed), then talk straight to each other over WebRTC (solid). Every
    // color is a host theme token, so it follows light and dark themes.
    function HelpDiagram(t) {
      const svg = `
<svg viewBox="0 0 620 236" width="100%" role="img" aria-label="${esc(t('help.diag.sig'))} / ${esc(t('help.diag.rtc'))}" style="display:block;max-width:560px;margin:0 auto;">
  <defs>
    <marker id="p2p-help-sig" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="var(--dsw-alias-label-secondary)"/>
    </marker>
    <marker id="p2p-help-rtc" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="var(--dsw-alias-brand-primary)"/>
    </marker>
  </defs>
  <rect x="185" y="10" width="250" height="62" rx="10" fill="var(--dsw-alias-bg-layer-1)" stroke="var(--dsw-alias-border-l1)"/>
  <text x="310" y="36" text-anchor="middle" font-size="14" font-weight="700" fill="var(--dsw-alias-label-primary)">${esc(t('help.diag.relay'))}</text>
  <text x="310" y="56" text-anchor="middle" font-size="11" fill="var(--dsw-alias-label-secondary)">${esc(t('help.diag.relays'))}</text>
  <line x1="102" y1="150" x2="252" y2="76" stroke="var(--dsw-alias-label-secondary)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#p2p-help-sig)"/>
  <line x1="518" y1="150" x2="368" y2="76" stroke="var(--dsw-alias-label-secondary)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#p2p-help-sig)"/>
  <text x="310" y="112" text-anchor="middle" font-size="11" fill="var(--dsw-alias-label-secondary)">${esc(t('help.diag.sig'))}</text>
  <line x1="186" y1="185" x2="434" y2="185" stroke="var(--dsw-alias-brand-primary)" stroke-width="3" marker-start="url(#p2p-help-rtc)" marker-end="url(#p2p-help-rtc)"/>
  <text x="310" y="172" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--dsw-alias-brand-primary)">${esc(t('help.diag.rtc'))}</text>
  <rect x="18" y="150" width="168" height="70" rx="10" fill="var(--dsw-alias-bg-layer-2)" stroke="var(--dsw-alias-border-l2)"/>
  <text x="102" y="181" text-anchor="middle" font-size="14" font-weight="700" fill="var(--dsw-alias-label-primary)">${esc(t('help.diag.playerA'))}</text>
  <text x="102" y="201" text-anchor="middle" font-size="11" fill="var(--dsw-alias-label-secondary)">${esc(t('help.diag.you'))}</text>
  <rect x="434" y="150" width="168" height="70" rx="10" fill="var(--dsw-alias-bg-layer-2)" stroke="var(--dsw-alias-border-l2)"/>
  <text x="518" y="181" text-anchor="middle" font-size="14" font-weight="700" fill="var(--dsw-alias-label-primary)">${esc(t('help.diag.playerB'))}</text>
  <text x="518" y="201" text-anchor="middle" font-size="11" fill="var(--dsw-alias-label-secondary)">${esc(t('help.diag.them'))}</text>
</svg>`.trim();
      return h('div', {
        style: { padding: '4px 0' },
        dangerouslySetInnerHTML: { __html: svg },
      });
    }

    // Modal help dialog. Rendered inside the panel (the panel root is
    // position:relative) so it stays contained over the P2P Relay page.
    function HelpModal(props) {
      const t = props.t;
      const onClose = props.onClose;
      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [onClose]);
      return h(
        'div',
        {
          style: {
            position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 40,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 20, background: 'rgba(0,0,0,0.45)',
          },
          onClick: onClose,
        },
        h(
          'div',
          {
            onClick: (event) => event.stopPropagation(),
            style: {
              width: '100%', maxWidth: 560, maxHeight: '100%', overflowY: 'auto',
              display: 'flex', flexDirection: 'column', gap: 14,
              padding: 20, borderRadius: 14,
              background: 'var(--dsw-alias-bg-overlay)',
              border: '1px solid var(--dsw-alias-border-l2)',
              boxShadow: '0 12px 40px rgba(0,0,0,0.35)',
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10 } },
            h(
              'div',
              { style: { flex: 1, fontSize: 16, fontWeight: 700, color: 'var(--dsw-alias-label-primary)' } },
              t('help.title'),
            ),
            h(
              'button',
              {
                type: 'button', onClick: onClose, 'aria-label': t('help.close'), title: t('help.close'),
                style: {
                  width: 28, height: 28, borderRadius: 8, cursor: 'pointer',
                  border: '1px solid var(--dsw-alias-border-l2)',
                  background: 'var(--dsw-alias-bg-layer-2)',
                  color: 'var(--dsw-alias-label-primary)',
                  fontSize: 14, lineHeight: '1',
                },
              },
              '✕',
            ),
          ),
          HelpDiagram(t),
          h(
            'div',
            { style: { fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } },
            t('help.intro'),
          ),
          h(
            'ol',
            {
              style: {
                margin: 0, padding: '0 0 0 20px',
                display: 'flex', flexDirection: 'column', gap: 8,
                fontSize: 13, color: 'var(--dsw-alias-label-primary)',
              },
            },
            h('li', null, t('help.step1')),
            h('li', null, t('help.step2')),
            h('li', null, t('help.step3')),
            h('li', null, t('help.step4')),
          ),
          h(
            'div',
            { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
            t('help.note'),
          ),
          h(
            'div',
            { style: { display: 'flex', justifyContent: 'flex-end', paddingTop: 2 } },
            h(Button, { primary: true, onClick: onClose }, t('help.close')),
          ),
        ),
      );
    }

    // --- the panel ---------------------------------------------------------
    function P2PPanel(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => (DICTS.en[key] || key);

      const [bridge, setBridge] = useState(null);
      const [bridgeError, setBridgeError] = useState(null);
      const [appId, setAppId] = useState('dsh-p2p-relay.local');
      const [roomId, setRoomId] = useState('demo');
      const [password, setPassword] = useState('');
      const [joining, setJoining] = useState(false);
      const [joined, setJoined] = useState(false);
      const [joinError, setJoinError] = useState(null);
      const [selfId, setSelfId] = useState(null);
      const [peerIds, setPeerIds] = useState([]);
      const [messages, setMessages] = useState([]);
      const [sendText, setSendText] = useState('');
      const [copied, setCopied] = useState(false);
      const [helpOpen, setHelpOpen] = useState(false);

      const handleRef = useRef(null);
      const channelRef = useRef(null);
      const unsubsRef = useRef([]);
      const logRef = useRef(null);
      const msgIdRef = useRef(0);
      const joinedRef = useRef(false);

      const addMessage = useCallback((dir, peerId, data) => {
        let text;
        try {
          text = typeof data === 'string' ? data : JSON.stringify(data);
        } catch {
          text = String(data);
        }
        const id = ++msgIdRef.current;
        setMessages((prev) => {
          const next = [...prev, { id, dir, peerId, ts: Date.now(), text }];
          // Keep the log bounded so a long session does not grow unbounded.
          return next.length > 200 ? next.slice(next.length - 200) : next;
        });
      }, []);

      const closeHelp = useCallback(() => setHelpOpen(false), []);

      // Load the bridge on mount and whenever the user retries.
      const tryLoadBridge = useCallback(() => {
        setBridgeError(null);
        loadBridge()
          .then((api) => setBridge(api))
          .catch((error) => setBridgeError(error instanceof Error ? error.message : String(error)));
      }, []);
      useEffect(() => {
        tryLoadBridge();
      }, [tryLoadBridge]);

      // Auto-scroll the message log to the newest entry.
      useEffect(() => {
        const node = logRef.current;
        if (node) node.scrollTop = node.scrollHeight;
      }, [messages]);

      const cleanupRoom = useCallback(() => {
        for (const unsub of unsubsRef.current) {
          try { unsub(); } catch { /* already gone */ }
        }
        unsubsRef.current = [];
        if (channelRef.current) {
          try { channelRef.current.close(); } catch { /* noop */ }
          channelRef.current = null;
        }
      }, []);

      const doLeave = useCallback(async () => {
        const handle = handleRef.current;
        cleanupRoom();
        handleRef.current = null;
        joinedRef.current = false;
        if (handle) {
          try {
            const api = await loadBridge();
            await api.leaveRoom(handle);
          } catch { /* noop */ }
          syncToHost('leave', { roomId: handle.roomId });
        }
        setJoined(false);
        setSelfId(null);
        setPeerIds([]);
        setJoinError(null);
        addMessage('sys', null, 'Left the room.');
      }, [addMessage, cleanupRoom]);

      const doJoin = useCallback(async () => {
        if (!bridge || joining || joined) return;
        if (!roomId.trim()) return;
        setJoining(true);
        setJoinError(null);
        try {
          const handle = await bridge.joinRoom({
            appId: appId.trim() || undefined,
            roomId: roomId.trim(),
            password: password || undefined,
          });
          handleRef.current = handle;
          joinedRef.current = true;

          // Wait for the local identity (bounded by the bridge's timeout).
          try { await handle.selfPromise; } catch { /* surfaced via handle.error */ }
          setSelfId(handle.selfId);
          if (handle.error) {
            setJoinError(handle.error instanceof Error ? handle.error.message : String(handle.error));
          }

          // Seed the peer list, then track joins/leaves.
          const seeded = bridge.getPeers(handle);
          setPeerIds(seeded.peerIds);
          unsubsRef.current.push(
            bridge.onPeerJoin(handle, ({ peerId }) => {
              if (!peerId) return;
              setPeerIds((prev) => (prev.includes(peerId) ? prev : [...prev, peerId]));
              addMessage('sys', null, `Peer ${peerId} joined.`);
            }),
          );
          unsubsRef.current.push(
            bridge.onPeerLeave(handle, ({ peerId }) => {
              if (!peerId) return;
              setPeerIds((prev) => prev.filter((p) => p !== peerId));
              addMessage('sys', null, `Peer ${peerId} left.`);
            }),
          );

          // Open the test channel and subscribe to incoming payloads.
          const channel = bridge.createChannel(handle, TEST_NAMESPACE);
          channelRef.current = channel;
          unsubsRef.current.push(
            channel.onReceive((data, meta) => {
              addMessage('in', meta.peerId, data);
            }),
          );

          setJoined(true);
          addMessage('sys', null, `Joined room "${handle.roomId}" as ${handle.selfId ?? '…'}.`);
          syncToHost('join', {
            appId: handle.appId,
            roomId: handle.roomId,
            password: handle.password ?? undefined,
            selfId: handle.selfId,
          });
        } catch (error) {
          setJoinError(error instanceof Error ? error.message : String(error));
          addMessage('sys', null, `Join failed: ${error instanceof Error ? error.message : String(error)}`);
        } finally {
          setJoining(false);
        }
      }, [bridge, joining, joined, appId, roomId, password, addMessage]);

      const doSend = useCallback(async () => {
        const channel = channelRef.current;
        if (!channel || !sendText.trim()) return;
        let payload;
        try {
          payload = JSON.parse(sendText);
        } catch {
          payload = sendText; // send plain text if it is not valid JSON
        }
        try {
          await channel.send(payload);
          addMessage('out', null, payload);
          setSendText('');
        } catch (error) {
          addMessage('sys', null, `Send failed: ${error instanceof Error ? error.message : String(error)}`);
        }
      }, [sendText, addMessage]);

      const shareConfig = buildShareConfig(bridge, appId, roomId, password);

      const doCopy = async () => {
        try {
          await navigator.clipboard.writeText(shareConfig.snippet);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // Clipboard can be unavailable (insecure context); ignore.
        }
      };

      // Cleanup on unmount.
      useEffect(() => {
        return () => {
          cleanupRoom();
          const handle = handleRef.current;
          handleRef.current = null;
          if (handle) {
            try { loadBridge().then((api) => api.leaveRoom(handle)).catch(() => {}); } catch { /* noop */ }
          }
        };
      }, [cleanupRoom]);

      const statusTone = joinError ? 'err' : joining ? 'warn' : joined ? 'ok' : 'idle';
      const statusLabel = joinError
        ? t('status.error')
        : joining
          ? t('status.joining')
          : joined
            ? t('status.connected')
            : t('status.disconnected');

      return h(
        'div',
        {
          style: {
            position: 'relative',
            display: 'flex', flexDirection: 'column',
            width: '100%', height: '100%', minWidth: 0, minHeight: 0,
            overflow: 'hidden',
            background: 'var(--dsw-alias-bg-base)',
            color: 'var(--dsw-alias-label-primary)',
          },
        },
        // Header bar
        h(
          'div',
          {
            style: {
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 16px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              flexShrink: 0,
            },
          },
          h('div', { style: { fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap' } }, t('panel.label')),
          h('div', { style: { flex: 1 } }),
          h(
            'button',
            {
              type: 'button',
              onClick: () => setHelpOpen(true),
              'aria-label': t('btn.help'),
              title: t('btn.help'),
              style: {
                width: 26, height: 26, borderRadius: 999, cursor: 'pointer',
                border: '1px solid var(--dsw-alias-border-l2)',
                background: 'var(--dsw-alias-bg-layer-2)',
                color: 'var(--dsw-alias-label-secondary)',
                fontSize: 13, fontWeight: 700, lineHeight: '1',
              },
            },
            '?',
          ),
          h(Badge, { tone: statusTone }, statusLabel),
        ),
        // Scrollable body
        h(
          'div',
          {
            style: {
              flex: 1, minHeight: 0, overflowY: 'auto',
              display: 'flex', flexDirection: 'column', gap: 14,
              padding: 16,
            },
          },
          // Bridge status
          bridgeError
            ? h(
                'div',
                {
                  style: {
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '10px 14px', borderRadius: 10,
                    background: 'rgba(255,85,102,0.10)',
                    border: '1px solid rgba(255,85,102,0.35)',
                    color: 'var(--dsw-alias-state-error-primary, #ff5566)',
                    fontSize: 13,
                  },
                },
                h('span', { style: { flex: 1 } }, `${t('bridge.error')} ${bridgeError}`),
                h(Button, { onClick: tryLoadBridge }, t('btn.retry')),
              )
            : !bridge
              ? h(
                  'div',
                  { style: { fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } },
                  t('bridge.loading'),
                )
              : null,

          // Room section
          h(
            Section,
            { title: t('section.room') },
            h(
              'div',
              {
                style: {
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                  gap: 10,
                },
              },
              h(Field, { label: t('field.appId'), value: appId, onChange: setAppId, disabled: joined || joining }),
              h(Field, { label: t('field.roomId'), value: roomId, onChange: setRoomId, disabled: joined || joining, placeholder: 'room-id' }),
              h(Field, { label: t('field.password'), value: password, onChange: setPassword, disabled: joined || joining, placeholder: '••••' }),
            ),
            h(
              'div',
              { style: { display: 'flex', gap: 8, alignItems: 'center' } },
              joined
                ? h(Button, { onClick: doLeave }, t('btn.leave'))
                : h(Button, { primary: true, onClick: doJoin, disabled: !bridge || joining || !roomId.trim() },
                    joining ? t('status.joining') : t('btn.join')),
              joinError
                ? h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary, #ff5566)' } },
                    `${t('join.failed')}: ${joinError}`)
                : null,
            ),
          ),

          // Peers section
          h(
            Section,
            { title: t('section.peers') },
            h(
              'div',
              { style: { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' } },
              h(
                'span',
                {
                  style: {
                    fontSize: 12, padding: '3px 10px', borderRadius: 999,
                    background: 'var(--dsw-alias-bg-layer-2)',
                    border: '1px solid var(--dsw-alias-border-l1)',
                    color: 'var(--dsw-alias-label-secondary)',
                  },
                },
                `${t('peers.self')}: ${selfId ?? '…'}`,
              ),
              peerIds.length === 0
                ? h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t('peers.none'))
                : peerIds.map((pid) =>
                    h(
                      'span',
                      {
                        key: pid,
                        style: {
                          fontSize: 12, padding: '3px 10px', borderRadius: 999,
                          background: 'rgba(96,205,255,0.14)',
                          border: '1px solid rgba(96,205,255,0.35)',
                          color: 'var(--dsw-alias-label-primary)',
                          fontFamily: 'monospace',
                        },
                      },
                      pid,
                    ),
                  ),
              peerIds.length > 0
                ? h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
                    `${peerIds.length} ${t('peers.count')}`)
                : null,
            ),
          ),

          // Messages section
          h(
            Section,
            { title: t('section.messages') },
            h(
              'div',
              {
                ref: logRef,
                style: {
                  maxHeight: 240, minHeight: 120, overflowY: 'auto',
                  display: 'flex', flexDirection: 'column', gap: 6,
                  padding: 10, borderRadius: 8,
                  background: 'var(--dsw-alias-bg-base)',
                  border: '1px solid var(--dsw-alias-border-l1)',
                },
              },
              messages.length === 0
                ? h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t('messages.empty'))
                : messages.map((m) => h(MessageRow, { key: m.id, message: m })),
            ),
            h(
              'div',
              { style: { display: 'flex', gap: 8 } },
              h('input', {
                type: 'text',
                value: sendText,
                placeholder: t('messages.placeholder'),
                onChange: (e) => setSendText(e.target.value),
                disabled: !joined,
                onKeyDown: (e) => { if (e.key === 'Enter') doSend(); },
                style: {
                  flex: 1, padding: '7px 10px', borderRadius: 8,
                  border: '1px solid var(--dsw-alias-border-l2)',
                  background: 'var(--dsw-alias-bg-base)',
                  color: 'var(--dsw-alias-label-primary)',
                  fontSize: 13, outline: 'none',
                  fontFamily: 'monospace',
                },
              }),
              h(Button, { primary: true, onClick: doSend, disabled: !joined || !sendText.trim() }, t('btn.send')),
            ),
          ),

          // Share section
          h(
            Section,
            { title: t('section.share') },
            h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t('share.hint')),
            h(
              'pre',
              {
                style: {
                  margin: 0, padding: 10, borderRadius: 8, overflowX: 'auto',
                  background: 'var(--dsw-alias-bg-base)',
                  border: '1px solid var(--dsw-alias-border-l1)',
                  fontSize: 12, lineHeight: 1.5,
                  color: 'var(--dsw-alias-label-primary)',
                },
              },
              shareConfig.snippet,
            ),
            h(
              'div',
              { style: { display: 'flex', gap: 8 } },
              h(Button, { onClick: doCopy }, copied ? t('btn.copied') : t('btn.copy')),
            ),
          ),
        ),
        helpOpen ? h(HelpModal, { t, onClose: closeHelp }) : null,
      );
    }

    function MessageRow(props) {
      const m = props.message;
      const align = m.dir === 'out' ? 'flex-end' : m.dir === 'in' ? 'flex-start' : 'center';
      const bubbleBg =
        m.dir === 'out'
          ? 'rgba(59,130,246,0.16)'
          : m.dir === 'in'
            ? 'rgba(40,192,80,0.14)'
            : 'transparent';
      const bubbleColor =
        m.dir === 'sys' ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-label-primary)';
      return h(
        'div',
        { style: { display: 'flex', justifyContent: align } },
        h(
          'div',
          {
            style: {
              maxWidth: '85%', padding: m.dir === 'sys' ? '2px 0' : '6px 10px',
              borderRadius: 8, background: bubbleBg, color: bubbleColor,
              fontSize: 12, fontFamily: m.dir === 'sys' ? 'inherit' : 'monospace',
              whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            },
          },
          m.dir !== 'sys' && m.peerId ? h(
            'span',
            {
              style: {
                display: 'block', fontSize: 10, marginBottom: 2,
                color: 'var(--dsw-alias-label-secondary)', fontFamily: 'inherit',
              },
            },
            `${m.dir === 'in' ? '←' : '→'} ${m.peerId}`,
          ) : null,
          m.text,
        ),
      );
    }

    // Build the shareable config snippet from the current inputs. This is a
    // plain helper (not a hook): the panel is small and the object is cheap to
    // rebuild on each render.
    function buildShareConfig(bridge, appId, roomId, password) {
      const relayUrls = (bridge && bridge.relayUrls) || [
        'wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.nostr.band',
      ];
      const config = {
        appId: appId.trim() || 'dsh-p2p-relay.local',
        roomId: roomId.trim() || null,
        password: password || null,
        relayUrls,
      };
      return { config, snippet: JSON.stringify(config, null, 2) };
    }

    // --- plugin registration ----------------------------------------------
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'p2p-relay: dictionaries');
        const t = ctx.locale.bind(NS);

        // Preload the bridge so window.dshP2P is available as early as
        // possible; failures are surfaced by the panel, not here.
        ctx.effect(() => {
          loadBridge().catch(() => {});
        }, 'p2p-relay: bridge preload');

        ctx.slots.inject(
          'sidebar.panellist',
          () =>
            ctx.slots.register(
              {
                name: 'sidebar.panellist',
                id: PANEL_ID,
                order: 120,
                locale: NS,
                label: () => t('panel.label'),
              },
              P2PIcon,
            ),
        );
        ctx.slots.inject(
          'main',
          () =>
            ctx.slots.register(
              {
                name: 'main',
                key: PANEL_ID,
                locale: NS,
                inject: () => ({ t }),
              },
              P2PPanel,
            ),
        );
      },
    };
  },
});