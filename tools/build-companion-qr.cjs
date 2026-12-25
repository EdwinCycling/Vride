// Regenerate after npm ci and npm ci --prefix netlify/functions.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'assets', 'vendor', 'qrcode');
const bundle = esbuild.buildSync({
  absWorkingDir: root, entryPoints: ['tools/companion-qr-entry.mjs'], bundle: true,
  platform: 'browser', format: 'esm', target: 'es2020', minify: true, legalComments: 'none',
  banner: { js: '/*! qrcode 1.5.4 and dijkstrajs 1.0.3, MIT. See LICENSE.txt. */' }, write: false
}).outputFiles[0].text;
const license = [
  ['qrcode 1.5.4', 'qrcode/license'], ['dijkstrajs 1.0.3', 'dijkstrajs/LICENSE.md']
].map(([name, file]) => `${name}\n\n${fs.readFileSync(path.join(root, 'netlify/functions/node_modules', file), 'utf8')}`).join('\n\n');
for (const [file, contents] of [['qr-code.mjs', bundle], ['LICENSE.txt', license]]) {
  const destination = path.join(output, file);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(destination) || fs.readFileSync(destination, 'utf8') !== contents) throw new Error(`Regenerate ${file}.`);
  } else {
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(destination, contents);
  }
}
