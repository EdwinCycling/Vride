const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

test('Netlify output includes app but excludes backend, configuration and local data', () => {
  const root = path.resolve(__dirname, '..');
  execFileSync(process.execPath, ['tools/build-netlify.cjs'], {cwd:root});
  const output = path.join(root, 'output', 'netlify-public');
  for (const file of ['index.html', 'ride.html', 'account.html', 'version.js', 'firebase/vride-firebase.js', 'firebase/cloud-storage-watcher.mjs']) {
    assert.equal(fs.existsSync(path.join(output, file)), true, file);
  }
  for (const file of ['server.cjs', '.vride-local', '.env', '.git', 'netlify', 'tools', 'node_modules', 'firebase/database.rules.json']) {
    assert.equal(fs.existsSync(path.join(output, file)), false, file);
  }
  assert.equal(fs.existsSync(path.join(output, 'assets', 'france-native-qa')), false, 'private French QA route source data must never ship to Netlify');
  assert.equal(fs.existsSync(path.join(output, 'assets', 'sella-native-qa')), false, 'private complete Sella source data must never ship to Netlify');
  assert.equal(fs.existsSync(path.join(output, 'assets', 'sella-climb-source-study')), false, 'private Sella climb evidence must never ship to Netlify');
  assert.equal(fs.existsSync(path.join(output, 'assets', 'sella')), false, 'private Sellaronda QA source data must never ship to Netlify');
  for(const name of ['simulated-saint-claude-source.mjs','simulated-saint-claude.mjs'])assert.equal(fs.existsSync(path.join(output,'assets',name)),true,'Public Saint-Claude landmark dependency '+name);
  assert.equal(fs.existsSync(path.join(output,'assets','allemond-church-mnt-05m.bil32')),false);assert.equal(fs.existsSync(path.join(output,'assets','allemond-church-mns-05m.bil32')),false);assert.equal(fs.existsSync(path.join(output,'assets','saint-claude-reference-0.jpg')),false);
  const d1091Manifest=JSON.parse(fs.readFileSync(path.join(output,'assets/d1091-public-manifest.json'),'utf8')),crypto=require('node:crypto');assert.equal(d1091Manifest.measurementClaim,false);assert.equal(d1091Manifest.assets.length,4);for(const source of d1091Manifest.assets){const file=path.join(output,'assets',source.path),bytes=fs.readFileSync(file);assert.equal(bytes.byteLength,source.byteLength,source.path);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),source.sha256,source.path);assert(!/\.(?:png|webp|jpg|tif|tiff)$/i.test(source.path),'Raw D1091 imagery must not ship');}assert.equal(fs.existsSync(path.join(output,'assets/d1091-route-metadata.mjs')),true);assert.equal(fs.existsSync(path.join(output,'tools/d1091-corridor-review-support.json')),false);

  for(const file of ['osm-regions','outdoor-offline-region-panel.mjs','osm-broad-region.mjs','osm-adjacent-region.mjs','outdoor-ahn-ground-profile.mjs','outdoor-regional-forecast.mjs','osm-target-roundtrips.mjs','outdoor-local-route-store.mjs','offline-region-map.mjs'])assert.equal(fs.existsSync(path.join(output,'assets',file)),false,`Private OSM source/code must not ship: ${file}`);
  for(const file of ['outdoor-owner-gpx-panel.mjs','outdoor-owner-original-gpx.mjs','osm-offline-graph.mjs','explore-hub.mjs','outdoor-route-creator-panel.mjs'])assert.equal(fs.existsSync(path.join(output,'assets',file)),true,`Public local GPX dependency missing: ${file}`);
  const ride=fs.readFileSync(path.join(output,'ride.html'),'utf8');
  assert.ok(ride.includes("initialMode:'map',getHeatmapYears:()=>archiveHistory.discoverYears()"), 'Own heatmap opens first');
  for(const file of ['owner-heatmap.mjs','owner-heatmap-model.mjs','geo-public/ne-countries-50m-v1.json'])
    assert.ok(fs.existsSync(path.join(output,'assets',file)), `Heatmap dependency missing: ${file}`);
  const sw=fs.readFileSync(path.join(output,'sw.js'),'utf8');const shell=require('node:vm').runInNewContext(sw.slice(0,sw.indexOf('self.addEventListener'))+'\nSHELL');for(const spec of shell)if(spec!=='/')assert.equal(fs.existsSync(path.join(output,spec.split('?')[0])),true,`Public service worker asset missing: ${spec}`);
  const planner=fs.readFileSync(path.join(output,'assets/outdoor-route-creator-panel.mjs'),'utf8');assert.doesNotMatch(planner,/^import[^\n]*outdoor-offline-region-panel/m);assert.match(planner,/if\(offlineMode\).*import\('\.\/outdoor-offline-region-panel\.mjs'\)/s);
  for(const [,specifier] of ride.matchAll(/^\s*import\s+(?:[^;'"]*?\sfrom\s*)?['"](\.[^'"]+)['"]/gm)){
    assert.equal(fs.existsSync(path.join(output,specifier.split('?')[0])),true,`Public ride static import is missing: ${specifier}`);
  }
});
