// Build an allowlisted public directory; server files and local data never ship.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'output', 'netlify-public');
// Route picker gates are a compact projection of the executable virtual courses.
// Reject stale generated gates before packaging anything for public delivery.
require('node:child_process').execFileSync(process.execPath, [path.join(root, 'tools', 'build-simulated-route-climbs.mjs'), '--check'], { stdio: 'inherit' });
// Source-aligned Sella village scenery must exactly regenerate from held public BZ packets.
require('node:child_process').execFileSync(process.execPath, [path.join(root, 'tools', 'build-simulated-sella-valley.mjs'), '--check'], { stdio: 'inherit' });
// Verify the graphics patch remains guarded to the intended direct-frame scope.
require('node:child_process').execFileSync(process.execPath, ['--test', path.join(root,'tools','simulated-france-atmosphere.test.mjs'), path.join(root,'tools','landscape-sky-night.test.mjs')], {stdio:'inherit'});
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
// Beta packages are opt-in public products, not their private survey/QA folders.
// Only reviewed, declared basenames with exact hash/length may ship; no raw dumps.
const crypto = require('node:crypto');
const betaRoot=path.join(root,'assets','beta-route-packages');
const simulatedRoot=path.join(root,'assets','simulated-routes');
const simulatedAllowed=new Set(['index.json','climbs.json','coast.json','sellaronda.json','france.json','NOTICE.md'].map(name=>path.join(simulatedRoot,name)));
const simulatedTest=path.join(root,'assets','simulated-routes.test.mjs');
for(const file of simulatedAllowed)if(!fs.statSync(file).isFile())throw Error('Missing reviewed simulation asset '+path.basename(file));
const betaAllowed=new Set([betaRoot]);
const betaRuntime=Object.freeze({coast:['viewer.mjs'],sellaronda:['viewer.mjs','pordoi-scenery.mjs','bz-scenery.mjs'],france:['viewer.mjs','bounded-source-edge-seam.mjs','bounded-far-source-terrain.mjs','exact-road-footprint-clip.mjs','huez-scene.mjs','scene/huez-church.mjs','scene/huez-dutch-crowd.mjs','croix/summit-monument.mjs','sella/sella-roof-facets.mjs']});
for(const [id,modules] of Object.entries(betaRuntime)){
 const dir=path.join(betaRoot,id),manifestPath=path.join(dir,'manifest.json');
 if(!fs.existsSync(manifestPath))continue;
 const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 if(manifest.schema!=='vride.route-beta-preview.v1'||manifest.packageId!==id||!['trainer','saveRide','worldConnection','fullRoute'].every(k=>manifest.gates?.[k]===false)||!Array.isArray(manifest.previews))throw Error('Unsafe beta manifest '+id);
 betaAllowed.add(dir);betaAllowed.add(manifestPath);
 for(const mod of modules){const p=path.join(dir,mod);if(fs.existsSync(p)){betaAllowed.add(p);for(let parent=path.dirname(p);parent!==dir;parent=path.dirname(parent))betaAllowed.add(parent);}else if(manifest.previews.length)throw Error('Missing reviewed beta viewer module '+id+'/'+mod);}
 const items=[];for(const preview of manifest.previews){if(!Array.isArray(preview.assets)||preview.assets.reduce((n,a)=>n+a.byteLength,0)>8*1024*1024)throw Error('Oversize beta preview '+id);items.push(...preview.assets);}
 if(manifest.sourceOfferArtifact)items.push(manifest.sourceOfferArtifact);
 for(const asset of items){if(!/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:json|f32|bin|webp|jpg|jpeg|png|glb|gz)$/i.test(asset.url))throw Error('Unsafe beta asset/path');const p=path.join(dir,asset.url),bytes=fs.readFileSync(p);if(bytes.byteLength!==asset.byteLength||bytes.byteLength>8*1024*1024||crypto.createHash('sha256').update(bytes).digest('hex')!==asset.sha256.toLowerCase())throw Error('Beta asset integrity '+id+'/'+asset.url);betaAllowed.add(p);}
}
fs.cpSync(path.join(root, 'assets'), path.join(destination, 'assets'), {
  recursive: true, filter: source => !privateRoutes.has(source) && source!==simulatedTest
    && (!source.startsWith(betaRoot+path.sep)||betaAllowed.has(source))
    && (!source.startsWith(simulatedRoot+path.sep)||simulatedAllowed.has(source))
});
const clientDir = path.join(root, 'firebase');
if (fs.existsSync(clientDir)) {
  fs.mkdirSync(path.join(destination, 'firebase'), {recursive:true});
  for (const file of fs.readdirSync(clientDir)) {
    if (/\.(?:mjs|js)$/.test(file)) fs.copyFileSync(path.join(clientDir, file), path.join(destination, 'firebase', file));
  }
}
console.log('Netlify public files built.');
