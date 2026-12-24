# DINHDUY/dsh-board-games

Board games

A pnpm workspace of DeepSeek Harness plugin bundles. Every folder under `plugins/` is an independent bundle package: it carries its own `package.json` (declaring `dsh.bundle.patch`), its `cordis.patch.yml`, and its sources.

## Install a plugin with DeepSeek Harness

Each plugin installs from this repository with the repository URL plus a `#path:` subdirectory spec:

1. Open DeepSeek Harness and go to **Plugins** (the Plugin Manager).
2. Choose **Add plugin** and paste the plugin's install spec:

   - **@local/dsh-plugin-p2p-relay** v1.0.0 — `github:DINHDUY/dsh-board-games#path:/tools/dsh-plugin-p2p-relay`

   The plain repository URL https://github.com/DINHDUY/dsh-board-games lists every plugin; the spec above selects one package inside the workspace.

3. When the install finishes, the plugin's rows are active and it is ready to use.

## Plugins

### @local/dsh-plugin-p2p-relay v1.0.0

Zero-server, client-to-client WebRTC message exchange powered by Trystero (Nostr relays): a host p2p service, a window.dshP2P browser bridge, and a P2P Relay diagnostics/lobby panel.

- **Directory:** `tools/dsh-plugin-p2p-relay/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-board-games#path:/tools/dsh-plugin-p2p-relay`

## Workspace layout

- tools/
  - dsh-plugin-p2p-relay/
    - locale/
      - en.json
      - zh.json
    - public/
      - p2p-bridge.js
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
    - README.md
- .gitignore
- LICENSE
- pnpm-workspace.yaml
- README.md

## Working on this workspace

The repository is an official pnpm workspace: run `pnpm install` at the root to link every `plugins/*` and `tools/*` package, and `pnpm -C <workspace>/<name> …` to work on one bundle.

## License

Released under the MIT.

---

Published with the DeepSeek Harness **plugin-publisher-v2** plugin.
