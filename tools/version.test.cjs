const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('route selector shows the centrally defined version', () => {
  const root = path.resolve(__dirname, '..');
  const route = fs.readFileSync(path.join(root, 'ride.html'), 'utf8');
  assert.match(route, /data-vride-version/);
  assert.match(route, /src="\/version\.js"/);
  let ready;
  const element = {textContent: ''};
  const context = {window:{}, document:{addEventListener: (_, callback) => { ready = callback; }, querySelectorAll: () => [element]}};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'version.js'), 'utf8'), context);
  ready();
  assert.match(context.window.VRIDE_VERSION, /^1\.\d{8}\.\d{2}$/);
  assert.equal(element.textContent, `v${context.window.VRIDE_VERSION}`);
});


test('new ride shell caches the matching immutable UI and ETA assets', () => {
 const root=path.resolve(__dirname,'..');
 const route=fs.readFileSync(path.join(root,'ride.html'),'utf8');
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 const dict=fs.readFileSync(path.join(root,'i18n.js'),'utf8');
 assert.match(sw,/const CACHE = 'icsa-shell-v\d+'/);
 for(const asset of ['assets/strava-sync.mjs?v=12','assets/ride-kpi-labels.js?v=2','assets/world-atlas-picker.js?v=6','assets/route-eta.mjs?v=1','assets/route-library-data.mjs?v=7','assets/gardena/road-spline.mjs?v=2','assets/route-library.mjs?v=16','assets/route-library-marmotte.json?v=1','assets/route-library.css?v=8','i18n.js?v=29','assets/landing-primary.css?v=9','assets/indoor-preparation.css?v=2','assets/indoor-preparation.mjs?v=2','assets/analysis-workspace.css?v=16','assets/analysis-workspace.mjs?v=36','assets/analysis-ride-insights.css?v=1','assets/analysis-parity.css?v=1','assets/explore-workspace.css?v=1','assets/training-ui.css?v=7','assets/training-ui.mjs?v=14','assets/owner-training-data.mjs?v=3','assets/analysis-advanced.css?v=2','assets/explore-hub.mjs?v=7','assets/explore-private-map.css?v=5','assets/outdoor-route-creator-panel.css?v=2','assets/geo-basemap.css?v=1','assets/vendor/leaflet/leaflet.css','assets/strava-preview-intro.css?v=1','assets/strava-preview-intro.mjs?v=1','assets/tacx-fec.mjs?v=2','assets/ride-cornering.js?v=3','assets/cockpit-effort-motion.mjs?v=2','assets/ride-hud-layout.js?v=7','assets/warmup-cockpit.mjs?v=4','assets/world-lap-plan.mjs?v=3','assets/outside-weather.mjs','assets/near-tree-lod.mjs?v=4','assets/world-landscape-art.js?v=5','assets/landscape-habitats.js?v=4']){
  assert.ok(sw.includes('/'+asset),asset);
  assert.ok(route.includes('/'+asset),asset);
  assert.ok(fs.existsSync(path.join(root,asset.split('?')[0])),asset);
 }
 for(const asset of ['ride-control-center.mjs?v=1','ride-control-center.css?v=1','quick-pacers.mjs?v=1','ride-race-steer-ui.js?v=2']){assert.ok(sw.includes('/assets/'+asset),asset);assert.ok(route.includes('/assets/'+asset),asset);assert.ok(fs.existsSync(path.join(root,'assets',asset.split('?')[0])),asset); }
 const hub=fs.readFileSync(path.join(root,'assets/explore-hub.mjs'),'utf8');const map=fs.readFileSync(path.join(root,'assets/explore-private-map.mjs'),'utf8');
 for(const asset of ['strava-ride-map.mjs','outdoor-route-creator-panel.mjs'])assert.ok(hub.includes('./'+asset),asset);
 for(const asset of ['explore-workspace.mjs','explore-original-gps.mjs','explore-owner-geometry.mjs']){assert.ok(map.includes('./'+asset),asset);assert.ok(sw.includes('/assets/'+asset+"'"),asset);assert.ok(fs.existsSync(path.join(root,'assets',asset)),asset);}
 for(const asset of ['strava-enrichment-columns.mjs','strava-ride-enrichment-ui.mjs','strava-selected-details.mjs?v=2','strava-detail-consent.mjs','strava-station-weather-client.mjs','strava-station-weather-worker.mjs?v=1']){assert.ok(sw.includes('/assets/'+asset),asset);assert.ok(fs.existsSync(path.join(root,'assets',asset.split('?')[0])),asset);}
 assert.ok(dict.includes('/locales.json?v=36'));
 assert.ok(sw.includes('/locales.json?v=36'));
 assert.ok(sw.includes('/assets/training-session-ftp.mjs'));
 const training=fs.readFileSync(path.join(root,'assets/training-ui.mjs'),'utf8');
 assert.ok(training.includes('./training-ui-model.mjs?v=4'));
 const trainingModel=fs.readFileSync(path.join(root,'assets/training-ui-model.mjs'),'utf8');
 for(const asset of ['training-studio-analytics.mjs','training-ride-metrics.mjs']){assert.ok(trainingModel.includes('./'+asset),asset);assert.ok(sw.includes('/assets/'+asset),asset);assert.ok(fs.existsSync(path.join(root,'assets',asset)),asset);}
 for(const asset of ['world-circuits.js?v=36','world-route-runtime.js?v=25','ride-surface.js?v=12']){assert.ok(route.includes('/assets/'+asset),asset);assert.ok(sw.includes('/assets/'+asset),asset);}
 assert.ok(sw.includes('/assets/wind-junction-trajectory.mjs'));
 assert.ok(sw.includes('/assets/hill-junction-trajectory.mjs'));
 assert.ok(sw.includes('/assets/training-ride-metrics.mjs'));
 const apWorkspace=fs.readFileSync(path.join(root,'assets/analysis-workspace.mjs'),'utf8');
 for(const asset of ['analysis-advanced.mjs?v=9','analysis-parity-view.mjs','analysis-power-profile-loader.mjs']){assert.ok(apWorkspace.includes('./'+asset),asset);assert.ok(sw.includes('/assets/'+asset),asset);assert.ok(fs.existsSync(path.join(root,'assets',asset.split('?')[0])),asset);}
 assert.ok(sw.includes('/assets/analysis-parity-model.mjs'));
});

