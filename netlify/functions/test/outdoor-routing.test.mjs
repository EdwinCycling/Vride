import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRoutingRequest,loopWaypoints,distanceMeters,routeMetrics,routeGpx} from '../../../assets/outdoor-routing-model.mjs';
import {estimateUnseenFraction} from '../../../assets/outdoor-route-overlap.mjs';
import {calculateOutdoorRoutes,createOutdoorRoutingHandler} from '../outdoor-routing/core.mjs';
const start=[4.4,52.07];
const loop={mode:'loop',points:[start],profile:'road',avoidFerries:true,targetKm:50,speedKmh:25,wind:'headwind_first',sendToRouter:true};
const via={mode:'via',points:[start,[4.45,52.08]],profile:'gravel',avoidFerries:false,speedKmh:25,sendToRouter:true};
function mock(calls,{wind=270,failWind=false,failRoute=false}={}){
 return async (url,options={})=>{
  calls.push({url:String(url),options});
  if(String(url).includes('open-meteo'))return failWind?new Response('',{status:503}):Response.json({current:{wind_direction_10m:wind}});
  if(failRoute)return new Response('',{status:429});
  const pts=options.body?JSON.parse(options.body).coordinates:new URL(url).searchParams.get('lonlats').split('|').map(p=>p.split(',').map(Number));
  return Response.json({type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'LineString',coordinates:pts.map(p=>[...p,10])}}]});
 };
}
test('validates explicit consent, bounded inputs and known settings',()=>{
 assert.deepEqual(validateRoutingRequest(via),via);
 for(const value of [{...loop,sendToRouter:false},{...loop,history:[]},{...loop,targetKm:900},{...via,points:[start,start]},
  {...via,points:[start,[0,100]]},{...via,wind:'any'}])assert.throws(()=>validateRoutingRequest(value));
 const points=loopWaypoints(start,50,270);
 assert.deepEqual(points[0],points.at(-1));assert.ok(distanceMeters(points[0],points[1])>15000);
});
test('configured ORS builds real road requests with the cycling profile, wind and ferry setting',async()=>{
 const calls=[],r=await calculateOutdoorRoutes(loop,{fetchImpl:mock(calls),apiKey:'server-only'});
 assert.equal(r.source,'OpenRouteService');assert.equal(r.windDirection,270);assert.equal(r.routes.length,2);
 assert.ok(calls[0].url.includes('open-meteo'));assert.ok(calls[1].url.includes('/cycling-road/geojson'));
 const body=JSON.parse(calls[1].options.body);assert.deepEqual(body.options.avoid_features,['ferries']);
 assert.equal(calls[1].options.headers.Authorization,'server-only');assert.equal(r.routes[0].ascentM,0);
 assert.ok(r.routes.every(x=>x.distanceKm>0&&x.durationMinutes>0));assert.ok(!JSON.stringify(r).includes('server-only'));
});
test('no key uses BRouter and does not request weather for explicit via points',async()=>{
 const calls=[],r=await calculateOutdoorRoutes(via,{fetchImpl:mock(calls)});
 assert.equal(r.source,'BRouter');assert.equal(r.routes.length,1);assert.equal(calls.length,1);
 const url=new URL(calls[0].url);assert.equal(url.hostname,'brouter.de');assert.equal(url.searchParams.get('profile'),'mtb');
 assert.equal(url.searchParams.has('profile:allow_ferries'),false);
 const second=[];await calculateOutdoorRoutes({...via,avoidFerries:true},{fetchImpl:mock(second)});
 assert.equal(new URL(second[0].url).searchParams.get('profile:allow_ferries'),'0');
});
test('weather failures are disclosed and routing failures never fabricate geometry',async()=>{
 const r=await calculateOutdoorRoutes(loop,{fetchImpl:mock([],{failWind:true})});
 assert.equal(r.windDirection,null);assert.match(r.warning,/Windrichting niet beschikbaar/);
 await assert.rejects(()=>calculateOutdoorRoutes(via,{fetchImpl:mock([],{failRoute:true})}),/overbelast/);
});
test('handler requires a verified signed-in user and rejects extra data before calling providers',async()=>{
 const calls=[],handler=createOutdoorRoutingHandler({verifyIdToken:async token=>{
  if(token==='bad')throw Error();return {uid:token,firebase:{sign_in_provider:token==='anon'?'anonymous':'password'}};},fetchImpl:mock(calls),quota:{reserve:async r=>({allowed:true,routeUnits:r.routeUnits,wind:r.wantsWind,expiresAt:Date.now()+25000}),block:async()=>{}}});
 const req=(body,token='owner')=>new Request('https://vride.test/api/outdoor-route',{method:'POST',
  headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await handler(req(via,'bad'))).status,401);assert.equal((await handler(req(via,'anon'))).status,401);
 assert.equal((await handler(req({...via,rideHistory:[]}))).status,400);assert.equal(calls.length,0);
 const response=await handler(req(via));assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal((await response.json()).routes.length,1);
});
test('route metrics, GPX and local overlap handle missing elevations and nearby lines',()=>{
 const line=[[4.4,52.07,10],[4.401,52.07,15],[4.402,52.07,12]];
 assert.equal(routeMetrics(line).ascentM,5);
 assert.equal(routeMetrics([[4.4,52.07],[4.401,52.07]]).ascentM,null);
 assert.match(routeGpx({coordinates:line}),/<trkpt lat="52.07" lon="4.4"><ele>10<\/ele>/);
 assert.equal(estimateUnseenFraction(line,[line.map(p=>p.slice(0,2))]),0);
 assert.equal(estimateUnseenFraction(line,[[[5,52],[5.01,52]]]),100);
 assert.equal(estimateUnseenFraction(line,[]),null);
});
