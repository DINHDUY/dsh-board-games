// Dev-time sync: copies the browser halves of each plugin bundle into the
// docs/ Pages tree VERBATIM (byte-identical, no transforms) and records
// sha256 checksums in docs/plugins/manifest.json.
//
//   node docs/sync.mjs           # copy + refresh manifest
//   node docs/sync.mjs --check   # verify committed copies match plugins/ (exit 1 on drift)
//
// The destination layout preserves the document-relative paths the plugin
// clients resolve at runtime, e.g. chess-lite's Stockfish worker is looked up
// at `plugins/@local/chess-lite/public/stockfish/...` relative to the page.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(DOCS, '..');
const SRC = join(ROOT, 'plugins');
const DEST = join(DOCS, 'plugins');

// Each entry: destination directory (relative to docs/) ← source package dir,
// plus the files mirrored from it.
const BUNDLES = [
  {
    dir: 'plugins/@local/chess-lite',
    from: join(SRC, 'chess-lite'),
    paths: ['client.js', 'icon.svg', 'public'],
  },
  {
    dir: 'plugins/xiangqi',
    from: join(SRC, 'xiangqi'),
    paths: ['client.js', 'icon.svg'],
  },
];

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

const check = process.argv.includes('--check');
const manifestPath = join(DEST, 'manifest.json');
const previous = (() => {
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return { files: {} };
  }
})();

const files = {}; // relPath (from docs/) → { source, sha256, bytes }
let drifted = [];

for (const bundle of BUNDLES) {
  for (const rel of bundle.paths) {
    const source = join(bundle.from, rel);
    const target = join(DOCS, bundle.dir, rel);
    if (!statSync(source).isDirectory()) {
      const want = sha256(source);
      const have = (() => {
        try {
          return sha256(target);
        } catch {
          return undefined;
        }
      })();
      const key = relative(DOCS, target);
      files[key] = { source: relative(ROOT, source), sha256: want, bytes: statSync(source).size };
      if (have !== want) {
        if (check) {
          drifted.push(key);
        } else {
          mkdirSync(dirname(target), { recursive: true });
          cpSync(source, target);
          console.log('copied', relative(ROOT, source), '→', key);
        }
      } else if (!check) {
        console.log('up to date', key);
      }
    } else {
      for (const file of listFiles(source)) {
        const relTarget = join(target, relative(source, file));
        const want = sha256(file);
        const have = (() => {
          try {
            return sha256(relTarget);
          } catch {
            return undefined;
          }
        })();
        const key = relative(DOCS, relTarget);
        files[key] = { source: relative(ROOT, file), sha256: want, bytes: statSync(file).size };
        if (have !== want) {
          if (check) {
            drifted.push(key);
          } else {
            mkdirSync(dirname(relTarget), { recursive: true });
            cpSync(file, relTarget);
            console.log('copied', relative(ROOT, file), '→', key);
          }
        } else if (!check) {
          console.log('up to date', key);
        }
      }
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
  writeFileSync(manifestPath, JSON.stringify({ generatedBy: 'docs/sync.mjs', files }, null, 2) + '\n');
  console.log('wrote', relative(ROOT, manifestPath));
}