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
// Survey QA data is confined to the loopback test app, never the public build.
const privateRoutes = new Set([
  ...['pordoi','hoek-f1','bourg','telegraphe','croix'].map(id=>path.join(root,'assets',id)),
  path.join(root,'assets','france-native-qa'),
  path.join(root,'assets','sella-native-qa'),
  path.join(root,'assets','sella-climb-source-study'),
  path.join(root,'assets','osm-regions'), // private regional routing QA, pending ODbL source offer
  ...['outdoor-offline-region-panel.mjs','osm-broad-region.mjs','osm-adjacent-region.mjs','outdoor-ahn-ground-profile.mjs','outdoor-regional-forecast.mjs','osm-target-roundtrips.mjs','outdoor-local-route-store.mjs','offline-region-map.mjs'].map(id=>path.join(root,'assets',id)), // private OSM feature code stays out too; user GPX module independent
  path.join(root,'assets','sella'),
  ...['colfosco-forest.mjs','colfosco-forest-types.json','colfosco-forest.test.mjs'].map(id=>path.join(root,'assets','gardena',id)),
  ...['gardena-terrace-material-study.mjs','gardena-terrace-material-study.test.mjs'].map(id=>path.join(root,'assets','gardena',id)),
  ...['gardena-dtm-2p5m-5000.f32','gardena-dtm-2p5m-5000.json','gardena-fine-terrain-study.mjs','gardena-fine-terrain-study.test.mjs','gardena-dtm-2p5m-2500.f32','gardena-dtm-2p5m-3500.f32','gardena-dtm-2p5m-6500.f32','gardena-dtm-2p5m-9500.f32','gardena-fine-terrain-stream.mjs','gardena-fine-tiles-2p5m.json'].map(id=>path.join(root,'assets','gardena',id))
]);
fs.cpSync(path.join(root, 'assets'), path.join(destination, 'assets'), {
  recursive: true, filter: source => !privateRoutes.has(source)
});
const clientDir = path.join(root, 'firebase');
if (fs.existsSync(clientDir)) {
  fs.mkdirSync(path.join(destination, 'firebase'), {recursive:true});
  for (const file of fs.readdirSync(clientDir)) {
    if (/\.(?:mjs|js)$/.test(file)) fs.copyFileSync(path.join(clientDir, file), path.join(destination, 'firebase', file));
  }
}
console.log('Netlify public files built.');
