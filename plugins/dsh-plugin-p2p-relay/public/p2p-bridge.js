/**
 * dsh-plugin-p2p-relay — browser P2P bridge.
 *
 * A standalone ES module that wires Trystero (WebRTC data channels over
 * public Nostr relays) into a small, reusable messaging API. It is loaded by
 * the plugin's Client half and also exposed on `window.dshP2P` so any other
 * UI plugin can import it or call it globally without bundling Trystero.
 *
 * Trystero itself is pulled in lazily over ESM (https://esm.run/trystero, an
 * alias of @trystero-p2p/nostr) the first time a room is joined, so the bridge
 * stays tiny and the heavy WebRTC/relay code only loads when it is needed.
 *
 * Typical usage:
 *
 *   const room = await dshP2P.joinRoom({ appId, roomId, password });
 *   const channel = dshP2p.createChannel(room, 'moves');
 *   channel.onReceive((move, meta) => apply(move, meta));
 *   channel.send({ type: 'place', row: 3, col: 7 });
 *   ...
 *   await dshP2P.leaveRoom(room);
 */

/** Semantic version of this bridge, surfaced for diagnostics. */
export const VERSION = '1.0.0';

/**
 * Reliable public Nostr relays used for signaling when the caller does not
 * supply their own list. Trystero connects to several of them in parallel and
 * only needs a quorum, so a single flaky relay will not break a room.
 */
export const RELAY_URLS = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.nostr.band',
];

/**
 * Default Trystero ESM sources. `trystero` is a published alias of
 * `@trystero-p2p/nostr`; both are tried in order so a CDN hiccup on one does
 * not prevent the bridge from loading.
 */
const TRYSTERO_SOURCES = [
  'https://esm.run/trystero',
  'https://esm.run/@trystero-p2p/nostr',
];

/**
 * Namespaced default appId so relay rooms never collide with other apps that
 * happen to use the same roomId on shared public relays. Callers should pass
 * their own appId (for example a reverse-Dns or site-scoped name) in
 * production; the default exists only so a bare joinRoom() still works.
 */
export const DEFAULT_APP_ID = 'dsh-p2p-relay.local';

/**
 * Hard cap for a channel namespace. Trystero itself allows 1-32 UTF-8 bytes,
 * but this bridge keeps namespaces short (<= 12 bytes) per the plugin
 * contract, which also leaves room for a small suffix scheme later.
 */
export const MAX_NAMESPACE_BYTES = 12;

/** How long to wait for the local identity before giving up on selfId. */
const SELF_ID_TIMEOUT_MS = 15000;

// --- Trystero lazy loading -------------------------------------------------

let trysteroModule = null;
let trysteroLoadPromise = null;

/**
 * Lazily import Trystero (Nostr strategy) over ESM. The result is memoized so
 * repeated joinRoom() calls reuse a single module instance. On failure the
 * memo is cleared so a later call can retry (for example after the network
 * recovers).
 *
 * @returns {Promise<object>} the Trystero module namespace object
 */
export function loadTrystero() {
  if (trysteroModule) return Promise.resolve(trysteroModule);
  if (trysteroLoadPromise) return trysteroLoadPromise;
  trysteroLoadPromise = (async () => {
    let lastError = null;
    for (const source of TRYSTERO_SOURCES) {
      try {
        const mod = await import(source);
        if (mod && typeof mod.joinRoom === 'function') {
          trysteroModule = mod;
          return mod;
        }
        lastError = new Error(`${source} did not export joinRoom`);
      } catch (error) {
        lastError = error;
      }
    }
    // Allow a future retry after a transient failure.
    trysteroLoadPromise = null;
    throw lastError ?? new Error('unable to load Trystero');
  })();
  return trysteroLoadPromise;
}

// --- helpers ----------------------------------------------------------------

const textEncoder =
  typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

/** UTF-8 byte length of a string (falls back to code-unit length). */
function byteLength(text) {
  const str = String(text ?? '');
  return textEncoder ? textEncoder.encode(str).length : str.length;
}

/** Reject a promise if it has not settled within `ms`. */
function withTimeout(promise, ms, label) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`timed out waiting for ${label}`)),
      ms,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Per-room internal state, keyed by the room handle object.
const roomStates = new WeakMap();

function stateFor(handle) {
  let state = roomStates.get(handle);
  if (!state) {
    state = { seq: 0, channels: new Map(), unsubscribers: [] };
    roomStates.set(handle, state);
  }
  return state;
}

function requireRoom(handle, method) {
  if (!handle || typeof handle !== 'object' || !handle.room) {
    throw new Error(`${method}: a room handle returned by joinRoom is required`);
  }
  return handle;
}

// --- public API -------------------------------------------------------------

