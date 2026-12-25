import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {validateBetaPackage,betaRouteGroups,mountBetaPreview,loadBetaRouteRows} from '../assets/beta-route-preview.mjs';
import {filterLibraryRoutes,routeCollectionRows} from '../assets/route-library-data.mjs';
const bytes=new TextEncoder().encode('{"visual":true}');
const artifact={url:'window.json',byteLength:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
const route={id:'beta-coast-test',kind:'full',recommended:true,name:'Coast test route',region:'Nederlandse kust',direction:'forward',distanceMeters:42000,mapParts:[[[0,0],[1,1]],[[2,2],[3,3]]],coverage:[{fromM:0,toM:42000,status:'hold',reason:'complete surface not yet measured'}],previewIds:['window']};
const bundle=()=>({schema:'vride.route-beta-preview.v1',packageId:'coast',routes:[structuredClone(route)],previews:[{id:'window',label:'Visual source window',mode:'visual-window',direction:'forward',fromM:100,toM:200,assets:[structuredClone(artifact)]}],sources:[{product:'Public source',license:'CC BY 4.0',attribution:'Source',sourceOffer:'https://example.test/catalogue'}],gates:{trainer:false,saveRide:false,worldConnection:false,fullRoute:false}});
test('beta maps keep separate parts, route data unknown and all normal ride capabilities blocked',()=>{
 const raw=bundle();raw.routes[0].startable=true;raw.routes[0].estimatedSeconds=60;raw.routes[0].ascentMeters=111;raw.routes[0].originKey='world-circuit';const [row]=validateBetaPackage(raw,'coast').routes;
 assert.equal(row.startable,false);assert.equal(row.originKey,'beta-preview');assert.equal(row.estimatedSeconds,null);assert.equal(row.ascentMeters,null);assert.equal(row.maxGrade,null);assert.deepEqual(row.profile,[]);assert.deepEqual(row.mapParts,route.mapParts);
 assert.equal(filterLibraryRoutes([row],{q:'coast'}).length,1);assert.equal(filterLibraryRoutes([row],{duration:'short'}).length,0);assert.equal(routeCollectionRows([row],{}).at(0).id,'dutch-coast');
 const ordinary={id:'normal',originKey:'world-circuit'},segment={...row,id:'beta-segment',betaKind:'segment',recommended:false};assert.deepEqual(betaRouteGroups([ordinary,segment,row]).map(g=>g.rows.map(r=>r.id)),[[row.id],[ordinary.id],[segment.id]]);
});
test('input cannot silently activate trainer, wrong direction, fake route seam or unsafe files',()=>{
 for(const mutate of [b=>b.gates.trainer=true,b=>b.routes[0].coverage[0].fromM=1,b=>b.routes[0].coverage[0].toM=41000,b=>b.previews[0].direction='reverse',b=>b.previews[0].assets[0].url='../secret.json',b=>b.previews[0].assets[0].url='https://outside.test/data.json',b=>b.previews[0].assets[0].byteLength=9*1024*1024,b=>b.sources[0].sourceOffer='javascript:alert(1)',b=>b.routes[0].mapParts[0][0]=[NaN,0],b=>b.routes.push(structuredClone(b.routes[0]))]){const raw=bundle();mutate(raw);assert.throws(()=>validateBetaPackage(raw,'coast'),/Beta route:/);}
});
test('only fixed viewer and exact source bytes are used; mismatch never mounts',async()=>{
 const [row]=validateBetaPackage(bundle(),'coast').routes,host={},seen=[];let disposed=false;
 const args={host,route:row,previewId:'window',crypto:webcrypto,fetcher:async url=>{assert.match(url.pathname,/beta-route-packages\/coast\/window\.json$/);return new Response(bytes);},viewers:{coast:async()=>({mount:async options=>{seen.push(options);assert.deepEqual(options.preview.assets[0].verifiedBytes,bytes);assert.equal(options.direction,'forward');return{dispose(){disposed=true;}};}})}};
 const dispose=await mountBetaPreview(args);assert.equal(seen.length,1);dispose();assert.equal(disposed,true);
 await assert.rejects(mountBetaPreview({...args,fetcher:async()=>new Response(new Uint8Array(bytes.length))}),/beschadigd/);assert.equal(seen.length,1);
 await assert.rejects(mountBetaPreview({...args,fetcher:async()=>new Response(new Uint8Array(bytes.length+1))}),/bestand te groot/);assert.equal(seen.length,1);
 await assert.rejects(mountBetaPreview({...args,route:{...row,startable:true}}),/geen previewroute/);
});
test('missing or malformed public package leaves ordinary catalogue usable; no remote URL',async()=>{
 const seen=[];const rows=await loadBetaRouteRows({fetcher:async u=>{seen.push(u.pathname);return u.pathname.includes('/coast/')?new Response(JSON.stringify(bundle())):new Response('no',{status:404});}});assert.equal(rows.length,1);assert.equal(seen.length,3);assert.ok(seen.every(s=>s.includes('/beta-route-packages/')));
});