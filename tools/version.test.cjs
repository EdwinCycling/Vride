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


test('ride shell caches the matching UI, route and analysis assets', () => {
 const root=path.resolve(__dirname,'..'),route=fs.readFileSync(path.join(root,'ride.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 assert.match(sw,/const CACHE = 'icsa-shell-v\d+'/);
 const names=['strava-sync.mjs','ride-kpi-labels.js','world-atlas-picker.js','route-eta.mjs','route-library-data.mjs','gardena/road-spline.mjs','route-library.mjs','route-library-marmotte.json','route-library.css','landing-primary.css','indoor-preparation.css','indoor-preparation.mjs','analysis-workspace.css','analysis-workspace.mjs','analysis-ride-insights.css','analysis-parity.css','explore-workspace.css','training-ui.css','training-ui.mjs','owner-training-data.mjs','analysis-advanced.css','explore-hub.mjs','explore-private-map.css','outdoor-route-creator-panel.css','geo-basemap.css','strava-preview-intro.css','strava-preview-intro.mjs','tacx-fec.mjs','ride-cornering.js','cockpit-effort-motion.mjs','ride-hud-layout.js','warmup-cockpit.mjs','world-lap-plan.mjs','near-tree-lod.mjs','world-landscape-art.js','landscape-habitats.js','world-circuits.js','world-route-runtime.js','ride-surface.js'];
 for(const name of names){const esc=name.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&');const ref=route.match(new RegExp('assets/'+esc+'(?:\\?v=\\d+)?'))?.[0];assert.ok(ref,name+' on route page');assert.ok(sw.includes('/'+ref),ref+' in offline shell');assert.ok(fs.existsSync(path.join(root,'assets',name)),name);}
 for(const name of ['ride-control-center.mjs','ride-control-center.css','quick-pacers.mjs','ride-race-steer-ui.js','wind-junction-trajectory.mjs','hill-junction-trajectory.mjs','training-ride-metrics.mjs','analysis-parity-model.mjs']){assert.ok(sw.includes('/assets/'+name),name);assert.ok(fs.existsSync(path.join(root,'assets',name)),name);}
 const hub=fs.readFileSync(path.join(root,'assets/explore-hub.mjs'),'utf8');
 for(const name of ['owner-heatmap.mjs','strava-saved-route-planner.mjs'])assert.ok(hub.includes('./'+name),name);
 const training=fs.readFileSync(path.join(root,'assets/training-ui.mjs'),'utf8');assert.ok(training.includes('./training-ui-model.mjs?v=4'));
 const analysis=fs.readFileSync(path.join(root,'assets/analysis-workspace.mjs'),'utf8');
 for(const name of ['analysis-advanced.mjs','analysis-parity-view.mjs']){assert.ok(analysis.includes('./'+name),name);assert.ok(sw.includes('/assets/'+name),name);}
 assert.ok(analysis.includes('loadProfile:undefined'),'bulk power profile loading stays paused');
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
 for(const asset of ['ride-surface.js?v=32','route-scenery-clearance.js?v=2','stelvio-guardrail.mjs?v=1','stelvio-shoulder-terrain.mjs?v=1','stelvio-limestone.mjs?v=1','world-terrain-smoothing.mjs?v=1','alpine-woodland.mjs?v=1']){
  assert.ok(sw.includes('/assets/'+asset),asset);
  assert.ok(fs.existsSync(path.join(root,'assets',asset.split('?')[0])),asset);
 }
});

test('Swift junction rendering and pedestrian modules share current offline pins',()=>{
 const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const ride=read('ride.html'),scenery=read('assets/scenic-loop-scenery.mjs'),sw=read('sw.js');
 for(const [source,pin] of [[ride,'scenic-loop-scenery.mjs?v=16'],[ride,'ride-roadside-life.js?v=25'],[scenery,'scenic-road-details.mjs?v=14'],[scenery,'swift-street-layout.mjs?v=2']]){
  assert.ok(source.includes(pin)&&sw.includes('/assets/'+pin),pin);
 }
});

test('ride weather report dependencies are available offline',()=>{
 const root=path.resolve(__dirname,'..'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 for(const asset of ['ride-horizontal-rounding.mjs','ride-drafting.mjs','ride-weather-selection.mjs','ride-lens-precipitation.mjs','ride-road-puddles.mjs','ride-weather-report.mjs','ride-weather-report-ui.mjs','ride-weather-report.css','strava-place-weather.mjs']){assert.ok(sw.includes('/assets/'+asset),asset);assert.ok(fs.existsSync(path.join(root,'assets',asset)),asset);}
});

test('current metric help strings retain both Dutch and German translations and fresh cache keys',()=>{
 const root=path.resolve(__dirname,'..'),ride=fs.readFileSync(path.join(root,'ride.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8'),dict=fs.readFileSync(path.join(root,'i18n.js'),'utf8'),locales=JSON.parse(fs.readFileSync(path.join(root,'locales.json'),'utf8'));
 for(const source of ['Basic shows essential metrics. Advanced and Pro offer more metrics and rolling averages. Choose the values you want in the Metrics tab.','This window smooths power used in calculated metrics. A longer window reduces short fluctuations. Rolling averages are selected separately per metric.']){assert.ok(ride.includes(source));for(const lang of ['nl','de'])assert.ok(locales[lang][source]&&locales[lang][source]!==source,lang+' '+source);}
 assert.ok(ride.includes('i18n.js?v=37')&&sw.includes('/i18n.js?v=37'));assert.ok(dict.includes('/locales.json?v=44')&&sw.includes('/locales.json?v=44'));
});


test('route picker data and country artwork use the same offline cache pins',()=>{
 const root=path.resolve(__dirname,'..'),route=fs.readFileSync(path.join(root,'ride.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 const module=fs.readFileSync(path.join(root,'assets/route-library.mjs'),'utf8'),data=fs.readFileSync(path.join(root,'assets/route-library-data.mjs'),'utf8');
 for(const source of [module,data]){
  const pin=source.match(/route-countries\.mjs\?v=\d+/)?.[0];assert.ok(pin);assert.ok(sw.includes('/assets/'+pin));
 }
 const dataPin=module.match(/route-library-data\.mjs\?v=\d+/)?.[0];assert.ok(dataPin);assert.ok(route.includes('/'+dataPin));assert.ok(sw.includes('/assets/'+dataPin));
});

test('current planned total-distance helper and selector dependency pins match the offline shell',()=>{
 const root=path.resolve(__dirname,'..'),ride=fs.readFileSync(path.join(root,'ride.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8'),library=fs.readFileSync(path.join(root,'assets/route-library.mjs'),'utf8'),data=fs.readFileSync(path.join(root,'assets/route-library-data.mjs'),'utf8');
 for(const [source,key] of [[ride,'route-distance-format.mjs?v=1'],[library,'route-distance-format.mjs?v=1'],[library,'route-editorial.mjs?v=2'],[library,'route-countries.mjs?v=5'],[data,'route-countries.mjs?v=5'],[ride,'route-library.mjs?v=37'],[ride,'route-library-data.mjs?v=22'],[library,'route-library-data.mjs?v=22']])assert.ok(source.includes(key)&&sw.includes('/assets/'+key),key);
});

 test('approved Borderlands boundary uses only its explicit edge and no Christmas scene',()=>{
 const root=path.resolve(__dirname,'..'),ride=fs.readFileSync(path.join(root,'ride.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 assert.ok(ride.includes("WORLD_ROUTE&&settlementCreek&&!XMAS&&worldRouteSamples.some(p=>p.segmentId==='tuesday-border-route')&&(!testTrainerEnabled||localTestParams?.get('qaBorderFarm')!=='off')"));
 assert.ok(ride.includes('borderlands-farm-margin.mjs?v=1')&&sw.includes('/assets/borderlands-farm-margin.mjs?v=1'));
 });
 test('Sahara map opt-in and atlas-free launcher labels have Dutch and German translations',()=>{
 const root=path.resolve(__dirname,'..'),ride=fs.readFileSync(path.join(root,'ride.html'),'utf8'),locales=JSON.parse(fs.readFileSync(path.join(root,'locales.json'),'utf8'));
 for(const source of ['Show virtual ride map on Strava (Sahara)','Native virtual rides with a complete recorded trace only. Map coordinates are simulated in the Libyan Sahara, not your actual location. Real GPS, imported rides and ordinary exports are unchanged.','Route library']){assert.ok(ride.includes(source));for(const lang of ['nl','de'])assert.ok(locales[lang][source]&&locales[lang][source]!==source,lang+' '+source);}
 assert.ok(!ride.includes('data-i18n="Route library & world map"'));
 });

test('updated Ventoux executable modules bypass old cache while large terrain tiles stay cache-first',async()=>{
 const root=path.resolve(__dirname,'..'),handlers={},calls=[],stored={ok:true,tag:'old'},fresh={ok:true,tag:'new',clone(){return this;}};
 const cache={match:async()=>stored,put:async()=>{}};
 const context={URL,self:{location:{origin:'https://local.test'},addEventListener:(n,h)=>handlers[n]=h},
   caches:{open:async()=>cache,match:async()=>stored},fetch:async r=>(calls.push(r.url),fresh)};
 vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),context);
 async function request(url){let response;handlers.fetch({request:{method:'GET',mode:'cors',url:'https://local.test'+url},respondWith:p=>response=p,waitUntil:()=>{}});return response;}
 assert.equal((await request('/assets/ventoux-runtime/context-woodland.mjs')).tag,'new');
 assert.equal((await request('/assets/ventoux-runtime/ride-scene.mjs')).tag,'new');
 assert.equal((await request('/assets/ventoux-runtime/compiled/tiles/0885_6342.u16')).tag,'old');
 assert.equal((await request('/assets/landscape-objects/context-woodland-lod.mjs')).tag,'new');
 assert.equal((await request('/assets/landscape-objects/native-fallback-culling.mjs')).tag,'new');
 assert.equal((await request('/assets/landscape-objects/hospitality-frontage.mjs')).tag,'new');
 assert.equal((await request('/version.js')).tag,'new');
 assert.equal(calls.length,6);
});
