# dsh-plugin-p2p-relay

Zero-server, client-to-client WebRTC message exchange for the DeepSeek Harness
Web UI, powered by [Trystero](https://esm.run/trystero) (the `@trystero-p2p/nostr`
strategy). Peers discover each other through public Nostr relays and then talk
directly over WebRTC data channels — no relay server of your own, no TURN/STUN
configuration, no Node polyfills.

The bundle has three halves:

| Piece | What it does |
| --- | --- |
| `public/p2p-bridge.js` | A standalone ES module that lazily imports Trystero and exposes the messaging API on `window.dshP2P` (and as ES-module exports). Served at `/plugins/@local/dsh-plugin-p2p-relay/public/p2p-bridge.js`. |
| `client.js` | A left-sidebar **P2P Relay** panel: create/join a test room, watch peers, send test JSON payloads, and copy a shareable room config. |
| `index.js` | Host side: provides a `p2p` Cordis service (`ctx.provide('p2p', …)`), serves the bridge module, and mirrors room lifecycle into an active-room registry. |

## Quick start: exchange moves from another UI plugin

Any other UI plugin (or page script) can use the global bridge. Here is a
multiplayer board game joining a room and exchanging moves in ~10 lines:

```js
// Multiplayer board game: join a P2P Relay room and swap moves.
const room = await window.dshP2P.joinRoom({
  appId: 'boardgame.example', roomId: 'match-42', password: 's3cret',
});
const moves = window.dshP2P.createChannel(room, 'moves');      // namespace <= 12 bytes
window.dshP2P.onPeerJoin(room, ({ peerId }) => log(peerId + ' joined'));
moves.onReceive((move, meta) => applyOpponentMove(meta.peerId, move));
await moves.send({ type: 'place', row: 3, col: 7 });
// …later, when the match ends:
await window.dshP2P.leaveRoom(room);
```

`joinRoom` resolves as soon as the room exists; the local peer id arrives on
`room.selfId` / `room.selfPromise` once the room is ready. `createChannel`
wraps a Trystero message action scoped to a short namespace and optionally
wraps each payload with a monotonic `seq` + `ts` so receivers can order and
dedupe. Payloads are JSON-serialized automatically.

## Bridge API (`window.dshP2P`)

Also importable as an ES module:

```js
import { joinRoom, createChannel, getPeers, leaveRoom } from './public/p2p-bridge.js';
// or, from a page that has the plugin loaded:
const { joinRoom } = await import('/plugins/@local/dsh-plugin-p2p-relay/public/p2p-bridge.js');
```

| Method | Signature | Notes |
| --- | --- | --- |
| `joinRoom` | `({ appId?, roomId, password?, relayUrls?, maxUsers?, identity? }) => Promise<handle>` | `roomId` required. `appId` defaults to `dsh-p2p-relay.local`. |
| `createChannel` | `(handle, namespace, { sequencing? } = {}) => { send, onReceive, close }` | `namespace` must be 1–12 UTF-8 bytes. |
| `getPeers` | `(handle) => { selfId, peerIds, peers }` | Local identity plus connected peer ids. |
| `onPeerJoin` / `onPeerLeave` | `(handle, cb) => unsubscribe` | Lifecycle events; `cb({ peerId, userId })`. |
| `leaveRoom` | `(handle) => Promise<void>` | Tears down the room and the bridge's bookkeeping. |
| `loadTrystero` | `() => Promise<module>` | The lazily-imported Trystero namespace (memoized). |

Channel `send(data)` accepts any JSON-serializable value. `onReceive(cb)`
invokes `cb(data, { peerId, userId, seq, ts })`.

## Relays

By default the bridge signals over these public Nostr relays (Trystero connects
to several in parallel, so one flaky relay won't break a room):

- `wss://relay.damus.io`
- `wss://nos.lol`
- `wss://relay.nostr.band`

Pass `relayUrls` to `joinRoom` to use your own list.

## Host `p2p` service

Other host plugins can declare `inject: ['p2p']` and then:

- `ctx.p2p.listRooms()` — active rooms synced from browser clients.
- `ctx.p2p.getRoom(roomId)` — one room's metadata, or `null`.
- `ctx.p2p.getInviteConfig({ appId, roomId, password })` — a shareable
  `{ config, snippet }` payload.
- `ctx.p2p.relayUrls` / `ctx.p2p.defaultAppId` — the defaults above.

The browser panel mirrors join/leave into this registry via
`POST /api/p2p-relay.sync`, so `listRooms()` reflects what is actually open.

## Testing tips

- Open the panel in two browsers (or two devices) with the **same** `appId`,
  `roomId`, and `password` to see peers connect. Use the **Copy config** button
  to share the settings.
- Trystero's default identity is persisted per `appId` in IndexedDB, so two
  tabs in the same browser share a `userId` (they still appear as separate
  `peerId`s). Use a private window for a truly independent second peer.

## File layout

```
dsh-plugin-p2p-relay/
├── package.json          # bundle manifest (dsh.bundle + dsh.client)
├── cordis.patch.yml      # inserts the @local/dsh-plugin-p2p-relay row
├── index.js              # Host: p2p service + static/sync routes
├── client.js             # Client: sidebar entry + P2P Relay panel
├── public/
│   └── p2p-bridge.js     # the Trystero bridge ES module
├── icon.svg
├── locale/
│   ├── en.json
│   └── zh.json
└── README.md
```

## Install

```
plugin_manager  action=install_bundle  target=/absolute/path/to/dsh-plugin-p2p-relay
```

Then enable the bundle and reload the Web UI; **P2P Relay** appears in the
left sidebar.