test('SKC dashboard and its dependencies are available offline', () => {
 const root=path.resolve(__dirname,'..');
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 const workspace=fs.readFileSync(path.join(root,'assets/analysis-workspace.mjs'),'utf8');
 const css=fs.readFileSync(path.join(root,'assets/analysis-workspace.css'),'utf8');
 const view=fs.readFileSync(path.join(root,'assets/analysis-skc-view.mjs'),'utf8');
 for(const asset of ['analysis-skc.css?v=1','analysis-skc-view.mjs?v=2','analysis-skc-model.mjs']){
  assert.ok(sw.includes('/assets/'+asset),asset);
  assert.ok(fs.existsSync(path.join(root,'assets',asset.split('?')[0])),asset);
 }
 assert.ok(css.includes('./analysis-skc.css?v=1'));
 assert.ok(workspace.includes('./analysis-skc-view.mjs?v=2'));
 assert.ok(view.includes('./analysis-skc-model.mjs'));
});


test('current analysis drill-through modules and their actual model dependency are available offline',()=>{
 const root=path.resolve(__dirname,'..');
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 const workspace=fs.readFileSync(path.join(root,'assets/analysis-workspace.mjs'),'utf8');
 const insights=fs.readFileSync(path.join(root,'assets/analysis-ride-insights.mjs'),'utf8');
 for(const asset of ['analysis-dashboard-charts.mjs?v=4','analysis-ride-insights.mjs?v=1']){
  assert.ok(workspace.includes('./'+asset),asset);
  assert.ok(sw.includes('/assets/'+asset+"'"),asset);
  assert.ok(fs.existsSync(path.join(root,'assets',asset.split('?')[0])),asset);
 }
 const model='analysis-ride-insights-model.mjs';
 assert.ok(insights.includes('./'+model));assert.ok(sw.includes('/assets/'+model+"'"));assert.ok(fs.existsSync(path.join(root,'assets',model)));
});

test('training timelines and ride comparison dependencies are cached',()=>{
 const root=path.resolve(__dirname,'..'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8'),workspace=fs.readFileSync(path.join(root,'assets/analysis-workspace.mjs'),'utf8'),ui=fs.readFileSync(path.join(root,'assets/training-insights-ui.mjs'),'utf8');
 for(const asset of ['analysis-calendar-week.mjs','analysis-ride-comparison.mjs','training-insights-monthly.mjs','training-insights-model.mjs','training-insights-ui.mjs','training-insights.css']){assert.ok(sw.includes('/assets/'+asset+"'"),asset);assert.ok(fs.existsSync(path.join(root,'assets',asset)),asset);}
 for(const asset of ['analysis-calendar-week.mjs','analysis-ride-comparison.mjs'])assert.ok(workspace.includes('./'+asset),asset);
 assert.ok(ui.includes('./training-insights-monthly.mjs'));
});

test('route contact and scenery corrections are cached',()=>{
 const root=path.resolve(__dirname,'..'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 for(const asset of ['ride-surface.js?v=12','route-scenery-clearance.js?v=2','stelvio-guardrail.mjs?v=1','stelvio-shoulder-terrain.mjs?v=1','stelvio-limestone.mjs?v=1','world-terrain-smoothing.mjs?v=1','alpine-woodland.mjs?v=1']){
  assert.ok(sw.includes('/assets/'+asset),asset);
  assert.ok(fs.existsSync(path.join(root,'assets',asset.split('?')[0])),asset);
 }
});
