import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const html=read('ride.html'), css=read('assets/indoor-preparation.css');
const loader=read('assets/indoor-route-loading.js');
const setup=html.match(/<dialog id="indoorRideSetupDialog"[\s\S]*?<\/dialog>/)?.[0];

test('the setup has two separate columns and persistent navigation',()=>{
  assert.ok(setup);
  assert.doesNotMatch(setup,/data-vride-open-history/);
  assert.match(setup,/<header[\s\S]*?id="closeIndoorSetup"[\s\S]*?<\/header>/);
  assert.match(setup,/<div class="indoor-setup-body">[\s\S]*?class="indoor-ride-overview"[\s\S]*?class="indoor-setup-devices"/);
  const footer=setup.match(/<footer class="indoor-setup-footer">([\s\S]*?)<\/footer>/)?.[1];
  for(const id of ['indoorBackToRoutes','startRide','indoorStartGuard'])assert.ok(footer?.includes('id="'+id+'"'));
  assert.match(setup,/<details class="indoor-phone-options">/);
  assert.match(css,/#indoorRideSetupDialog\[open\][^{]*\{[^}]*grid-template-rows:auto minmax\(0,1fr\) auto/);
  assert.match(css,/\.indoor-setup-body\s*\{[^}]*grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)[^}]*overflow:auto/);
  assert.match(css,/@media\(max-width:720px\)[\s\S]*?grid-template-columns:minmax\(0,1fr\)/);
  assert.match(html,/\$\('indoorQuickRideOptions'\)\.open=false/);
});
test('a resumed navigation marks the page before the launcher and updates the modal from boot stages',()=>{
  assert.ok(html.indexOf('window.__vrideIndoorReload=next')<html.indexOf('<body>'));
  assert.ok(html.indexOf('id="indoorRouteLoadingDialog"')<html.indexOf('id="landing"'));
  assert.match(html,/window\.vrideIndoorLoad\?\.boot\(stage, percent\)/);
  assert.match(html,/loadRideSelection\(target,\{prepareOnly:true,isCurrent:/);
  assert.match(html,/indoorRideSetupDialog'\)\?\.open \|\| window\.vrideIndoorLoad\?\.open/);
});
function fixture(reload){
  const events={},calls=[],steps=Array.from({length:3},()=>({dataset:{},setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];}}));
  const title={textContent:''},message={textContent:''},progress={hidden:false,removeAttribute(k){delete this[k];}},cancel={addEventListener(k,f){events['cancel-'+k]=f;}};
  const nodes={'[data-loading-route]':title,'[data-loading-message]':message,progress,'[data-loading-cancel]':cancel};
  const dialog={open:false,dataset:{},querySelector:k=>nodes[k],querySelectorAll:()=>steps,showModal(){this.open=true;},close(){this.open=false;},addEventListener(k,f){events[k]=f;}};
  const document={documentElement:{dataset:{}},getElementById:()=>dialog};
  const window={__vrideIndoorReload:reload,dispatchEvent:e=>calls.push(e.type)};
  const context={window,document,Event:class{constructor(type){this.type=type;}},location:{pathname:'/ride.html',replace:p=>calls.push(p)},sessionStorage:{removeItem:k=>calls.push(k)}};
  runInNewContext(loader,context);
  return {api:window.vrideIndoorLoad,dialog,steps,title,message,progress,cancel,events,calls,document};
}
test('loading reports actual phases and returns control to setup',()=>{
  const f=fixture({route:{name:'Dales'}});
  assert.equal(f.dialog.open,true);
  assert.equal(f.title.textContent,'Dales');
  f.api.boot('terrain-grid',35);
  assert.match(f.message.textContent,/Hoogtes/);
  assert.equal(f.progress.value,35);
  assert.equal(f.steps[1].dataset.state,'current');
  f.api.devices();assert.equal(f.steps[2].dataset.state,'current');
  f.api.finish();assert.equal(f.dialog.open,false);
  assert.equal(f.document.documentElement.dataset.indoorRouteLoading,undefined);
});
test('cancel and failure cannot leave a resumed page stuck',()=>{
  const f=fixture(null);
  f.api.begin('Route A');
  f.api.fail();assert.equal(f.progress.hidden,true);
  f.events['cancel-click']();assert.deepEqual(f.calls,['vride:indoor-load-cancel']);
  const b=fixture({route:{name:'Route B'}});
  b.events['cancel-click']();
  assert.deepEqual(b.calls,['vride-indoor-preparation-resume','/ride.html']);
});

