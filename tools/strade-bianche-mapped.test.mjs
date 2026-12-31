import test from 'node:test';
import assert from 'node:assert/strict';
import {STRADE_2021} from '../assets/strade-bianche-2021.mjs';
import {readMappedStrade} from './read-strade-bianche-mapped.mjs';

// Synthetic north-south line. It is never a real race geometry.
function fixture(){
  const lat=43.3186,lon=11.3316,offset=m=>m/6371008.8*180/Math.PI;
  const at=m=>[lon,lat-offset(m)];
  const line=(order,coords)=>({type:'Feature',properties:{order,sourceId:'test:'+order},
    geometry:{type:'LineString',coordinates:coords}});
  return {collection:{type:'FeatureCollection',features:[line(1,[at(92000),at(0)]),line(0,[at(184000),at(92000)])]},
    source:{edition:2021,url:'https://example.test/roads',license:'synthetic test',attribution:'test',
      review:{roadbook:STRADE_2021.roadbook,sectorChecks:STRADE_2021.sectors.map(s=>({number:s.number,
        lon,lat:lat-offset((184-s.fromKm)*1000)}))}}};
}
test('ordered mapped roads are subdivided without inventing elevation',()=>{
  const f=fixture(),result=readMappedStrade(f.collection,f.source);
  assert.equal(result.source.kind,'mapped');assert.deepEqual(result.source.featureIds,['test:0','test:1']);
  assert.ok(result.points.length>1000&&result.points.every(p=>p.ele===null));
});
test('mapped source rejects gaps, duplicate ways and unmatched sectors',()=>{
  let f=fixture();f.collection.features[0].geometry.coordinates[0][0]+=.001;
  assert.throws(()=>readMappedStrade(f.collection,f.source),/Onderbreking/);
  f=fixture();f.collection.features[0].properties.sourceId='test:0';
  assert.throws(()=>readMappedStrade(f.collection,f.source),/kaartweg-ID/);
  f=fixture();f.source.review.sectorChecks[0].lon+=.01;
  assert.throws(()=>readMappedStrade(f.collection,f.source),/Sectorcontrole/);
  f=fixture();delete f.source.license;assert.throws(()=>readMappedStrade(f.collection,f.source));
});
test('a reviewed last-100 line can start inside sector five',()=>{
  const f=fixture(),offset=m=>m/6371008.8*180/Math.PI,lat=43.3186,lon=11.3316;
  f.source.scope='last-100';
  f.collection.features=[{type:'Feature',properties:{order:0,sourceId:'test:partial'},
    geometry:{type:'LineString',coordinates:[[lon,lat-offset(100000)],[lon,lat]]}}];
  f.source.review.sectorChecks[0]={number:5,at:'end',lon,lat:lat-offset((184-87.7)*1000)};
  assert.equal(readMappedStrade(f.collection,f.source).source.scope,'last-100');
  delete f.source.review.sectorChecks[0].at;
  assert.throws(()=>readMappedStrade(f.collection,f.source),/gedeeltelijke sector/);
});