/**
 * Join or create a Trystero room over the Nostr relay network.
 *
 * The call resolves as soon as the room object exists; the local identity
 * (peerId/userId) is populated asynchronously and surfaced on
 * `handle.selfPromise` plus `handle.selfId`/`handle.userId` once ready.
 *
 * @param {object} [options]
 * @param {string} [options.appId] namespaced application id (defaults to {@link DEFAULT_APP_ID})
 * @param {string} options.roomId room name to join or create
 * @param {string} [options.password] shared room password
 * @param {string[]} [options.relayUrls] custom Nostr relay list (defaults to {@link RELAY_URLS})
 * @param {number} [options.maxUsers] room capacity hint
 * @param {'local'|'none'} [options.identity] identity persistence strategy
 * @returns {Promise<object>} a room handle
 */
export async function joinRoom(options = {}) {
  const { appId, roomId, password, relayUrls, maxUsers, identity } = options;
  if (typeof roomId !== 'string' || roomId.trim() === '') {
    throw new Error('joinRoom: roomId is required');
  }
  const finalAppId =
    typeof appId === 'string' && appId.trim() !== ''
      ? appId.trim()
      : DEFAULT_APP_ID;

  const trystero = await loadTrystero();

  const config = {
    appId: finalAppId,
    relayConfig: {
      urls:
        Array.isArray(relayUrls) && relayUrls.length > 0
          ? relayUrls.slice()
          : RELAY_URLS.slice(),
      // A relay warning dialog would be noise for a background bridge.
      warnOnRelayFailure: false,
    },
  };
  if (typeof password === 'string' && password !== '') {
    config.password = password;
  }
  if (Number.isFinite(maxUsers) && maxUsers > 0) {
    config.maxUsers = maxUsers;
  }
  if (identity === 'local' || identity === 'none') {
    config.identity = identity;
  }

  const room = trystero.joinRoom(config, roomId.trim());

  const handle = {
    appId: finalAppId,
    roomId: roomId.trim(),
    password: typeof password === 'string' && password !== '' ? password : null,
    relayUrls: config.relayConfig.urls.slice(),
    room,
    selfId: null,
    userId: null,
    ready: false,
    error: null,
    selfPromise: null,
  };
  stateFor(handle);

  // Populate the local identity once the room is ready. Never block the join
  // on this: a slow or unreachable relay set should not hang the caller.
  handle.selfPromise = withTimeout(room.getSelf(), SELF_ID_TIMEOUT_MS, 'self id')
    .then((self) => {
      handle.selfId = self?.peerId ?? null;
      handle.userId = self?.userId ?? null;
      handle.ready = true;
      return self;
    })
    .catch((error) => {
      handle.error = error;
      return null;
    });

  return handle;
}

/**
 * Create a message channel on a joined room. Each channel maps to a Trystero
 * message action scoped to a short namespace.
 *
 * @param {object} handle room handle returned by {@link joinRoom}
 * @param {string} namespace channel name, 1-12 UTF-8 bytes
 * @param {object} [options]
 * @param {boolean} [options.sequencing=true] wrap payloads with a monotonic
 *   sequence number and a send timestamp so receivers can order/dedupe
 * @returns {{
 *   namespace: string,
 *   send: (data: any) => Promise<void>,
 *   onReceive: (callback: (data: any, meta: object) => void) => () => void,
 *   close: () => void,
 * }} the channel
 */
export function createChannel(handle, namespace, options = {}) {
  requireRoom(handle, 'createChannel');
  const ns = String(namespace ?? '');
  const len = byteLength(ns);
  if (len < 1 || len > MAX_NAMESPACE_BYTES) {
    throw new Error(
      `createChannel: namespace must be 1-${MAX_NAMESPACE_BYTES} UTF-8 bytes (got ${len})`,
    );
  }
  const state = stateFor(handle);
  if (state.channels.has(ns)) {
    throw new Error(`createChannel: namespace "${ns}" already exists on this room`);
  }

  const action = handle.room.makeAction(ns);
  const sequencing = options.sequencing !== false;

  const channel = {
    namespace: ns,

    /**
     * Send a JSON-serializable payload to every peer in the room. Resolves
     * once the message has been handed to the data channel.
     *
     * @param {any} data JSON-serializable value
     */
    send(data) {
      let envelope = data;
      if (sequencing) {
        envelope = {
          __dsh: 1,
          seq: ++state.seq,
          ts: Date.now(),
          data,
        };
      }
      return action.send(envelope);
    },

    /**
     * Subscribe to incoming messages on this channel. The callback receives
     * the decoded payload plus metadata about the sender and sequencing.
     *
     * @param {(data: any, meta: {peerId: string|null, userId: string|null, seq: number|null, ts: number|null}) => void} callback
     * @returns {() => void} unsubscribe function
     */
    onReceive(callback) {
      if (typeof callback !== 'function') {
        throw new Error('createChannel: onReceive requires a callback');
      }
      const unsubscribe = action.onMessage((payload, context) => {
        let data = payload;
        let seq = null;
        let ts = null;
        if (
          payload !== null &&
          typeof payload === 'object' &&
          payload.__dsh === 1 &&
          'data' in payload &&
          'seq' in payload &&
          'ts' in payload
        ) {
          data = payload.data;
          seq = typeof payload.seq === 'number' ? payload.seq : null;
          ts = typeof payload.ts === 'number' ? payload.ts : null;
        }
        callback(data, {
          peerId: context && context.peerId != null ? context.peerId : null,
          userId: context && context.userId != null ? context.userId : null,
          seq,
          ts,
        });
      });
      state.unsubscribers.push(unsubscribe);
      return unsubscribe;
    },

    /**
     * Detach the channel from its room state. Trystero actions do not expose a
     * per-action dispose, so this only drops the bridge's bookkeeping; the
     * underlying listeners live until the room is left.
     */
    close() {
      state.channels.delete(ns);
    },
  };

  state.channels.set(ns, channel);
  return channel;
}

