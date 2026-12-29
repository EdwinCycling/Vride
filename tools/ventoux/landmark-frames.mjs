// Camera stations for real WebGL landmark captures. No capture data is shipped.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {WORLD_MAP_GRAPH,selectWorldExpeditionGraph} from '../../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../../assets/world-route-geometry.js';
import {routeLegs,VENTOUX_ROUTES} from '../../assets/ventoux-runtime/study-model.mjs';
import {locateTomSimpsonMemorial,locateCalculatedClimbStones,locateVentouxSummitSign} from '../../assets/ventoux-runtime/road-markers.mjs';

const root=new URL('../../assets/ventoux-runtime/',import.meta.url);
const data=JSON.parse(readFileSync(new URL('compiled/compiled.json',root)));
const gateway=buildWorldRouteGeometry(selectWorldExpeditionGraph(WORLD_MAP_GRAPH,new Set()))
  .nodes.find(n=>n.id==='border-pienza-south-junction');
const offset=[gateway.worldPosition[0]-1600,gateway.worldPosition[1]-600];
function height(x,z){
  const east=data.origin[0]+x,north=data.origin[1]-z,ex=Math.floor(east/1000),ny=Math.floor(north/1000)+1;
  const bytes=gunzipSync(readFileSync(new URL('refined/'+String(ex).padStart(4,'0')+'_'+ny+'.u16z',root)));
  const u=(east-ex*1000)/2,v=(ny*1000-north)/2,i=Math.min(499,Math.floor(u)),j=Math.min(499,Math.floor(v));
  const fx=u-i,fy=v-j,at=(a,b)=>bytes.readUInt16LE((b*501+a)*2)/10;
  return at(i,j)*(1-fx)*(1-fy)+at(i+1,j)*fx*(1-fy)+at(i,j+1)*(1-fx)*fy+at(i+1,j+1)*fx*fy;
}
function station(id,site){
  const route=routeLegs(data,VENTOUX_ROUTES.find(r=>r.id===id));
  const edgeId=site.edgeId??'ventoux-road-6';
  const leg=route.legs.find(l=>l.edge.id===edgeId);
  if(!leg)throw Error('Missing capture road '+edgeId);
  return leg.start+(leg.reverse?leg.edge.lengthMeters-site.station:site.station);
}
const simpson=locateTomSimpsonMemorial(data.origin,data.edges);
const climb=locateCalculatedClimbStones(data).find(s=>s.routeId==='bedoin-up'&&s.summit==='3 km');
const summit=locateVentouxSummitSign(data);
const up=routeLegs(data,VENTOUX_ROUTES.find(r=>r.id==='bedoin-up'));
const frame=(name,id,site,distance,targetHeight,look=true)=>({name,trial:'tt-ventoux-'+id,distance,
  look:look?[site.x+offset[0],height(site.x,site.z)+targetHeight,site.z+offset[1]]:null});
function detail(name,site,distance,targetHeight,range){
  const f=frame(name,'bedoin-up',site,distance,targetHeight);
  const x=site.x+Math.sin(site.angle)*range,z=site.z+Math.cos(site.angle)*range;
  f.eye=[x+offset[0],height(x,z)+1.55,z+offset[1]];return f;
}
const frames=[
  frame('simpson-omhoog','bedoin-up',simpson,station('bedoin-up',simpson)-10,1.3),
  frame('simpson-rijrichting','bedoin-up',simpson,station('bedoin-up',simpson)-25,1.3,false),
  frame('klimbord','bedoin-up',climb,climb.station-7,.5),
  frame('topbord','bedoin-up',summit,up.lengthMeters-45,2.1),
  frame('simpson-omlaag','bedoin-down',simpson,station('bedoin-down',simpson)-10,1.3),
  detail('simpson-detail',simpson,station('bedoin-up',simpson)-10,1.3,5),
  detail('klimbord-detail',climb,climb.station-7,.5,2.4),
  detail('topbord-detail',summit,up.lengthMeters-45,2.1,5)
];
console.log(JSON.stringify(frames));
