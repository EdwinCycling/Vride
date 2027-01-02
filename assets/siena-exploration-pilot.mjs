import {createWorldRouteRuntime} from './world-route-runtime.js';
import {sienaStudyHeight,createSienaMappedStudy} from './landscape-objects/siena-campo-kit.mjs';
import {roadDressing,installWorldRoadDressing} from './world-road-materials.js';
export const SIENA_PILOT_ID='siena-exploration-pilot';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function validate(source,pilot){
 if(source?.schema!=='vride.siena.city.study.v1'||pilot?.schema!=='vride.siena.exploration.pilot.v1'||pilot.status!=='HOLD'||pilot.race2021||pilot.publicGraph||pilot.trainersEnabled||!pilot.ridePreviewOnly||pilot.actualRoadWidthVerified||pilot.actualRoadGradeVerified)throw Error('Alleen afgeschermde Siena-voorverkenning toegestaan');
 const d=pilot.design,path=pilot.path;if(!Array.isArray(path)||path.length<2||d.lengthM<425||d.lengthM>450||d.virtualClearWidthM!==2.4||d.minPavingBoundaryM<1.2||d.minMappedFootprintClearanceM<1.2||d.groundSurfaceOffsetM!==.04)throw Error('Siena rijlijn of vrije ruimte ontbreekt');
 const y0=sienaStudyHeight(source,0,0);
 if(Math.abs(y0-d.groundYDatumM)>1e-6||path[0].stationM!==0||Math.abs(path.at(-1).stationM-d.lengthM)>1e-6)throw Error('Siena bronreferentie wijkt af');
 for(let i=0;i<path.length;i++){
  const r=path[i],h=sienaStudyHeight(source,...r.xz);if(!Number.isFinite(h)||Math.abs(h-y0+.04-r.surfaceYM)>1e-6)throw Error('Siena oppervlakcontact wijkt af');
  if(i){const a=path[i-1],len=Math.hypot(r.xz[0]-a.xz[0],r.xz[1]-a.xz[1]);if(len<=0||Math.abs(r.stationM-a.stationM-len)>1e-6||len>.351)throw Error('Ongeldige Siena rijafstand');}
 }
 return {path,d,y0};
}
// Finite current-paving exploration only: same existing world route runtime,
// exact visual DTM triangles for simulated ride height; no trainer or race API.
export function createSienaExplorationRuntime(source,pilot){
 const {path,d,y0}=validate(source,pilot),length=d.lengthM;
 function pos(distance){
  const m=clamp(distance,0,length);let lo=1,hi=path.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(path[mid].stationM<m)lo=mid+1;else hi=mid;}
  const a=path[lo-1],b=path[lo],t=(m-a.stationM)/(b.stationM-a.stationM),x=a.xz[0]+(b.xz[0]-a.xz[0])*t,z=a.xz[1]+(b.xz[1]-a.xz[1])*t;
  return {x,z,y:sienaStudyHeight(source,x,z)-y0+.04};
 }
 function gradeAt(m){const a=clamp(m-2,0,length),b=clamp(m+2,0,length);return b>a?100*(pos(b).y-pos(a).y)/(b-a):0;}
 function curveRadiusAt(m){const a=pos(m-1),b=pos(m),c=pos(m+1),ab=Math.hypot(b.x-a.x,b.z-a.z),bc=Math.hypot(c.x-b.x,c.z-b.z),ac=Math.hypot(c.x-a.x,c.z-a.z),cross=Math.abs((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x));return cross>1e-8&&ab>1e-5&&bc>1e-5 ? ab*bc*ac/(2*cross):Infinity;}
 function speedLimitAt(m){let radius=Infinity;for(let i=0;i<=6;i++)radius=Math.min(radius,curveRadiusAt(m+i));return Math.min(d.virtualSpeedCapKmh,Math.sqrt(1.6*radius)*3.6);}
 function frameAt(m){const p=pos(m),a=pos(m-.75),b=pos(m+.75),dx=b.x-a.x,dz=b.z-a.z,h=Math.hypot(dx,dz);return {...p,tx:dx/h,tz:dz/h,grade:gradeAt(m),curveRadiusM:curveRadiusAt(m),speedLimitKmh:speedLimitAt(m),stationM:clamp(m,0,length)};}
 const first=pos(0),last=pos(length),start='siena-pilot-start',finish='siena-pilot-finish',edge=SIENA_PILOT_ID+':mapped-current-paving';
 const graph={nodes:[{id:start,x:first.x,y:first.z,elevationMeters:first.y+y0},{id:finish,x:last.x,y:last.z,elevationMeters:last.y+y0}],segments:[{id:edge,name:pilot.title,kind:'gpx-route',from:start,to:finish,lengthMeters:length,mapPoints:path.map(r=>r.xz),elevationProfile:path.map(r=>[r.stationM,r.surfaceYM+y0]),nativePoseAt:pos,nativeGradeAt:gradeAt,canonicalElevationAt:m=>pos(m).y+y0,roadFinish:'paris-setts',surfaceKind:'cobbles',nativeRouteSection:true,allowedDirections:{forward:true,reverse:false}}],junctions:[]};
 const runtime=createWorldRouteRuntime({graph,startNodeId:start,finite:true,raceMode:false,itinerary:[{edgeId:edge,fromNodeId:start}]});
 return {status:'HOLD',graph,lengthM:length,frameAt,gradeAt,speedLimitAt,sampleAt:runtime.sampleAt,sampleSurfaceAt:runtime.sampleSurfaceAt,getState:runtime.getState,advance:runtime.advance};
}
// Source-clipped approach pavement only, not a second plaza/terrain. Paving
// vertices and rider reference exactly the same central mapped Siena ground function.
export function createSienaExplorationScene(T,source,pilot,{masonryMaps=null}={}){
 const runtime=createSienaExplorationRuntime(source,pilot),mapped=createSienaMappedStudy(T,source,'near',{masonryMaps,astraDetails:true}),group=mapped.group;
 const historic=group.children.find(o=>o.name==='Historic mapped axis diagnostic');if(historic)historic.visible=false;
 const p=pilot.approachPaving,positions=p.vertices.flat(),uv=p.vertices.flatMap(([x,,z])=>[x,z]),g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const kind=roadDressing({id:'siena-casato-pilot',roadFinish:'paris-setts',kind:'road'});g.setAttribute('aRoadDressing',new T.Float32BufferAttribute(p.vertices.flatMap(([x,,z])=>[x,z,1,kind]),4));g.setIndex(p.triangles.flat());g.computeVertexNormals();
 const material=new T.MeshStandardMaterial({color:0x9e9184,roughness:.92,side:T.DoubleSide}),maps=new Set();installWorldRoadDressing(T,material,{finish:kind,detail:100});const compile=material.onBeforeCompile;material.onBeforeCompile=function(shader,renderer){compile.call(this,shader,renderer);for(const k of ['roadFinishAlbedo','roadFinishBump'])if(shader.uniforms[k]?.value)maps.add(shader.uniforms[k].value);};
 const approach=new T.Mesh(g,material);approach.name='Casato di Sotto current mapped setts';approach.receiveShadow=true;group.add(approach);
 const square=group.children.find(o=>o.name==='Piazza del Campo mapped shell');if(!square){g.dispose();material.dispose();mapped.dispose();throw Error('Gedeelde Piazza bestrating ontbreekt');}
 group.name='Siena eerste voorverkenning (private HOLD)';group.userData.sienaPilot={routeM:runtime.lengthM,sourceOwned:true,notRace:true,virtualOnly:true,trainer:false};
 return {group,runtime,mapped,approach,square,groundY:mapped.groundY,setDetailCamera:mapped.setDetailCamera,dispose(){approach.removeFromParent();g.dispose();material.dispose();for(const t of maps)t.dispose();mapped.dispose();}};
}
