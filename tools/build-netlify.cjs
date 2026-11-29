// Build an allowlisted public directory; server files and local data never ship.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'output', 'netlify-public');
if (path.dirname(destination) !== path.join(root, 'output')) throw new Error('Invalid output path');
fs.rmSync(destination, { recursive: true, force: true });
fs.mkdirSync(destination, { recursive: true });
const files = ['index.html', 'ride.html', 'account.html', 'remote.html',
  'account-bootstrap.js', 'account-ui.js', 'i18n.js', 'locales.json',
  'controls.css', 'world-atlas.css', 'manifest.webmanifest', 'sw.js', 'version.js'];
for (const file of files) fs.copyFileSync(path.join(root, file), path.join(destination, file));
fs.cpSync(path.join(root, 'assets'), path.join(destination, 'assets'), {recursive: true});
const clientDir = path.join(root, 'firebase');
if (fs.existsSync(clientDir)) {
  fs.mkdirSync(path.join(destination, 'firebase'), {recursive:true});
  for (const file of fs.readdirSync(clientDir)) {
    if (/\.(?:mjs|js)$/.test(file)) fs.copyFileSync(path.join(clientDir, file), path.join(destination, 'firebase', file));
  }
}
console.log('Netlify public files built.');
