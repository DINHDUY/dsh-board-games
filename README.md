# DINHDUY/dsh-board-games

Board games

A pnpm workspace of DeepSeek Harness plugin bundles. Every folder under `plugins/` is an independent bundle package: it carries its own `package.json` (declaring `dsh.bundle.patch`), its `cordis.patch.yml`, and its sources.

## Install a plugin with DeepSeek Harness

Each plugin installs from this repository with the repository URL plus a `#path:` subdirectory spec:

1. Open DeepSeek Harness and go to **Plugins** (the Plugin Manager).
2. Choose **Add plugin** and paste the plugin's install spec:

   - **@local/chess-lite** v1.0.0 — `github:DINHDUY/dsh-board-games#path:/plugins/chess-lite`
   - **@local/xiangqi** v1.0.0 — `github:DINHDUY/dsh-board-games#path:/plugins/xiangqi`

   The plain repository URL https://github.com/DINHDUY/dsh-board-games lists every plugin; the spec above selects one package inside the workspace.

3. When the install finishes, the plugin's rows are active and it is ready to use.

## Plugins

### @local/chess-lite v1.0.0

- **Directory:** `plugins/chess-lite/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-board-games#path:/plugins/chess-lite`

### @local/xiangqi v1.0.0

- **Directory:** `plugins/xiangqi/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-board-games#path:/plugins/xiangqi`

## Play in the browser

The repository publishes a fully static GitHub Pages host at
<https://dinhduy.github.io/dsh-board-games/> that runs every game in the
browser — no install, no backend. The host lives entirely under `docs/` and is
built on the Cordis plugin framework: it recreates the browser slice of the
Harness web-panel contract (module loader, `slots` + `locale` services) on a
real Cordis context and loads the verbatim `client.js` bundle of every plugin.

Host maintenance scripts (dev-time only, outputs committed):

- `node docs/sync.mjs` — mirrors the browser halves of `plugins/*` (client
  bundle, icon, `public/` assets) byte-for-byte into `docs/plugins/`, with a
  sha256 manifest. Plugin sources are never modified.
- `node docs/sync.mjs --check` — fails on drift between `plugins/` and the
  committed copies.
- `node docs/build-vendor.mjs` — regenerates `docs/vendor/` (React, ReactDOM,
  Cordis) from npm.

Notes for the static host:

- chess-lite's Stockfish WASM engine loads from the mirrored
  `docs/plugins/@local/chess-lite/public/…` path the client resolves against
  the document base.
- xiangqi's ChessDB cloud engine needs the plugin's host-side proxy route,
  which does not exist on a static site; the client falls back to its bundled
  local engine (or pick "Local engine" explicitly), exactly like the headless
  host.

## Workspace layout

- docs/
  - app/
    - loader.js
    - main.js
    - styles.css
  - vendor/
    - cordis.js
    - react-dom.js
    - react.js
  - plugins/
    - @local/chess-lite/
      - public/
        - stockfish/
          - stockfish-19-lite-single.js
          - stockfish-19-lite-single.wasm
      - client.js
      - icon.svg
    - xiangqi/
      - client.js
      - icon.svg
    - manifest.json
  - build-vendor.mjs
  - index.html
  - sync.mjs
- plugins/
  - chess-lite/
    - locale/
      - en.json
      - zh.json
    - public/
      - stockfish/
        - stockfish-19-lite-single.js
        - stockfish-19-lite-single.wasm
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - xiangqi/
    - locale/
      - en.json
      - zh.json
    - build.mjs
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
    - tsconfig.json
- .gitignore
- LICENSE
- pnpm-workspace.yaml
- README.md

## Working on this workspace

The repository is an official pnpm workspace: run `pnpm install` at the root to link every `plugins/*` package, and `pnpm -C plugins/<name> …` to work on one bundle.

## License

Released under the MIT.

---

Published with the DeepSeek Harness **plugin-publisher-v2** plugin.
