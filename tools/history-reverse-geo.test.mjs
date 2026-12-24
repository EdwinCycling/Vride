import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createReverseGeoIndex,loadFixedReverseGeo,REVERSE_GEO_VERSION} from '../assets/history-reverse-geo.mjs';
import {reverseGeoCheckpoints,listReverseGeoCandidates,currentReverseGeoRecord,runReverseGeoBatch} from '../assets/history-reverse-geo-job.mjs';
import {geoLabelText} from '../assets/history-reverse-geo-ui.mjs';

const hash='a'.repeat(64),owner='owner-a',id='strava-export-123';
const point=(latitude,longitude)=>({latitude,longitude,sourceKind:'user-original-file'});
const approval={localLocationUse:true};
const row={id,source:'strava-export',type:'outdoor',day:'2025-01-01',routeName:'Rit'};
const route={id,ownerId:owner,source:'user-original-gpx',rideType:'outdoor',sourceGpsHash:hash,
 segments:[[{lat:48.8,lon:2.3,recordedAt:1000},{lat:48.81,lon:2.31,recordedAt:2000},{lat:48.82,lon:2.32,recordedAt:3000}]]};
const candidate={id,day:row.day,routeName:row.routeName,sourceGpsHash:hash};
const label=(kind)=>({kind,countryCode:'FR',countryStatus:'approximate-boundary',place:{name:'Paris',countryCode:'FR',region:'Île-de-France',distanceKm:1,source:'GeoNames'}});
function memory(){const map=new Map();return {map,list:async o=>[...map.values()].filter(r=>r.owner===o),put:async r=>map.set(r.owner+'|'+r.id,r)};}

test('real pinned public files resolve worldwide and Dutch places without sending coordinates',async()=>{
 const requests=[];
 const index=await loadFixedReverseGeo({readPublicAsset:async(url,options)=>{
  requests.push([String(url),options]);return new Response(await readFile(url));
 }});
 assert.equal(index.placeCount,237769);
 assert.equal(index.lookup(point(52.37,4.89),approval).place.name,'Amsterdam');
 const paris=index.lookup(point(48.8566,2.3522),approval);
 assert.equal(paris.countryCode,'FR');assert.equal(paris.place.source,'GeoNames');assert.match(paris.place.name,/Paris/);
 assert.ok(requests.every(([url,o])=>/\/geo-public\/[^?]+$/.test(url)&&o.credentials==='omit'&&o.referrerPolicy==='no-referrer'));
 assert.throws(()=>index.lookup(point(48,2),{}),/consent/);
 assert.throws(()=>index.lookup({...point(48,2),sourceKind:'strava-api'},approval),/provenance/);
});
test('nearest lookup crosses the date line and never invents a distant place',()=>{
 const index=createReverseGeoIndex({places:[[0,-17999000,'West','FJ','Region'],[0,17999000,'East','US','Other']],countryAt:()=>null});
 assert.equal(index.lookup(point(0,179.999),approval).place.name,'East');
 assert.equal(index.lookup(point(0,0),approval).place,null);
 const restricted=createReverseGeoIndex({places:[[0,100,'Foreign','US','']],countryAt:()=> 'FR'});
 assert.equal(restricted.lookup(point(0,0),approval).place,null);
 assert.match(geoLabelText(label('start'),'nl'),/Paris.*Frankrijk/);
});
test('corrupt public data fails closed',async()=>{
 await assert.rejects(loadFixedReverseGeo({readPublicAsset:async(url,o)=>{
  if(String(url).includes('geonames-'))return new Response(new Uint8Array([1,2,3]));
  return new Response(await readFile(url));
 }}),/checksum/);
});
test('only actual original points with matching account and source hash are selected',()=>{
 const points=reverseGeoCheckpoints(route,{owner,id,sourceGpsHash:hash});
 assert.deepEqual(points.map(p=>p.kind),['start','midpoint','end']);
 assert.equal(points[1].latitude,48.81);
 assert.throws(()=>reverseGeoCheckpoints(route,{owner:'other',id,sourceGpsHash:hash}));
 assert.throws(()=>reverseGeoCheckpoints({...route,source:'strava-api'},{owner,id,sourceGpsHash:hash}));
 assert.throws(()=>reverseGeoCheckpoints({...route,segments:[[route.segments[0][1],route.segments[0][0]]]},{owner,id,sourceGpsHash:hash}));
});
test('metadata scan pages only eligible rides and rejects repeated cursors',async()=>{
 const calls=[];
 const service={listYear:async(y,{cursor})=>{calls.push(cursor);return cursor?{rides:[{id,sourceGpsHash:hash}],cursor:null}:{rides:[],cursor:{id:'next'}};}};
 assert.deepEqual(await listReverseGeoCandidates({rows:[row,{...row,id:'strava-export-456',type:'indoor'}],years:[2025],owner,getOwner:()=>owner,service}),[candidate]);
 assert.equal(calls.length,2);
 await assert.rejects(listReverseGeoCandidates({rows:[row],years:[2025],owner,getOwner:()=>owner,service:{listYear:async()=>({rides:[],cursor:{id:'same'}})}}),/Repeated/);
 assert.deepEqual(await listReverseGeoCandidates({rows:[{...row,source:'strava-api'}],years:[2025],owner,getOwner:()=>owner,
  service:{listYear:async()=>({rides:[{id,sourceGpsHash:hash}],cursor:null})}}),[candidate]);
});
test('batch saves labels only, skips matching cache and recomputes changed GPS',async()=>{
 const store=memory();let reads=0;
 const options={owner,getOwner:()=>owner,candidates:[candidate],store,confirmed:true,yieldTask:async()=>{},
  service:{readOriginalGps:async()=>{reads++;return route;}},lookup:async points=>points.map(p=>label(p.kind))};
 assert.equal((await runReverseGeoBatch(options)).done,1);
 const saved=[...store.map.values()][0];
 assert.equal(saved.version,REVERSE_GEO_VERSION);assert.equal(currentReverseGeoRecord(saved,candidate,owner),true);
 assert.equal(currentReverseGeoRecord(saved,{...candidate,sourceGpsHash:'b'.repeat(64)},owner),false);
 assert.equal(currentReverseGeoRecord(saved,candidate,'other'),false);
 assert.doesNotMatch(JSON.stringify(saved),/latitude|longitude|recordedAt|routeName/);
 assert.equal((await runReverseGeoBatch(options)).skipped,1);assert.equal(reads,1);
 await assert.rejects(runReverseGeoBatch({...options,confirmed:false}),/consent/);
});
test('account changes and fatal worker or storage errors stop before further writes',async()=>{
 const store=memory();let current=owner;
 const options={owner,getOwner:()=>current,candidates:[candidate],store,confirmed:true,yieldTask:async()=>{},
  service:{readOriginalGps:async()=>route},lookup:async points=>{current='other';return points.map(p=>label(p.kind));}};
 await assert.rejects(runReverseGeoBatch(options),/account changed/);assert.equal(store.map.size,0);
 current=owner;
 await assert.rejects(runReverseGeoBatch({...options,lookup:async()=>{throw Object.assign(Error('offline'),{fatal:true});}}),/offline/);
 await assert.rejects(runReverseGeoBatch({...options,lookup:async p=>p.map(x=>label(x.kind)),store:{list:async()=>[],put:async()=>{throw Error('quota');}}}),/quota/);
});
