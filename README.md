# DINHDUY/dsh-board-games

Board games

A pnpm workspace of DeepSeek Harness plugin bundles. Every folder under `plugins/` is an independent bundle package: it carries its own `package.json` (declaring `dsh.bundle.patch`), its `cordis.patch.yml`, and its sources.

## Install a plugin with DeepSeek Harness

Each plugin installs from this repository with the repository URL plus a `#path:` subdirectory spec:

1. Open DeepSeek Harness and go to **Plugins** (the Plugin Manager).
2. Choose **Add plugin** and paste the plugin's install spec:

   - **@local/chess-lite** v1.0.0 — `github:DINHDUY/dsh-board-games#path:/plugins/chess-lite`
   - **@local/go** v1.0.0 — `github:DINHDUY/dsh-board-games#path:/plugins/go`
   - **@local/xiangqi** v1.0.0 — `github:DINHDUY/dsh-board-games#path:/plugins/xiangqi`

   The plain repository URL https://github.com/DINHDUY/dsh-board-games lists every plugin; the spec above selects one package inside the workspace.

3. When the install finishes, the plugin's rows are active and it is ready to use.

## Plugins

### @local/chess-lite v1.0.0

- **Directory:** `plugins/chess-lite/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-board-games#path:/plugins/chess-lite`

### @local/go v1.0.0

- **Directory:** `plugins/go/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-board-games#path:/plugins/go`

### @local/xiangqi v1.0.0

- **Directory:** `plugins/xiangqi/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-board-games#path:/plugins/xiangqi`

## Workspace layout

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
  - go/
    - locale/
      - en.json
      - zh.json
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
