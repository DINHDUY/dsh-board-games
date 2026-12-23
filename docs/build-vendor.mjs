// Dev-time script: regenerates docs/vendor/ from npm. Run from the repo root:
//   node docs/build-vendor.mjs
// Outputs are committed; this script exists only for reproducibility.
import { execSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dirname, resolve } from 'node:url';

const DOCS = dirname(new URL(import.meta.url).pathname);
const VENDOR = join(DOCS, 'vendor');
const REACT_VERSION = '18.3.1';
const CORDIS_VERSION = '4.0.0-rc.16';

const scratch = mkdtempSync(join(tmpdir(), 'dsh-vendor-'));
try {
  // React / ReactDOM UMD production builds.
  execSync(
    `npm pack react@${REACT_VERSION} react-dom@${REACT_VERSION} --pack-destination ${scratch}`,
    { stdio: 'inherit', cwd: scratch },
  );
  execSync(
    `tar xzf ${join(scratch, `react-${REACT_VERSION}.tgz`} -C ${scratch} && ` +
      `tar xzf ${join(scratch, `react-dom-${REACT_VERSION}.tgz`} -C ${scratch} --one-top-level=react-dom-pkg --strip-components=1`,
    { stdio: 'inherit', shell: '/bin/bash' },
  );
  cpSync(join(scratch, 'package/umd/react.production.min.js'), join(VENDOR, 'react.js'));
  cpSync(join(scratch, 'react-dom-pkg/umd/react-dom.production.min.js'), join(VENDOR, 'react-dom.js'));

  // Cordis core bundled for the browser (ESM; imports work via <script type="module">).
  execSync(`npm install --no-audit --no-fund cordis@${CORDIS_VERSION} esbuild`, {
    stdio: 'inherit',
    cwd: scratch,
  });
  execSync(
    `npx esbuild ${join(scratch, 'node_modules/cordis/lib/index.js')} --bundle --format=esm --outfile=${join(VENDOR, 'cordis.js')} --log-level=warning`,
    { stdio: 'inherit', cwd: scratch, shell: '/bin/bash' },
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
console.log('vendor rebuilt in', VENDOR);