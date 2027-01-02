// Build an allowlisted public directory; server files and local data never ship.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'output', 'netlify-public');
// Only verified source-attributed native runtimes may ship.
for(const [tool,args] of [['albula/verify_runtime.mjs',[]],['albula/manifest.mjs',['--check']],['albula/build_rail_network.mjs',['--check']],['landscape-objects/verify.mjs',[]],['landscape-objects/manifest.mjs',['--check']]])require('node:child_process').execFileSync(process.execPath,[path.join(root,'tools',tool),...args],{stdio:'inherit'});
require('node:child_process').execFileSync(process.execPath, [path.join(root, 'tools', 'ventoux', 'verify_runtime.mjs')], {stdio:'inherit'});
require('node:child_process').execFileSync(process.execPath, [path.join(root,'tools','verify-windy-bay-public.mjs')], {stdio:'inherit'});
const windyBayRoot=path.join(root,'assets','windy-bay-owned');
const windyBayAsset=fs.readFileSync(path.join(root,'assets','windy-bay-mode.mjs'),'utf8').match(/path:'\.\/windy-bay-owned\/(windy-bay-source-[0-9a-f]{20}\.json)'/)?.[1];
if(!windyBayAsset)throw Error('Missing reviewed Windy Bay source');
// Route picker gates are a compact projection of the executable virtual courses.
// Reject stale generated gates before packaging anything for public delivery.
require('node:child_process').execFileSync(process.execPath, [path.join(root, 'tools', 'build-simulated-route-climbs.mjs'), '--check'], { stdio: 'inherit' });
// The eight modeled France route profiles and unchanged climb identities must match the executable source model.
require('node:child_process').execFileSync(process.execPath, [path.join(root, 'tools', 'build-d1091-route-metadata-review.mjs'), '--check'], { stdio: 'inherit' });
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
const limburgPublic=require('./limburg-matrix/public-assets.cjs');
const privateRoutes = new Set([
  ...['pordoi','hoek-f1','bourg','telegraphe','croix'].map(id=>path.join(root,'assets',id)),
  path.join(root,'assets','france-native-qa'),
  path.join(root,'assets','sella-native-qa'),
  path.join(root,'assets','sella-climb-source-study'),
  ...['siena-beta-demo-viewer.mjs','strade-bianche-review-bundle.mjs','strade-bianche-review-runtime.mjs','strade-bianche-review-scene.mjs','strade-bianche-lidar.mjs','strade-bianche-model-sites.mjs','strade-bianche-native-models.mjs','strade-bianche-plants.mjs','strade-bianche-dogs.mjs','strade-bianche-effects.mjs','strade-siena-mapped-review.mjs'].map(n=>path.join(root,'assets',n)), // old historical/preview QA, not native Tuscany runtime

  path.join(root,'assets','ventoux-study'), // research and tests stay outside the public build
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
const sienaPublic=require('./siena-public-assets.cjs');
sienaPublic.verify(root);
const betaRoot=path.join(root,'assets','beta-route-packages');
const simulatedRoot=path.join(root,'assets','simulated-routes');
const simulatedAllowed=new Set(['index.json','climbs.json','coast.json','sellaronda.json','france.json','d1091-metadata.json','NOTICE.md'].map(name=>path.join(simulatedRoot,name)));
const d1091Public=new Set(['d1091-corridor-review-source.json','d1091-corridor-review.mjs','d1091-corridor-stage2.mjs','d1091-forest-source.json','d1091-stage2-terrain-source.json','d1091-route-metadata.mjs','d1091-public-manifest.json'].map(name=>path.join(root,'assets',name)));d1091Public.add(path.join(simulatedRoot,'d1091-metadata.json'));
const d1091Manifest=JSON.parse(fs.readFileSync(path.join(root,'assets','d1091-public-manifest.json'),'utf8'));
const requiredD1091Sources=['d1091-corridor-review-source.json','d1091-stage2-terrain-source.json','d1091-forest-source.json','simulated-routes/d1091-metadata.json'];
if(d1091Manifest.schema!=='vride.d1091-public-source.v1'||d1091Manifest.assets.length!==requiredD1091Sources.length||new Set(d1091Manifest.assets.map(a=>a.path)).size!==requiredD1091Sources.length||requiredD1091Sources.some(name=>!d1091Manifest.assets.some(a=>a.path===name)))throw Error('Invalid D1091 public manifest');
for(const a of d1091Manifest.assets){const file=path.resolve(root,'assets',a.path);if(!d1091Public.has(file))throw Error('Unsafe D1091 public asset');const bytes=fs.readFileSync(file);if(bytes.byteLength!==a.byteLength||crypto.createHash('sha256').update(bytes).digest('hex')!==a.sha256)throw Error('D1091 public source integrity '+a.path);}
const simulatedTest=path.join(root,'assets','simulated-routes.test.mjs');
for(const file of simulatedAllowed)if(!fs.statSync(file).isFile())throw Error('Missing reviewed simulation asset '+path.basename(file));
const betaAllowed=new Set([betaRoot]);
const sienaDemoRelease=/SIENA_DEMO_RELEASE_ENABLED=true;/.test(fs.readFileSync(path.join(root,'assets','siena-demo-release.mjs'),'utf8'));
const sienaChiantiRelease=/SIENA_CHIANTI_DEMO_RELEASE_ENABLED=true;/.test(fs.readFileSync(path.join(root,'assets','siena-demo-release.mjs'),'utf8'));
const sienaMonteRelease=/SIENA_MONTE_DEMO_RELEASE_ENABLED=true;/.test(fs.readFileSync(path.join(root,'assets','siena-demo-release.mjs'),'utf8'));
const betaRuntime=Object.freeze({...(sienaMonteRelease?{'siena-monte':['viewer.mjs']}:{}),...(sienaDemoRelease?{siena:['viewer.mjs']}:{}),...(sienaChiantiRelease?{'siena-chianti':['viewer.mjs']}:{}),coast:['viewer.mjs'],sellaronda:['viewer.mjs','pordoi-scenery.mjs','bz-scenery.mjs'],france:['viewer.mjs','bounded-source-edge-seam.mjs','bounded-far-source-terrain.mjs','exact-road-footprint-clip.mjs','huez-scene.mjs','scene/huez-church.mjs','scene/huez-dutch-crowd.mjs','croix/summit-monument.mjs','sella/sella-roof-facets.mjs']});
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
// One centrally registered regional material. Only reviewed derivative albedo
// and unchanged GL normal maps may leave the workspace; no originals.
const cc0MaterialRoot=path.join(root,'assets','landscape-objects','cc0-materials'),wallDir=path.join(cc0MaterialRoot,'stacked-stone-wall'),wallManifestPath=path.join(wallDir,'manifest.json'),wallAllowed=new Set([cc0MaterialRoot,wallDir,wallManifestPath]);
const wallManifest=JSON.parse(fs.readFileSync(wallManifestPath,'utf8'));
if(wallManifest.schema!=='vride.shared.cc0.material.v1'||wallManifest.id!=='cc0.polyhaven.stacked_stone_wall'||wallManifest.license!=='CC0-1.0'||wallManifest.distributionStatus!=='redistributable-cc0'||wallManifest.sourceLicense!=='https://polyhaven.com/license'||wallManifest.sourcePage!=='https://polyhaven.com/a/stacked_stone_wall'||!Array.isArray(wallManifest.runtimeFiles)||wallManifest.runtimeFiles.length!==2)throw Error('Unapproved shared dry wall material');
let wallBytes=0;const wallNames=new Set();for(const f of wallManifest.runtimeFiles){if(!['albedo.jpg','normal.jpg'].includes(f.file)||wallNames.has(f.file)||JSON.stringify(f.size)!=='[1024,1024]')throw Error('Unsafe wall material file');const p=path.join(wallDir,f.file),bytes=fs.readFileSync(p);if(bytes.length!==f.bytes||crypto.createHash('sha256').update(bytes).digest('hex')!==f.sha256)throw Error('Shared wall material integrity '+f.file);wallBytes+=bytes.length;wallAllowed.add(p);wallNames.add(f.file);}
if(wallBytes>1.5*1024*1024)throw Error('Shared wall material exceeds 1.5 MiB');
fs.cpSync(path.join(root, 'assets'), path.join(destination, 'assets'), {
  recursive: true, filter: source => !privateRoutes.has(source)
    && (!['limburg-matrix','limburg-ride'].some(name=>{
      const dir=path.join(root,'assets',name);return source===dir||source.startsWith(dir+path.sep);
    })||limburgPublic.permits(root,source))
    && source!==simulatedTest
    && source!==path.join(root,'assets','landscape-objects','race-logos-2026.jpg') // rights pending, neutral runtime only
    && (!path.basename(source).startsWith('d1091-')||d1091Public.has(source))
    && (!sienaPublic.isSienaSource(root,source)||sienaPublic.permits(root,source))
    && (!source.startsWith(betaRoot+path.sep)||betaAllowed.has(source)||sienaPublic.permits(root,source))
    && (!source.startsWith(simulatedRoot+path.sep)||simulatedAllowed.has(source))
    && (!source.startsWith(windyBayRoot+path.sep)||path.basename(source)===windyBayAsset)
    && (!source.startsWith(cc0MaterialRoot+path.sep)||wallAllowed.has(source))
});
limburgPublic.writePublicData(root,destination);
const clientDir = path.join(root, 'firebase');
if (fs.existsSync(clientDir)) {
  fs.mkdirSync(path.join(destination, 'firebase'), {recursive:true});
  for (const file of fs.readdirSync(clientDir)) {
    if (/\.(?:mjs|js)$/.test(file)) fs.copyFileSync(path.join(clientDir, file), path.join(destination, 'firebase', file));
  }
}
require('node:child_process').execFileSync(process.execPath,[path.join(root,'tools','build-route-catalogue.mjs'),destination],{stdio:'inherit'});
require('node:child_process').execFileSync(process.execPath,[path.join(root,'tools','verify-siena-public.mjs'),destination],{stdio:'inherit'});
console.log('Netlify public files built.');