/**
 * List the peers currently connected to a room, together with the local
 * identity.
 *
 * @param {object} handle room handle
 * @returns {{ selfId: string|null, peerIds: string[], peers: Record<string, object> }}
 */
export function getPeers(handle) {
  requireRoom(handle, 'getPeers');
  let peers = {};
  try {
    peers = handle.room.getPeers() ?? {};
  } catch {
    // The room may not be fully ready yet; return an empty peer set.
    peers = {};
  }
  return {
    selfId: handle.selfId,
    peerIds: Object.keys(peers),
    peers,
  };
}

/**
 * Subscribe to peer-join events on a room.
 *
 * @param {object} handle room handle
 * @param {(info: {peerId: string|null, userId: string|null}) => void} callback
 * @returns {() => void} unsubscribe function
 */
export function onPeerJoin(handle, callback) {
  requireRoom(handle, 'onPeerJoin');
  if (typeof callback !== 'function') {
    throw new Error('onPeerJoin: a callback is required');
  }
  const unsubscribe = handle.room.onPeerJoin((context) => {
    callback({
      peerId: context && context.peerId != null ? context.peerId : null,
      userId: context && context.userId != null ? context.userId : null,
    });
  });
  stateFor(handle).unsubscribers.push(unsubscribe);
  return unsubscribe;
}

/**
 * Subscribe to peer-leave events on a room.
 *
 * @param {object} handle room handle
 * @param {(info: {peerId: string|null, userId: string|null}) => void} callback
 * @returns {() => void} unsubscribe function
 */
export function onPeerLeave(handle, callback) {
  requireRoom(handle, 'onPeerLeave');
  if (typeof callback !== 'function') {
    throw new Error('onPeerLeave: a callback is required');
  }
  const unsubscribe = handle.room.onPeerLeave((context) => {
    callback({
      peerId: context && context.peerId != null ? context.peerId : null,
      userId: context && context.userId != null ? context.userId : null,
    });
  });
  stateFor(handle).unsubscribers.push(unsubscribe);
  return unsubscribe;
}

/**
 * Leave a room and release the bridge's bookkeeping for it.
 *
 * @param {object} handle room handle
 * @returns {Promise<void>}
 */
export async function leaveRoom(handle) {
  if (!handle || typeof handle !== 'object' || !handle.room) return;
  const state = roomStates.get(handle);
  if (state) {
    for (const unsubscribe of state.unsubscribers) {
      try {
        unsubscribe();
      } catch {
        // An unsubscribe may already be gone; nothing else to do.
      }
    }
    state.unsubscribers.length = 0;
    state.channels.clear();
  }
  handle.selfId = null;
  handle.userId = null;
  handle.ready = false;
  handle.selfPromise = null;
  await handle.room.leave();
}

// --- global exposure --------------------------------------------------------

/** The full bridge API object, also available as `window.dshP2P`. */
export const dshP2P = {
  version: VERSION,
  relayUrls: RELAY_URLS,
  defaultAppId: DEFAULT_APP_ID,
  maxNamespaceBytes: MAX_NAMESPACE_BYTES,
  loadTrystero,
  joinRoom,
  createChannel,
  getPeers,
  onPeerJoin,
  onPeerLeave,
  leaveRoom,
};

// Attach to the global object idempotently so repeated imports (or a host that
// re-evaluates the module) never clobber an existing reference other plugins
// may already hold.
if (typeof window !== 'undefined') {
  window.dshP2P = Object.assign(window.dshP2P ?? {}, dshP2P);
}

export default dshP2P;