import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeSourceCredits} from '../assets/route-library.mjs';

test('route detail credits retain the relevant source and licence links',()=>{
 const albula=routeSourceCredits({geographicSource:'osm-swisstopo'});
 assert.match(albula,/OpenStreetMap contributors/);assert.match(albula,/swisstopo/);assert.match(albula,/albula-runtime\/NOTICE.md/);
 const ventoux=routeSourceCredits({geographicSource:'ign-osm-with-connection'});
 assert.match(ventoux,/OpenStreetMap contributors/);assert.match(ventoux,/IGN/);assert.match(ventoux,/ventoux-runtime\/NOTICE.md/);
 for(const region of ['coast','sellaronda','france']){
  const credit=routeSourceCredits({originKey:'simulated-route',betaPackage:region});
  assert.match(credit,/Copernicus/);assert.match(credit,/simulated-routes\/NOTICE.md/);
  assert.match(credit,region==='france'?/IGN/:/OpenStreetMap contributors/);
 }
 assert.equal(routeSourceCredits({id:'valley'}),'');
 const lib=readFileSync(new URL('../assets/route-library.mjs',import.meta.url),'utf8');
 assert.match(lib,/if\(credits\)detail\.insertAdjacentHTML/);
});
