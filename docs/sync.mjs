// Dev-time and CI sync: discovers every plugin bundle under plugins/, copies
// its browser half VERBATIM (byte-identical, no transforms) into the docs/
// Pages tree, and writes:
//
//   - docs/plugins/list.json         — bundle list consumed by the page host
//                                      (id + script/icon paths),
//   - docs/plugins/manifest.json     — sha256 of every mirrored file.
//
//   node docs/sync.mjs           # discover + mirror + write list/manifest
//   node docs/sync.mjs --check   # verify committed/local copies match (exit 1 on drift)
//
// A directory under plugins/ is a publishable bundle when it has a
// package.json whose client.js exists and contains the browser-half marker
// `__ModuleLoader__.load`. Host-only halves that register no client bundle
// are skipped (their contributions are replaced by the Pages host anyway or
// gracefully degrade, e.g. xiangqi's ChessDB proxy route).
//
// The destination layout preserves the document-relative paths the plugin
// clients resolve at runtime, e.g. chess-lite's Stockfish worker is looked up
// at `plugins/@local/chess-lite/public/stockfish/...` relative to the page.
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(DOCS, '..');
const SRC = join(ROOT, 'plugins');
const DEST = join(DOCS, 'plugins');

const BROWSER_HALF_MARKER = '__ModuleLoader__.load';
const OPTIONAL_ASSETS = ['icon.svg', 'public'];

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

// ---- Discovery -----------------------------------------------------------

function discover() {
  const bundles = [];
  for (const dir of readdirSync(SRC, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const from = join(SRC, dir.name);
    const pkgPath = join(from, 'package.json');
    const clientPath = join(from, 'client.js');
    if (!existsSync(pkgPath) || !existsSync(clientPath)) {
      console.log('skip', dir.name, '(no package.json/client.js)');
      continue;
    }
    if (!readFileSync(clientPath, 'utf8').includes(BROWSER_HALF_MARKER)) {
      console.log('skip', dir.name, '(client.js has no browser-half marker)');
      continue;
    }
    let name;
    try {
      name = JSON.parse(readFileSync(pkgPath, 'utf8')).name;
    } catch (err) {
      console.log('skip', dir.name, `(unreadable package.json: ${err.message})`);
      continue;
    }
    if (!name) {
      console.log('skip', dir.name, '(package.json has no name)');
      continue;
    }
    bundles.push({
      from,
      name,
      destDir: join(DEST, name),
      paths: ['client.js', ...OPTIONAL_ASSETS.filter((p) => existsSync(join(from, p)))],
    });
  }
  return bundles;
}

// ---- Mirror ----------------------------------------------------------------

const check = process.argv.includes('--check');
const bundles = discover();
if (!bundles.length) {
  console.error('no publishable bundles found under plugins/');
  process.exit(1);
}

const files = {}; // relPath (from docs/) → { source, sha256, bytes }
const list = []; // plugins/list.json entries
const drifted = [];

function record(sourceFile, targetFile) {
  const key = relative(DOCS, targetFile);
  const want = sha256(sourceFile);
  files[key] = { source: relative(ROOT, sourceFile), sha256: want, bytes: statSync(sourceFile).size };
  const have = (() => {
    try {
      return sha256(targetFile);
    } catch {
      return undefined;
    }
  })();
  if (have === want) {
    if (!check) console.log('up to date', key);
    return;
  }
  if (check) {
    drifted.push(key);
    return;
  }
  mkdirSync(dirname(targetFile), { recursive: true });
  cpSync(sourceFile, targetFile);
  console.log('copied', relative(ROOT, sourceFile), '→', key);
}

for (const bundle of bundles) {
  const entry = { id: bundle.name, client: `plugins/${bundle.name}/client.js` };
  if (existsSync(join(bundle.from, 'icon.svg'))) {
    entry.icon = `plugins/${bundle.name}/icon.svg`;
  }
  list.push(entry);
  for (const rel of bundle.paths) {
    const source = join(bundle.from, rel);
    const target = join(bundle.destDir, rel);
    if (statSync(source).isDirectory()) {
      for (const file of listFiles(source)) {
        record(file, join(target, relative(source, file)));
      }
    } else {
      record(source, target);
    }
  }
}

if (check) {
  if (drifted.length) {
    console.error('docs/ plugin copies are out of sync with plugins/:');
    for (const f of drifted) console.error('  ' + f);
    process.exit(1);
  }
  console.log('docs/ plugin copies match plugins/');
} else {
  // Drop stale mirrors of bundles that no longer exist, then write metadata.
  const keepDirs = new Set(bundles.map((b) => relative(DOCS, b.destDir)));
  if (existsSync(DEST)) {
    for (const entry of readdirSync(DEST, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const full = join(DEST, entry.name);
      if (!keepDirs.has(relative(DOCS, full)) && existsSync(join(full, 'client.js'))) {
        rmSync(full, { recursive: true, force: true });
        console.log('pruned stale mirror', relative(ROOT, full));
      }
    }
  }
  writeFileSync(join(DEST, 'list.json'), JSON.stringify(list, null, 2) + '\n');
  writeFileSync(
    join(DEST, 'manifest.json'),
    JSON.stringify({ generatedBy: 'docs/sync.mjs', files }, null, 2) + '\n',
  );
  console.log('wrote', relative(ROOT, join(DEST, 'list.json')));
  console.log('wrote', relative(ROOT, join(DEST, 'manifest.json')));
}