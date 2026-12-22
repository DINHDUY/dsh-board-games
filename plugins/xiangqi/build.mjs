// Build the client bundle: esbuild (src/client.ts -> minified IIFE, react
// external) wrapped in the module-loader factory template that the DSH web
// client expects for bundle-path plugins. Edit sources under src/, then run
// `node build.mjs` (or `npm run build`).
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

const result = await build({
  absWorkingDir: root,
  entryPoints: [resolve(root, 'src/client.ts')],
  bundle: true,
  format: 'iife',
  globalName: '__xiangqiClient',
  external: ['react'],
  platform: 'browser',
  target: 'es2020',
  jsx: 'transform',
  write: false,
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
});

const outs = result.outputFiles || [];
// Single entry + no sourcemap => exactly one JS output. (esbuild 0.28 reports
// the virtual path as "<stdout>" here, so don't match on the path.)
const js = outs.length === 1 ? outs[0] : outs.find((f) => f.path.endsWith('.js')) || outs[0];
if (!js || !js.text) {
  console.error('esbuild produced no JS output');
  process.exit(1);
}
const code = js.text;
// NOTE: do not re-indent the esbuild output line-by-line. Its minifier may
// emit real newlines inside template literals (e.g. "\n" shortened to a
// multiline template), and indenting those lines would corrupt the strings.
const out = `// Chinese Chess (Xiangqi) — GENERATED client bundle; do not edit by hand.
// Source: src/ (edit there, then run: node build.mjs).
// Rules engine: @weshell/xiangqi.js (BSD-2-Clause, west-shell/xiangqi.js).
// Cloud AI/eval: ChessDB via the host proxy route; fallback: local alpha-beta.
window.__ModuleLoader__.load({
  id: '@local/xiangqi',
  factory(require) {
${code}
    return __xiangqiClient.surface;
  },
});
`;

writeFileSync(resolve(root, 'client.js'), out);
console.log(`client.js written: ${readFileSync(resolve(root, 'client.js'), 'utf8').length} bytes`);