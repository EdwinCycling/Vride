import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {anticipateRearAbort,riderLaneStep,sideBySideBound,optimisticRightLaneLimit} from '../assets/landscape-objects/herriot/overtake-abort-policy.mjs';
import {fitRoadbed,roadHalfWidthForKind} from '../assets/world-roadbed.js';
import {herriotRelief,shapeHerriotRoadHeight} from '../assets/james-herriot-terrain.mjs';
import {herriotWaterProtection,buildHerriotWaterTerrain} from '../assets/james-herriot-water.mjs';
import {buildStelvioRoadSupports} from '../assets/stelvio-road-support.js';
import {createScenePlacementProbe} from '../assets/landscape-objects/scene-placement-probe.mjs';
import {ObjectIndex,overlaps} from '../assets/landscape-objects/placement-engine.mjs';
import {herriotPlacementSites,planHerriotLandscape} from '../assets/landscape-objects/herriot-placement.mjs';
import {herriotFieldSites} from '../assets/landscape-objects/herriot-field-sites.mjs';
import {herriotCrossFieldSites} from '../assets/landscape-objects/herriot-cross-field-sites.mjs';
import {herriotFleetMossSites} from '../assets/landscape-objects/herriot-fleet-moss-sites.mjs';
import {herriotPastureBoundarySites,herriotWensleyEnclosureSites} from '../assets/landscape-objects/herriot-pasture-boundary-sites.mjs';
import {createHerriotPrivateMouth,HERRIOT_PRIVATE_MOUTH,HERRIOT_WENSLEY_MOUTH} from '../assets/landscape-objects/herriot-private-road-mouth.mjs';
import {planHerriotPrivateRoads} from '../assets/landscape-objects/herriot-private-roads.mjs';
import fs from 'node:fs';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {makeRoadSamples,makeRoadIndex} from '../assets/world-roadbed.js';
import {createWorldRoadLayout,createWorldRideSurface} from '../assets/ride-surface.js';
import {HERRIOT_PADS} from '../assets/james-herriot-pads.mjs';
import {herriotCrossingFrames} from '../assets/james-herriot-water.mjs';
import {sourceSampler} from '../assets/landscape-objects/placement-context.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url))),graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map(),sampleHeight=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)};
const samples=makeRoadSamples(graph.segments,sampleHeight),physical=samples.filter(p=>p.segmentId.startsWith('herriot-')),roads=makeRoadIndex(samples),frames=herriotCrossingFrames(samples),at=sourceSampler(physical),edges=graph.segments.filter(e=>e.id.startsWith('herriot-')&&e.roadFinish==='weathered-asphalt'),surfaces=createWorldRideSurface(new Map(edges.map(e=>[e.id,createWorldRoadLayout(e,sampleHeight)])));
const policies={length:180,guard:25,junctionMargin:65,bridgeMargin:45,privateEntranceMargin:30,gradeMax:.04,headingChange20Max:Math.PI/45,totalHeadingMax:Math.PI/6,carLane:1.4,playerLeftMax:-1.6,playerHalf:.45,bodyPassingGap:1.5,paddedEdgeMargin:.10};
const models=[{asset:manifest.assets.find(a=>a.id==='yorkshire.1940.seven'),trackHalf:.589,axleHalf:.954},{asset:manifest.assets.find(a=>a.id==='yorkshire.1940.van'),trackHalf:.71,axleHalf:1.174}];
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a.tx*b.tx+a.tz*b.tz)));
const surf=(edge,m,lane,dir=1)=>surfaces.sample({id:edge.id,ratio:m/edge.lengthMeters,direction:dir},lane,{});
function blockedStations(edge){const out=[];for(const p of HERRIOT_PADS){if(!p.access)continue;const n=roads.nearest(p.access.x,p.access.z,40);if(n&&samples[n.i]?.segmentId===edge.id)out.push({station:n.segmentProgressMeters,id:p.anchor});}for(const f of frames)if(f.segmentId===edge.id)out.push({station:f.station,id:f.id,margin:policies.bridgeMargin+f.deckLengthMeters/2});return out;}
function geometry(edge,start,model,blocked){const end=start+policies.length,g0=start-policies.guard,g1=end+policies.guard;if(g0<policies.junctionMargin||g1>edge.lengthMeters-policies.junctionMargin)return {reason:'junction margins'};const nearOwner=blocked.find(o=>o.station+(o.margin??policies.privateEntranceMargin)>=g0&&o.station-(o.margin??policies.privateEntranceMargin)<=g1);if(nearOwner)return {reason:'existing crossing/drive',owner:nearOwner};const half=edge.roadWidthMeters/2,asset=model.asset,w=(asset.max[0]-asset.min[0])/2,edgeMargin=half-policies.carLane-asset.clearance[0]/2;if(edgeMargin<policies.paddedEdgeMargin)return {reason:'road width',edgeMargin};const gap=policies.carLane-policies.playerLeftMax-w-policies.playerHalf;if(gap<policies.bodyPassingGap)return {reason:'passing gap',gap};
 let maxGrade=0,maxTurn=0,maxAngle=0,maxClamp=0,maxWheelPlane=0,minMargin=Infinity;const anchor=surf(edge,g0,0);if(!anchor)return {reason:'missing road'};for(let m=g0;m<=g1;m+=2){const p=surf(edge,m,0),a=surf(edge,m-5,0),b=surf(edge,m+5,0),c=surf(edge,m-10,0),d=surf(edge,m+10,0);if(!p||!a||!b||!c||!d)return {reason:'missing road'};maxGrade=Math.max(maxGrade,Math.abs(b.y-a.y)/10);maxTurn=Math.max(maxTurn,angle(c,d));maxAngle=Math.max(maxAngle,angle(anchor,p));if(maxGrade>policies.gradeMax)return {reason:'grade',maxGrade};if(maxTurn>policies.headingChange20Max||maxAngle>policies.totalHeadingMax)return {reason:'curve',maxTurn,maxAngle};
   for(const direction of [1,-1])for(const lane of [-policies.carLane,0,policies.carLane]){const r=surf(edge,m,lane,direction);if(!r)return {reason:'missing lane'};maxClamp=Math.max(maxClamp,Math.abs(r.lane-lane));const corners=[];for(const u of [-model.trackHalf,model.trackHalf])for(const v of [-model.axleHalf,model.axleHalf]){const xx=r.x-r.tz*u+r.tx*v,zz=r.z+r.tx*u+r.tz*v,nearest=roads.nearest(xx,zz,40);if(!nearest||samples[nearest.i]?.segmentId!==edge.id)return {reason:'other physical road'};const h=surfaces.heightAt(r,xx,zz,r.y);if(!Number.isFinite(h))return {reason:'wheel outside road surface'};const margin=half-nearest.d;minMargin=Math.min(minMargin,margin);if(margin<.25)return {reason:'wheel edge margin',minMargin};corners.push(h);}maxWheelPlane=Math.max(maxWheelPlane,Math.abs(corners[0]+corners[3]-corners[1]-corners[2])/4);if(maxClamp>.02||maxWheelPlane>.03)return {reason:'clamped lane/uneven wheel plane',maxClamp,maxWheelPlane};}
 }
 return {reason:'source geometry pass',start,end,edge:edge.id,assetId:asset.id,maxGrade,maxTurnDeg:maxTurn*180/Math.PI,maxAngleDeg:maxAngle*180/Math.PI,maxClamp,maxWheelPlane,minMargin,edgeMargin,passingGap:gap};
}
const result=[];for(const edge of edges){const blocked=blockedStations(edge);for(const model of models){const reasons={},passes=[];for(let s=90;s<=edge.lengthMeters-90-policies.length;s+=10){const r=geometry(edge,s,model,blocked);if(r.reason==='source geometry pass')passes.push(r);else reasons[r.reason]=(reasons[r.reason]??0)+1;}result.push({edge:edge.id,assetId:model.asset.id,roadWidth:edge.roadWidthMeters,reasons,passCount:passes.length,passes});}}
const edgeMap=new Map(graph.segments.map(e=>[e.id,e]));
const near=(x,z)=>roads.nearest(x,z,60),width=p=>samples[p?.i]?.roadWidthMeters??2*roadHalfWidthForKind(p?.kind);
function roadY(x,z,segment){const n=near(x,z),e=edgeMap.get(segment);if(!n||samples[n.i]?.segmentId!==segment||!e)return NaN;return surfaces.sample({id:segment,ratio:n.segmentProgressMeters/e.lengthMeters,direction:1},n.side,{})?.y??NaN;}
const natural=(x,z)=>{const raw=herriotRelief(x,z),n=roads.nearest(x,z,110);if(!n)return raw;const t=Math.max(0,Math.min(1,(n.d-18)/92)),k=t*t*(3-2*t);return (n.y-.6)*(1-k)+raw*k;};
const placeSets=[herriotPlacementSites(physical,frames,manifest),herriotFleetMossSites(physical,manifest),herriotFieldSites(physical,manifest),herriotCrossFieldSites(physical,manifest)];
const pastures=herriotPastureBoundarySites(physical,manifest),enclosure=herriotWensleyEnclosureSites(physical,manifest);
const privateSpecs=[HERRIOT_PRIVATE_MOUTH,HERRIOT_WENSLEY_MOUTH];
function fixture(segment,s,step,phase,radius=550){
 const f=at(segment,s),n=Math.ceil(2*radius/step)+2,size=n*step,cx=f.x+phase*step,cz=f.z+(.123+phase*.731)*step,origin=-size/2,x0=cx+origin,z0=cz+origin,grid=new Float32Array((n+1)**2);for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)grid[z*(n+1)+x]=natural(x0+x*step,z0+z*step);
 fitRoadbed({heights:grid,gridSize:n,worldSize:size,samples:samples.map(p=>({...p,x:p.x-cx,z:p.z-cz}))});
 const coarseHeightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step;if(fx<0||fz<0||fx>n||fz>n)return NaN;const ix=Math.min(n-1,Math.max(0,Math.floor(fx))),iz=Math.min(n-1,Math.max(0,Math.floor(fz))),u=Math.max(0,Math.min(1,fx-ix)),v=Math.max(0,Math.min(1,fz-iz));const a=grid[iz*(n+1)+ix],b=grid[(iz+1)*(n+1)+ix],c=grid[(iz+1)*(n+1)+ix+1],d=grid[iz*(n+1)+ix+1];return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);};
 const insideGrid=(x,z,m=60)=>x>=x0+m&&z>=z0+m&&x<=x0+size-m&&z<=z0+size-m;
 const rel=p=>Math.hypot(p.x-f.x,p.z-f.z)<radius-50&&insideGrid(p.x,p.z),pads=HERRIOT_PADS.filter(rel),fine=frames.filter(rel),refinements=privateSpecs.map(spec=>createHerriotPrivateMouth({samples,pads,nearest:roads.nearest,roadSurfaceY:(x,z,_frame,id)=>roadY(x,z,id),spec})).filter(Boolean);
 const geo=new T.BufferGeometry();for(const [name,size] of [['color',3],['aMix',2],['aShade',1]])geo.setAttribute(name,new T.BufferAttribute(new Float32Array((n+1)**2*size).fill(name==='aMix'?0:1),size));
 const mesh=buildHerriotWaterTerrain({THREE:T,frames:fine,pads,coarseGeometry:geo,coarseGrid:{x0,z0,step,nx:n,nz:n},coarseHeightAt,roadHeightAt:(x,z,y)=>shapeHerriotRoadHeight(x,z,y,roads.nearest,samples),localRefinements:refinements});
 const base=(x,z)=>mesh.heightAt(x,z)??coarseHeightAt(x,z),supports=buildStelvioRoadSupports({samples:physical.filter(p=>Math.hypot(p.x-f.x,p.z-f.z)<radius+50&&insideGrid(p.x,p.z,80)),index:roads,groundHeight:base,dryLandAt:(x,z)=>herriotWaterProtection(frames,x,z,2)<=.03});
 const scene=new T.Scene();for(const support of supports){if(!support.positions.length)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(support.positions,3));g.setIndex(new T.BufferAttribute(support.indices,1));const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));m.name='Earth and stone road support '+support.segmentId;scene.add(m);}
 const probe=createScenePlacementProbe(T,scene,{areas:[{x:f.x,z:f.z,radius:Math.max(300,radius-250)}],herriotSupport:true}),walkGround=(x,z)=>{const h=base(x,z);return Math.max(h,probe.supportHeightAt(x,z,h)??h);};
 const env={index:new ObjectIndex(),ground:base,walkGround,water:(x,z)=>herriotWaterProtection(frames,x,z,2)>.03,obstacleAt:(x,z,lo,hi,y)=>probe(x,z,lo,hi,{groundContact:true,groundY:Number.isFinite(y)?y:base(x,z)}),walkMargin:1.5,roadSurfaceY:(x,z,_f,id)=>roadY(x,z,id),roadDistance:(x,z)=>{const n=near(x,z);return n?Math.max(0,n.d-width(n)/2):100}};
 const plans=placeSets.map(sites=>planHerriotLandscape(sites.filter(rel),physical,manifest,env,'autumn')),owners=plans.flatMap(q=>q.items),ownerAllowlist=refinements.map(m=>JSON.stringify([m.segment,m.ownerAnchor])),mouthStationByOwner=Object.fromEntries(refinements.map((m,i)=>[ownerAllowlist[i],m.station]));const privatePaths=ownerAllowlist.length?planHerriotPrivateRoads({samples:physical,pads,owners,manifest,env:{...env,ground:walkGround},ownerAllowlist,mouthStationByOwner}).items:[];
 const pasturePlan=planHerriotLandscape(pastures.filter(s=>s.path.some(rel)),physical,manifest,env,'autumn');owners.push(...pasturePlan.items);
 const walls=planHerriotLandscape(enclosure.walls.filter(s=>s.path.some(rel)),physical,manifest,env,'autumn');owners.push(...walls.items);if(walls.items.length){const sheep=planHerriotLandscape(enclosure.sheep.filter(rel),physical,manifest,env,'autumn');owners.push(...sheep.items);}
 return {env,owners,base,mesh,privatePaths};
}


const worldSite=result.find(r=>r.edge==='herriot-upper-dale'&&r.assetId==='yorkshire.1940.seven')?.passes.find(p=>p.start===1180);if(!worldSite)throw Error('Previously eligible source site is no longer available');
function visible(t,edge,from,to){const n=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z));for(let i=1;i<n;i++){const f=i/n,x=from.x+(to.x-from.x)*f,z=from.z+(to.z-from.z)*f,y=from.y+(to.y-from.y)*f,r=near(x,z);let g=t.base(x,z);if(r&&r.d<=width(r)/2&&samples[r.i]?.segmentId===edge.id)g=Math.max(g,roadY(x,z,edge.id));if(!Number.isFinite(g)||g>y-.10||t.env.water(x,z)||t.owners.some(o=>Number.isFinite(o.height)&&o.height>0&&y>=o.y-.1&&y<=o.y+o.height+.1&&overlaps({x,z,width:.12,depth:.12,yaw:0},{...o,yaw:o.yaw??0},.05)))return false;}return true;}
const smooth=u=>{const a=Math.max(0,Math.min(1,u));return a*a*(3-2*a);};
function laneAt(t){return t<3?-1.4+2.8*smooth(t/3):t<=10.5?1.4:1.4-2.8*smooth((t-10.5)/3);}
function timed(t,edge,dir,speed,site,trace=null){const driveStart=dir===1?site.start+5:site.end-5,carSpeed=speed+4,simTime=trace?.at(-1).sec??13.5,model=models[0],playerLane=-1.75;
 const frame=sec=>{if(!trace)return {carTravel:carSpeed*sec,playerTravel:speed*sec,lane:laneAt(sec)};const k=Math.max(0,Math.min(trace.length-1,sec*10)),a=trace[Math.floor(k)],b=trace[Math.min(trace.length-1,Math.ceil(k))],f=k%1;const q=Object.fromEntries(['carTravel','playerTravel','lane'].map(key=>[key,a[key]+(b[key]-a[key])*f]));if(Number.isFinite(a.playerLane)&&Number.isFinite(b.playerLane))q.playerLane=a.playerLane+(b.playerLane-a.playerLane)*f;return q;};
 const carAt=sec=>{const f=frame(sec);return surf(edge,driveStart+dir*f.carTravel,f.lane,dir);};let minPassGap=Infinity,minBodyEdge=Infinity,maxPlane=0,maxTerrainIntrusion=0,minFrontGap=Infinity,minRearGap=Infinity,maxYawDiff=0,steps=0;const actual=[];
 for(let k=0;k<=Math.round(simTime*10);k++){const sec=k/10,car=carAt(sec),f=frame(sec),carM=driveStart+dir*f.carTravel,playerM=driveStart+dir*(22+f.playerTravel),rider=surf(edge,playerM,Number.isFinite(f.playerLane)?f.playerLane:playerLane,dir);if(!car||!rider||carM<site.start||carM>site.end)return {reason:'outside measured event interval',sec};const before=carAt(Math.max(0,sec-.05)),after=carAt(Math.min(simTime,sec+.05)),dx=after.x-before.x,dz=after.z-before.z,L=Math.hypot(dx,dz),tx=dx/L,tz=dz/L,yaw=Math.atan2(tx,tz),heading=Math.atan2(car.tx,car.tz);maxYawDiff=Math.max(maxYawDiff,Math.acos(Math.max(-1,Math.min(1,tx*car.tx+tz*car.tz))));
  const body={x:car.x,z:car.z,width:model.asset.clearance[0],depth:model.asset.clearance[1],yaw},hit=t.env.index.conflict(body,.10);if(hit)return {reason:'existing owner envelope',sec,hit};const corners=[];for(const u of [-model.trackHalf,model.trackHalf])for(const v of [-model.axleHalf,model.axleHalf]){const xx=car.x-tz*u+tx*v,zz=car.z+tx*u+tz*v,y=surfaces.heightAt(car,xx,zz,car.y);if(!Number.isFinite(y))return {reason:'wheel invalid',sec};const ground=t.env.walkGround(xx,zz);if(!Number.isFinite(ground)||ground>y+.02)return {reason:'terrain intrudes wheel',sec,ground,y};maxTerrainIntrusion=Math.max(maxTerrainIntrusion,ground-y);corners.push(y);}maxPlane=Math.max(maxPlane,Math.abs(corners[0]+corners[3]-corners[1]-corners[2])/4);if(maxPlane>.03)return {reason:'wheel support plane',sec,maxPlane};
  for(const u of [-model.asset.clearance[0]/2,model.asset.clearance[0]/2])for(const v of [-model.asset.clearance[1]/2,model.asset.clearance[1]/2]){const xx=car.x-tz*u+tx*v,zz=car.z+tx*u+tz*v,n=near(xx,zz);if(!n||samples[n.i]?.segmentId!==edge.id)return {reason:'body spans another physical owner',sec};const m=edge.roadWidthMeters/2-n.d;minBodyEdge=Math.min(minBodyEdge,m);if(m<.10)return {reason:'full padded body edge margin',sec,m};const ground=t.env.walkGround(xx,zz),h=surfaces.heightAt(car,xx,zz,car.y);if(!Number.isFinite(h)||!Number.isFinite(ground)||ground>h+.02||t.env.water(xx,zz))return {reason:'body terrain/edge',sec};}
  // Project actual rotated vehicle bounding corners in the cyclist's travelling frame.
  const rel=[];for(const u of [model.asset.min[0],model.asset.max[0]])for(const v of [model.asset.min[2],model.asset.max[2]]){const xx=car.x-tz*u+tx*v-rider.x,zz=car.z+tx*u+tz*v-rider.z;rel.push({along:xx*rider.tx+zz*rider.tz,lateral:-xx*rider.tz+zz*rider.tx});}const amin=Math.min(...rel.map(p=>p.along)),amax=Math.max(...rel.map(p=>p.along)),lmin=Math.min(...rel.map(p=>p.lateral));const abortState=trace?.[k]?.state;if(abortState==='returnBehind'&&-1.1-amax<8||abortState==='returnAhead'&&amin-1.1<8)return {reason:'unsafe swept longitudinal merge gap',sec,abortState,amin,amax};if(amax< -1.1){if(sec<=3)minRearGap=Math.min(minRearGap,-1.1-amax);}else if(amin>1.1){if(sec>=10.5)minFrontGap=Math.min(minFrontGap,amin-1.1);}else{const gap=lmin-policies.playerHalf;minPassGap=Math.min(minPassGap,gap);if(gap<policies.bodyPassingGap)return {reason:'actual passing clearance',sec,gap};}
  if(k%10===0){const view=visible(t,edge,{...car,y:car.y+1.2},{...rider,y:rider.y+1.6});if(!view)return {reason:'driver/rider source visibility',sec};actual.push({sec,carM,playerM,lane:car.lane,carXYZ:[car.x,car.y,car.z],playerXYZ:[rider.x,rider.y,rider.z]});}steps++;
 }
 return {reason:'timed physical source pass',direction:dir,riderSpeed:speed,carSpeed,steps,minPassGap,minBodyEdge,maxPlane,minFrontGap,minRearGap,maxYawDiffDeg:maxYawDiff*180/Math.PI,actual,...(trace?{abortFinal:trace.at(-1)}:{})};
}
// Fixed-left source-only acceleration-abort validation. The controller must never write rider controls.
// A driver cancels the planned pass when the rider accelerates; while alongside it holds the right lane until a verified longitudinal gap, never cuts in or disappears.
function canReturnAhead(relative,carSpeed,riderSpeed){if(relative<14)return false;let d=relative,v=carSpeed,w=riderSpeed;for(let i=0;i<40;i++){v=Math.min(12,v+.1);w=Math.min(20,w+.3);d+=(v-w)*.1;if(d<12)return false;}return true;}
function accelerationTrace(trigger,{base=6,acceleration=2,cap=14}={}){let v=base+4,carTravel=0,playerTravel=0,state='nominal',transition=null,lane=-1.4,finishAt=null;const out=[];for(let k=0;k<=240;k++){const sec=k/10,riderSpeed=Math.min(cap,base+Math.max(0,sec-trigger)*acceleration),rel=carTravel-playerTravel-22;
 if(sec>=trigger&&state==='nominal'){if(rel<=-12){state='returnBehind';transition={at:sec,from:lane,to:-1.4,duration:6};finishAt=sec+6;}else if(canReturnAhead(rel,v,riderSpeed)){state='returnAhead';transition={at:sec,from:lane,to:-1.4};finishAt=sec+3;}else{state='holdRight';transition={at:sec,from:lane,to:1.4};}}
 if(state==='holdRight'&&rel<=-12&&v<riderSpeed){state='returnBehind';transition={at:sec,from:lane,to:-1.4,duration:6};finishAt=sec+6;}
 const target=state==='nominal'?base+4:state==='returnAhead'?12:Math.max(3,Math.min(6,riderSpeed-3));v+=Math.max(-2.2*.1,Math.min(1.0*.1,target-v));lane=state==='nominal'?laneAt(sec):transition.from+(transition.to-transition.from)*smooth((sec-transition.at)/(transition.duration??3));out.push({sec,carTravel,playerTravel,lane,carSpeed:v,riderSpeed,relative:rel,state});if(finishAt!==null&&sec>=finishAt){if(state==='returnBehind'&&rel>-10||state==='returnAhead'&&rel<12)return {reason:'merge insufficient longitudinal clearance',trace:out};return {reason:'complete',trace:out};}carTravel+=v*.1;playerTravel+=riderSpeed*.1;}
 return {reason:'abort not completed in 24 seconds',trace:out};}
// Natural continuation only: verify ordinary left-lane driving without pass/merge after the event.
function normalRoadPose(t,edge,m){const car=surf(edge,m,-1.4,-1),a=models[0];if(!car)return false;const yaw=Math.atan2(car.tx,car.tz),box={x:car.x,z:car.z,width:a.asset.clearance[0],depth:a.asset.clearance[1],yaw};if(t.env.index.conflict(box,.10))return false;for(const u of [-a.asset.clearance[0]/2,a.asset.clearance[0]/2])for(const v of [-a.asset.clearance[1]/2,a.asset.clearance[1]/2]){const xx=car.x-car.tz*u+car.tx*v,zz=car.z+car.tx*u+car.tz*v,n=near(xx,zz),h=surfaces.heightAt(car,xx,zz,car.y);if(!n||samples[n.i]?.segmentId!==edge.id||edge.roadWidthMeters/2-n.d<.10||!Number.isFinite(h)||t.env.walkGround(xx,zz)>h+.02||t.env.water(xx,zz))return false;}return car;}
function exitSight(t,edge,speed){const carSpeed=speed+4,initialCar=worldSite.end-5-carSpeed*13.5,initialRider=worldSite.end-5-22-speed*13.5;let dark=0,last=null;for(let k=0;k<=120;k++){const time=k/4,m=initialCar-carSpeed*time,r=initialRider-speed*time;if(m<850)return {reason:'no verified occlusion before tested source limit',last};const car=normalRoadPose(t,edge,m),player=surf(edge,r,-1.75,-1);if(!car||!player)return {reason:'normal exit source path held',m,time};const canSee=visible(t,edge,{...player,y:player.y+1.6},{...car,y:car.y+models[0].asset.max[1]+.1});dark=canSee?0:dark+1;last={m,r,time,canSee};if(dark>=5)return {reason:'possible natural source occlusion',m,r,time,carSpeed};}return {reason:'no verified occlusion in thirty seconds',last};}
// Post-pass ordinary left-lane continuation: do not inherit the 4% passing
// grade limit for ordinary driving, but retain the separately approved
// moving-vehicle 7% cap; the static manifest placement cap is unchanged.
function continuationPose(t,edge,m,dir=-1,lane=-1.4){
 const car=surf(edge,m,lane,dir),model=models[0],a=surf(edge,m-dir*.25,lane,dir),b=surf(edge,m+dir*.25,lane,dir);
 if(!car||!a||!b||Math.abs(car.lane-lane)>.02)return {ok:false,reason:'road/lane clamp'};
 const dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz),tx=dx/L,tz=dz/L,yaw=Math.atan2(tx,tz);if(!Number.isFinite(yaw))return {ok:false,reason:'road tangent'};
 const full={x:car.x,z:car.z,width:model.asset.clearance[0],depth:model.asset.clearance[1],yaw};if(t.env.index.conflict(full,.10))return {ok:false,reason:'occupied full owner envelope'};
 const grade=Math.abs(b.y-a.y)/L;if(!Number.isFinite(grade)||grade>.07)return {ok:false,reason:'moving road grade >7%',grade};
 let bodyMargin=Infinity,wheelMargin=Infinity,intrusion=-Infinity;const wheels=[];
 const contact=(u,v,min,body)=>{const x=car.x-tz*u+tx*v,z=car.z+tx*u+tz*v,n=near(x,z),y=surfaces.heightAt(car,x,z,car.y),g=t.env.walkGround(x,z);
   if(!n||samples[n.i]?.segmentId!==edge.id)return {ok:false,reason:'another road owner'};
   const margin=edge.roadWidthMeters/2-n.d;if(margin<min)return {ok:false,reason:body?'padded body edge':'wheel edge',margin};
   if(!Number.isFinite(y)||!Number.isFinite(g)||g>y+.02||t.env.water(x,z))return {ok:false,reason:'road/terrain/water support',y,g};
   intrusion=Math.max(intrusion,g-y);if(body)bodyMargin=Math.min(bodyMargin,margin);else wheelMargin=Math.min(wheelMargin,margin);
   return {ok:true,y,x,z};};
 for(const u of [-model.trackHalf,model.trackHalf])for(const v of [-model.axleHalf,model.axleHalf]){const p=contact(u,v,.25,false);if(!p.ok)return p;wheels.push(p.y);}
 const plane=Math.abs(wheels[0]+wheels[3]-wheels[1]-wheels[2])/4;if(plane>.03)return {ok:false,reason:'four wheel plane',plane};
 const nx=Math.ceil(model.asset.clearance[0]/.5),nz=Math.ceil(model.asset.clearance[1]/.5);
 for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){const p=contact((i/nx-.5)*model.asset.clearance[0],(j/nz-.5)*model.asset.clearance[1],.10,true);if(!p.ok)return p;}
 const before=surf(edge,m-dir*4,lane,dir),after=surf(edge,m+dir*4,lane,dir),curvature=before&&after?angle(before,after)/8:NaN;
 if(!Number.isFinite(curvature))return {ok:false,reason:'curvature unavailable'};
 return {ok:true,pose:{...car,tx,tz,yaw},grade,bodyMargin,wheelMargin,intrusion,plane,curvature};
}
function fullSourceHidden(t,edge,car,rider,riderAhead){
 const a=models[0].asset,eye={x:rider.x,y:rider.y+1.6,z:rider.z},dx=riderAhead.x-rider.x,dz=riderAhead.z-rider.z,L=Math.hypot(dx,dz);if(L<.01)return null;
 const fx=dx/L,fz=dz/L,roof=[];for(const u of [-a.clearance[0]/2,0,a.clearance[0]/2])for(const v of [-a.clearance[1]/2,0,a.clearance[1]/2])roof.push({x:car.x-car.tz*u+car.tx*v,z:car.z+car.tx*u+car.tz*v,y:car.y+a.max[1]+.2});
 const halfFov=Math.atan(Math.tan(67*Math.PI/360)*1.511111111111111)*180/Math.PI+5;
 const headings=roof.map(q=>Math.atan2(-(q.x-eye.x)*fz+(q.z-eye.z)*fx,(q.x-eye.x)*fx+(q.z-eye.z)*fz)*180/Math.PI);
 if(headings.every(h=>h>halfFov)||headings.every(h=>h< -halfFov))return {kind:'full envelope outside predicted camera',headingMin:Math.min(...headings),headingMax:Math.max(...headings)};
 // A SINGLE terrain cross section must cover all nine roof points, not
 // independent occluding rays, one centre ray or a road disappearing at a limit.
 const n=Math.ceil(Math.hypot(car.x-eye.x,car.z-eye.z));
 for(let i=2;i<n-2;i++){const f=i/n;if(roof.every(q=>{const x=eye.x+(q.x-eye.x)*f,z=eye.z+(q.z-eye.z)*f,y=eye.y+(q.y-eye.y)*f,r=near(x,z);let g=t.base(x,z);if(r&&r.d<=width(r)/2&&samples[r.i]?.segmentId===edge.id)g=Math.max(g,roadY(x,z,edge.id));return Number.isFinite(g)&&g>y+.25;}))return {kind:'full coordinated terrain occlusion',distance:i};}
 return null;
}
function continuationSurvey(t,edge,speed,accelerate=false){
 const carSpeed=speed+4,start=worldSite.end-5-carSpeed*13.5,playerStart=worldSite.end-5-22-speed*13.5,step=.45,n=Math.floor((start-65)/step),metrics={samples:0,minBodyMargin:Infinity,minWheelMargin:Infinity,maxGrade:0,maxPlane:0,maxTerrainIntrusion:-Infinity,maxLateralAcceleration:0};let lastSafe=null,firstHidden=null,hiddenStart=null,hiddenDistance=0,hiddenCount=0,bestGap=0,stop=null;
 for(let i=0;i<=n;i++){
  const m=start-i*step,d=start-m,dAcceleration=(144-carSpeed*carSpeed)/2,v=accelerate?Math.min(12,Math.sqrt(carSpeed*carSpeed+2*d)):carSpeed,time=accelerate?(d<=dAcceleration?v-carSpeed:12-carSpeed+(d-dAcceleration)/12):d/carSpeed,r=playerStart-speed*time,p=continuationPose(t,edge,m);if(!p.ok){stop={m,time,...p};break;}
  const lateralAcceleration=v*v*p.curvature;if(lateralAcceleration>2.5){stop={m,time,reason:'ordinary speed requires bend slowdown',lateralAcceleration};break;}
  metrics.samples++;metrics.minBodyMargin=Math.min(metrics.minBodyMargin,p.bodyMargin);metrics.minWheelMargin=Math.min(metrics.minWheelMargin,p.wheelMargin);metrics.maxGrade=Math.max(metrics.maxGrade,p.grade);metrics.maxPlane=Math.max(metrics.maxPlane,p.plane);metrics.maxTerrainIntrusion=Math.max(metrics.maxTerrainIntrusion,p.intrusion);metrics.maxLateralAcceleration=Math.max(metrics.maxLateralAcceleration,lateralAcceleration);
  bestGap=Math.max(bestGap,r-m);lastSafe={m,r,time,gap:r-m,speed:v};
  // Visibility testing every ~3m and only with real route eye/look-ahead.
  if(i%6===0){const rider=surf(edge,r,-1.75,-1),ahead=surf(edge,r-12,-1.75,-1),w=rider&&ahead&&fullSourceHidden(t,edge,p.pose,rider,ahead);
   if(w){if(!hiddenStart)hiddenStart={m,r,time,witness:w};hiddenDistance=hiddenStart.m-m;hiddenCount++;if(!firstHidden&&hiddenCount>=3&&hiddenDistance>=5)firstHidden={...hiddenStart,confirmedM:m,confirmedTime:time,hiddenDistance};}
   else{hiddenStart=null;hiddenCount=0;hiddenDistance=0;firstHidden=null;}
   // Must continue 20m beyond confirmation while still fully hidden.
   if(firstHidden&&firstHidden.confirmedM-m>=20)return {reason:'source candidate full hidden continuation',riderSpeed:speed,carSpeed,accelerate,start,final:lastSafe,exit:firstHidden,metrics,bestGap,nativeRequired:true};
  }
 }
 return {reason:'HOLD no verified full natural exit',riderSpeed:speed,carSpeed,accelerate,start,lastSafe,stop:stop??{reason:'65m junction margin reached'},metrics,bestGap,firstHidden};
}
if(process.argv.includes('--continuation')||process.argv.includes('--continuation-accelerated')){
 const edge=edgeMap.get(worldSite.edge),reports=[];
 for(const [gridStep,phase] of [[65.21739130434783,.471],[125,.767]]){const t=fixture(edge.id,700,gridStep,phase,1100);reports.push({gridStep,phase,owners:t.owners.map(o=>o.objectId),cases:process.argv.includes('--continuation-accelerated')?[4,6].map(v=>continuationSurvey(t,edge,v,true)):[4,6,8].map(v=>continuationSurvey(t,edge,v))});}
 console.log(JSON.stringify({source:worldSite,qualification:'authored source only; full camera and terrain/owners native recheck required',reports},null,2));process.exit(0);
}

// Fixed-speed target-lane change source traces. If the conservative rear
// merge forecast rejects, do not propose an actual unsafe path. This is
// deliberately not a controller for arbitrary speed/braking changes.
function earlyTargetTrace(trigger,speed,target){let carTravel=0,playerTravel=0,v=speed+4,playerLane=-1.75,lane=-1.4,abort=null,from=null;const out=[];
 for(let k=0;k<=200;k++){
  const sec=k/10;
  if(sec>=trigger&&!abort){abort=anticipateRearAbort({rearCentreGap:22+playerTravel-carTravel,carSpeed:v,riderMinimumSpeed:speed,targetLane:target});if(!abort.approved)return {reason:abort.reason,abort,trace:out};from=lane;}
  if(abort){lane=from+(-1.4-from)*smooth((sec-trigger)/abort.returnSeconds);if(sec>trigger){playerLane=riderLaneStep(riderLaneStep(playerLane,target,.05),target,.05);}}
  else lane=laneAt(sec);
  out.push({sec,carTravel,playerTravel,lane,playerLane,carSpeed:v,riderSpeed:speed,state:abort?'returnBehind':'nominal'});
  if(abort&&sec>=trigger+abort.returnSeconds)return {reason:'completed conditional rear abort',abort,trace:out};
  if(abort)v=Math.max(abort.carTargetSpeed,v-.22);carTravel+=v*.1;playerTravel+=speed*.1;
 }
 return {reason:'did not finish',abort,trace:out};
}
function actualParallelBound(edge,speed,target){
 // At normal pass midpoint longitudinal centres coincide. Generously give
 // the car an instantaneous legal outward jump and 1m/s² acceleration;
 // real car cannot do that, so a failed gap here proves HOLD.
 const driveStart=worldSite.end-5,mid=driveStart-(speed+4)*5.5,limit=optimisticRightLaneLimit(),asset=models[0].asset;let riderLane=-1.75,firstGap=null,intersection=null;
 for(let k=0;k<=20;k++){const time=k*.05;if(k)riderLane=riderLaneStep(riderLane,target,.05);const car=surf(edge,mid-(speed+4)*time-.5*time*time,limit,-1),rider=surf(edge,mid-speed*time,riderLane,-1);if(!car||!rider)return {reason:'actual surface unavailable'};
  const corners=[];for(const u of [asset.min[0],asset.max[0]])for(const v of [asset.min[2],asset.max[2]]){const x=car.x-car.tz*u+car.tx*v-rider.x,z=car.z+car.tx*u+car.tz*v-rider.z;corners.push({along:x*rider.tx+z*rider.tz,lateral:-x*rider.tz+z*rider.tx});}
  const alongMin=Math.min(...corners.map(p=>p.along)),alongMax=Math.max(...corners.map(p=>p.along)),lateralMin=Math.min(...corners.map(p=>p.lateral)),lateralMax=Math.max(...corners.map(p=>p.lateral)),gap=lateralMin-.45,overlap=alongMin<=1.1&&alongMax>=-1.1;
  const state={time,riderLane,carLane:car.lane,alongMin,alongMax,lateralGap:gap};
  if(overlap&&gap<1.5&&!firstGap)firstGap=state;
  if(overlap&&lateralMin<.45&&lateralMax>-.45&&!intersection)intersection=state;
 }
 return {firstGap,intersection,qualification:'optimistic actual source pose bound; not a legal runtime movement'};
}
if(process.argv.includes('--lane-switch')){
 const edge=edgeMap.get(worldSite.edge),reports=[];
 for(const [gridStep,phase] of [[65.21739130434783,.471],[125,.767]]){const t=fixture(edge.id,1270,gridStep,phase),cases=[];
  for(const speed of [4,6,8])for(const target of [0,1.75])for(const trigger of [0,.5,1,1.5,2,2.5,3.5,5.5,8]){const tr=earlyTargetTrace(trigger,speed,target),physical=tr.reason==='completed conditional rear abort'?timed(t,edge,-1,speed,worldSite,tr.trace):null;cases.push({speed,target,trigger,forecast:tr.abort,physical:physical?{reason:physical.reason,minPassGap:physical.minPassGap,minBodyEdge:physical.minBodyEdge,maxPlane:physical.maxPlane,steps:physical.steps,actualLast:physical.actual?.at(-1),sec:physical.sec}:null});}
  reports.push({gridStep,phase,cases});}
 const parallel=[];for(const speed of [4,6,8])for(const target of [0,1.75])parallel.push({speed,target,actual:actualParallelBound(edge,speed,target),bound:sideBySideBound({riderTarget:target})});
 console.log(JSON.stringify({reports,parallel,qualification:'conditional early fixed-speed native source proxy; production HOLD for unrestricted mid-pass lane changes'},null,2));process.exit(0);
}

// Different event: a historical car already well ahead, never overtaking.
// Find real source curvature/horizon witnesses before expensive full sweeps.
function predictedAngle(edge,m,r,dir,lane){const car=surf(edge,m,lane,dir),rider=surf(edge,r,-1.75,dir),ahead=surf(edge,r+12*dir,-1.75,dir);if(!car||!rider||!ahead)return null;const tx=ahead.x-rider.x,tz=ahead.z-rider.z,dx=car.x-rider.x,dz=car.z-rider.z;return Math.abs(Math.atan2(-dx*tz+dz*tx,dx*tx+dz*tz))*180/Math.PI;}
function cheapAheadPath(e,c){const asset=models[0].asset;for(let d=0;d<=Math.abs(c.last.m-c.m0)+.1;d+=2){const m=c.m0+c.dir*d,p=surf(e,m,c.lane,c.dir),a=surf(e,m-c.dir*.5,c.lane,c.dir),b=surf(e,m+c.dir*.5,c.lane,c.dir),before=surf(e,m-c.dir*4,c.lane,c.dir),after=surf(e,m+c.dir*4,c.lane,c.dir);if(!p||!a||!b||!before||!after||Math.abs(b.y-a.y)/Math.hypot(b.x-a.x,b.z-a.z)>.07||angle(before,after)/8*100>2.5)return false;
 for(const u of [-asset.clearance[0]/2,asset.clearance[0]/2])for(const v of [-asset.clearance[1]/2,asset.clearance[1]/2]){const x=p.x-p.tz*u+p.tx*v,z=p.z+p.tx*u+p.tz*v,n=near(x,z);if(!n||samples[n.i]?.segmentId!==e.id||e.roadWidthMeters/2-n.d<.10)return false;}}
 return true;}
// Cheap crest nomination from the REAL physical road skin, not an invented
// terrain height. Only nominate when the straight roof ray is intercepted
// by a road crest; full actual nine-roof-point terrain check is later.
function roadCrestBlocks(e,m,r,dir,lane){const car=surf(e,m,lane,dir),eye=surf(e,r,-1.75,dir);if(!car||!eye)return false;const eyeY=eye.y+1.6,roofY=car.y+models[0].asset.max[1]+.2,span=Math.abs(m-r);let plausible=false;
 for(let d=10;d<span-10;d+=10){const p=surf(e,r+dir*d,0,dir),u=d/span;if(p&&p.y>eyeY+(roofY-eyeY)*u+.3){plausible=true;break;}}
 if(!plausible)return false;
 const n=Math.ceil(Math.hypot(car.x-eye.x,car.z-eye.z)/2);for(let i=2;i<n-2;i++){const f=i/n,x=eye.x+(car.x-eye.x)*f,z=eye.z+(car.z-eye.z)*f,rn=near(x,z);if(rn&&samples[rn.i]?.segmentId===e.id&&rn.d<e.roadWidthMeters/2&&roadY(x,z,e.id)>eyeY+(roofY-eyeY)*f+.3)return true;}return false;
}
function aheadCandidates(){const out=[];for(const e of edges){if(e.roadWidthMeters<4.8)continue;const lane=-Math.min(1.4,e.roadWidthMeters/2-models[0].asset.clearance[0]/2-.18);for(const dir of [1,-1])for(const initialGap of [200,240])for(let r0=90;r0<=e.lengthMeters-90;r0+=40){
  const m0=r0+dir*initialGap;if(m0<90||m0>e.lengthMeters-90)continue;const a0=predictedAngle(e,m0,r0,dir,lane);if(a0===null||a0>35||roadCrestBlocks(e,m0,r0,dir,lane))continue;
  let first=null,minAfter=Infinity,last=null;
  for(let time=.5;time<=18;time+=.5){const r=r0+dir*6*time,m=m0+dir*10*time;if(Math.min(r,m)<65||Math.max(r,m)>e.lengthMeters-65)break;const a=predictedAngle(e,m,r,dir,lane);if(a===null)break;const kind=a>55?'bend':roadCrestBlocks(e,m,r,dir,lane)?'road crest':null;
   if(kind){first??={time,r,m,a,kind};minAfter=Math.min(minAfter,a);last={time,r,m,a,kind};if(time-first.time>=2.5){const c={edge:e.id,dir,lane,initialGap,r0,m0,first,last,minAfter,initialAngle:a0};if(cheapAheadPath(e,c))out.push(c);break;}}
   else{first=null;minAfter=Infinity;last=null;}
  }
 }}return out.sort((a,b)=>a.first.time-b.first.time||b.initialGap-a.initialGap||b.minAfter-a.minAfter);}
if(process.argv.includes('--ahead-search')){
 const candidates=aheadCandidates(),chosen=[];for(const c of candidates){if(chosen.some(x=>x.edge===c.edge&&Math.abs(x.m0-c.m0)<150))continue;chosen.push(c);if(chosen.length>=6)break;}
 const results=[];
 for(const c of chosen){const e=edgeMap.get(c.edge),reports=[];for(const [gridStep,phase] of [[65.21739130434783,.471],[125,.767]]){const t=fixture(e.id,(c.m0+c.last.m+c.r0)/3,gridStep,phase,650),car0=surf(e,c.m0,c.lane,c.dir),rider0=surf(e,c.r0,-1.75,c.dir);
   if(!visible(t,e,{...rider0,y:rider0.y+1.6},{...car0,y:car0.y+models[0].asset.max[1]+.1})){reports.push({gridStep,phase,reason:'initial car not visibly established in source'});continue;}
   let last=null,hidden=null,confirmed=null,stop=null,minBody=Infinity,minWheel=Infinity,maxGrade=0,maxPlane=0,maxCurvature=0;
   const maxTime=Math.min(18,c.last.time+1),n=Math.ceil(maxTime*10/.45);
   for(let i=0;i<=n;i++){const time=maxTime*i/n,m=c.m0+c.dir*10*time,r=c.r0+c.dir*6*time;if(Math.min(m,r)<65||Math.max(m,r)>e.lengthMeters-65){stop={time,m,reason:'junction margin'};break;}
    const p=continuationPose(t,e,m,c.dir,c.lane);if(!p.ok){stop={time,m,...p};break;}
    if(p.curvature*100>2.5){stop={time,m,reason:'corner needs ordinary speed reduction'};break;}
    minBody=Math.min(minBody,p.bodyMargin);minWheel=Math.min(minWheel,p.wheelMargin);maxGrade=Math.max(maxGrade,p.grade);maxPlane=Math.max(maxPlane,p.plane);maxCurvature=Math.max(maxCurvature,p.curvature);last={time,m,r};
    if(i%5===0){const rider=surf(e,r,-1.75,c.dir),ahead=surf(e,r+12*c.dir,-1.75,c.dir),w=rider&&ahead&&fullSourceHidden(t,e,p.pose,rider,ahead);
     if(w){hidden??={time,m,r,witness:w};if(!confirmed&&time-hidden.time>=.6)confirmed={...hidden,confirmedAt:time};if(confirmed&&time-confirmed.confirmedAt>=2){stop=null;break;}}
     else{hidden=null;confirmed=null;}
    }
   }
   const accepted=!!confirmed&&last.time-confirmed.confirmedAt>=2&&!stop;reports.push({gridStep,phase,reason:accepted?'source ahead horizon candidate':'HOLD actual source continuation',last,stop,confirmed,metrics:{minBody,minWheel,maxGrade,maxPlane,maxCurvature},
    qualifier:'already ahead; never overtake; camera/terrain/owner native needed; dynamic catch-up remains future gate'});
  }results.push({candidate:c,reports});}
 console.log(JSON.stringify({searched:candidates.length,chosen:results,qualification:'actual authored road candidates, already ahead different experience, never true overtake'},null,2));process.exit(0);
}

if(process.argv.includes('--ahead-entry')){
 const accepted=[{edge:'herriot-buttertubs-north',dir:1,lane:-1.2005,r0:130,m0:370,end:6.0576923076923075},{edge:'herriot-fleet-moss-road',dir:1,lane:-1.0005,r0:530,m0:770,end:7.8475336322869955}];const reports=[];
 for(const c of accepted){const e=edgeMap.get(c.edge),phases=[];for(const [gridStep,phase] of [[65.21739130434783,.471],[125,.767]]){const t=fixture(e.id,(c.m0+c.r0)/2,gridStep,phase,850),back=Math.min(25,(c.r0-65)/6,(c.m0-65)/10);let window=null,found=null,checked=0,unsafe=null;
   for(let time=-.25;time>=-back;time-=.25){const m=c.m0+10*time,r=c.r0+6*time,p=continuationPose(t,e,m,c.dir,c.lane);if(!p.ok){unsafe={time,m,...p};break;}checked++;
    if(p.curvature*100>2.5){unsafe={time,m,reason:'speed/curvature'};break;}
    const rider=surf(e,r,-1.75,c.dir),ahead=surf(e,r+12,-1.75,c.dir),w=rider&&ahead&&fullSourceHidden(t,e,p.pose,rider,ahead);
    if(w){window??={lastTime:time,lastM:m,witness:w};if(window.lastTime-time>=1){found={time,m,r,endHidden:window.lastTime,witness:w};break;}}
    else window=null;
   }
   if(found){let stop=null,minBody=Infinity,minWheel=Infinity,maxGrade=0,maxPlane=0;const dist=(c.end-found.time)*10,n=Math.ceil(dist/.45);for(let i=0;i<=n;i++){const time=found.time+(c.end-found.time)*i/n,p=continuationPose(t,e,c.m0+10*time,c.dir,c.lane);if(!p.ok||p.curvature*100>2.5){stop={time,...p};break;}minBody=Math.min(minBody,p.bodyMargin);minWheel=Math.min(minWheel,p.wheelMargin);maxGrade=Math.max(maxGrade,p.grade);maxPlane=Math.max(maxPlane,p.plane);}phases.push({gridStep,phase,found,checked,stop,reason:stop?'HOLD entry full body sweep':'source hidden entry + continuous ahead path',metrics:{minBody,minWheel,maxGrade,maxPlane}});}
   else phases.push({gridStep,phase,checked,unsafe,reason:'HOLD no actual source hidden entry before visible witness'});
  }reports.push({candidate:c,phases});}
 console.log(JSON.stringify({reports,qualification:'source only; actual rendered camera/start/lifecycle and catch-up verification still required'},null,2));process.exit(0);
}

if(process.argv.includes('--ahead-timing')||process.argv.includes('--ahead-timing-wide')){
 // Find a genuinely hidden→visible→hidden sequence by changing only the
 // *time* the same safe ordinary car begins its path. No stage teleport.
 const wide=process.argv.includes('--ahead-timing-wide'),configs=[{id:'herriot-buttertubs-north',lane:-1.2005,m0:wide?[355,360,365,370,375,380,385,390,395,400,405]:[350,360,370,380,390,400],r0:wide?Array.from({length:19},(_,i)=>65+i*5):[65,75,85,95,105,115,125,135,145],centre:280},
  {id:'herriot-fleet-moss-road',lane:-1.0005,m0:[710,720,730,740,750,760,770,780],r0:[440,450,460,470,480,490,500,510,520,530],centre:630}];
 const result=[];
 for(const c of configs){const e=edgeMap.get(c.id),envs=[[65.21739130434783,.471],[125,.767]].map(([gridStep,phase])=>({gridStep,phase,t:fixture(e.id,c.centre,gridStep,phase,850)})),safeCache=new Map();
  function pose(e,m,lane){const q=surf(e,m,lane,1),a=surf(e,m-.25,lane,1),b=surf(e,m+.25,lane,1);if(!q||!a||!b)return null;const tx=b.x-a.x,tz=b.z-a.z,n=Math.hypot(tx,tz);return {...q,tx:tx/n,tz:tz/n};}
  function state(t,m,r){const car=pose(e,m,c.lane),rider=surf(e,r,-1.75,1),ahead=surf(e,r+12,-1.75,1);if(!car||!rider||!ahead)return null;
   const angle=predictedAngle(e,m,r,1,c.lane),seen=angle<40&&visible(t,e,{...rider,y:rider.y+1.6},{...car,y:car.y+models[0].asset.max[1]+.1});
   if(seen)return {kind:'visible',m,r,angle};const w=fullSourceHidden(t,e,car,rider,ahead);return w?{kind:'hidden',m,r,witness:w}:{kind:'uncertain',m,r,angle};}
  function sequence(t,q){const begin=state(t,q.m0,q.r0);if(begin?.kind!=='hidden')return null;let firstVisible=null,lastVisible=null,hidden=null,confirmed=null;
   for(let time=.25;time<=(wide?25:18);time+=.25){const m=q.m0+q.speed*time,r=q.r0+(q.riderSpeed??6)*time;if(Math.min(m,r)<65||Math.max(m,r)>e.lengthMeters-65||m-r<120)break;const a=state(t,m,r);if(!a)return null;
    if(a.kind==='visible'){firstVisible??={time,...a};lastVisible={time,...a};hidden=null;confirmed=null;}
    else if(a.kind==='hidden'&&firstVisible&&lastVisible.time-firstVisible.time>=.75){hidden??={time,...a};if(!confirmed&&time-hidden.time>=.75)confirmed={...hidden,confirmedAt:time};if(confirmed&&q.speed*(time-confirmed.confirmedAt)>=20)return {begin,firstVisible,lastVisible,hidden:confirmed,end:{time,m,r}};}
    else if(a.kind!=='hidden'){hidden=null;confirmed=null;}
   }return null;}
  const nominated=[];let startHidden=0;
  for(const m0 of c.m0)for(const r0 of c.r0){if(m0-r0<200||state(envs[0].t,m0,r0)?.kind!=='hidden')continue;startHidden++;if(state(envs[1].t,m0,r0)?.kind!=='hidden')continue;for(const speed of (wide?[4,6,8,10,12]:[8,10,12]))for(const riderSpeed of (wide?[4,6,8,10,12]:[6])){const q={m0,r0,speed,riderSpeed};const a=sequence(envs[0].t,q);if(!a)continue;const b=sequence(envs[1].t,q);if(!b)continue;nominated.push({...q,a,b});}}
  nominated.sort((a,b)=>Math.max(a.a.end.time,a.b.end.time)-Math.max(b.a.end.time,b.b.end.time));const measured=[];
  for(const q of nominated.slice(0,8)){const end=Math.max(q.a.end.time,q.b.end.time),n=Math.ceil(end*q.speed/.45),checks=[];
   for(const {gridStep,phase,t} of envs){let minBody=Infinity,minWheel=Infinity,maxGrade=0,maxPlane=0,stop=null;for(let i=0;i<=n;i++){const time=end*i/n,m=q.m0+q.speed*time,p=continuationPose(t,e,m,1,c.lane);if(!p.ok||p.curvature*q.speed*q.speed>2.5){stop={m,time,...p};break;}minBody=Math.min(minBody,p.bodyMargin);minWheel=Math.min(minWheel,p.wheelMargin);maxGrade=Math.max(maxGrade,p.grade);maxPlane=Math.max(maxPlane,p.plane);}checks.push({gridStep,phase,stop,metrics:{minBody,minWheel,maxGrade,maxPlane}});}
   const evidence={q,checks,approved:checks.every(x=>!x.stop)};measured.push(evidence);if(evidence.approved)break;
  }result.push({edge:c.id,lane:c.lane,startHidden,nominated:nominated.length,measured});
 }
 console.log(JSON.stringify({result,qualification:'source only actual physical timing candidate; native camera, owner, start, catch-up needed'},null,2));process.exit(0);
}

if(process.argv.includes('--ahead-first-frame')){
 // Fleet Moss F is the actual first physical source of High Dales reverse.
 // Pre-mounted traffic can already be visible only before first ride frame.
 const e=edgeMap.get('herriot-fleet-moss-road'),lane=-1.0005,r0=1.5,envs=[[65.21739130434783,.471],[125,.767]].map(([gridStep,phase])=>({gridStep,phase,t:fixture(e.id,330,gridStep,phase,850)}));const cases=[];
 function state(t,m,r){const p=surf(e,m,lane,1),a=surf(e,m-.25,lane,1),b=surf(e,m+.25,lane,1),rider=surf(e,r,-1.75,1),ahead=surf(e,r+12,-1.75,1);if(!p||!a||!b||!rider||!ahead)return null;const tx=b.x-a.x,tz=b.z-a.z,n=Math.hypot(tx,tz),car={...p,tx:tx/n,tz:tz/n},angle=predictedAngle(e,m,r,1,lane);if(angle<35&&visible(t,e,{...rider,y:rider.y+1.6},{...car,y:car.y+models[0].asset.max[1]+.1}))return {kind:'visible',m,r,angle};const w=fullSourceHidden(t,e,car,rider,ahead);return w?{kind:'hidden',m,r,witness:w}:{kind:'uncertain',m,r};}
 function seq(t,q){const begin=state(t,q.m0,r0);if(begin?.kind!=='visible')return null;let hidden=null,confirmed=null;for(let time=.25;time<=18;time+=.25){const m=q.m0+q.speed*time,r=r0+q.riderSpeed*time;if(m-r<150||m>e.lengthMeters-65)break;const a=state(t,m,r);if(a?.kind==='hidden'){hidden??={time,...a};if(!confirmed&&time-hidden.time>=.75)confirmed={...hidden,confirmedAt:time};if(confirmed&&q.speed*(time-confirmed.confirmedAt)>=20)return {begin,hidden:confirmed,end:{time,m,r}};}else{hidden=null;confirmed=null;}}return null;}
 for(let m0=200;m0<=520;m0+=20){if(state(envs[0].t,m0,r0)?.kind!=='visible'||state(envs[1].t,m0,r0)?.kind!=='visible')continue;for(const speed of [6,8,10,12])for(const riderSpeed of [4,6,8]){const q={m0,speed,riderSpeed};const a=seq(envs[0].t,q);if(!a)continue;const b=seq(envs[1].t,q);if(b)cases.push({...q,a,b});}}
 cases.sort((a,b)=>Math.max(a.a.end.time,a.b.end.time)-Math.max(b.a.end.time,b.b.end.time));const measured=[];
 for(const q of cases){const end=Math.max(q.a.end.time,q.b.end.time),n=Math.ceil(end*q.speed/.45),checks=[];for(const {gridStep,phase,t} of envs){let minBody=Infinity,minWheel=Infinity,maxGrade=0,maxPlane=0,stop=null;const barrier=q.m0<=517.5&&q.m0+end*q.speed>=517.5?continuationPose(t,e,517.5,1,lane):null;if(barrier&&!barrier.ok)stop={m:517.5,...barrier};for(let i=0;i<=n&&!stop;i++){const time=end*i/n,m=q.m0+q.speed*time,p=continuationPose(t,e,m,1,lane);if(!p.ok||p.curvature*q.speed*q.speed>2.5){stop={m,time,...p};break;}minBody=Math.min(minBody,p.bodyMargin);minWheel=Math.min(minWheel,p.wheelMargin);maxGrade=Math.max(maxGrade,p.grade);maxPlane=Math.max(maxPlane,p.plane);}checks.push({gridStep,phase,stop,metrics:{minBody,minWheel,maxGrade,maxPlane}});}const evidence={q,checks,approved:checks.every(x=>!x.stop)};measured.push(evidence);if(evidence.approved)break;}
 console.log(JSON.stringify({edge:e.id,lane,r0,nominated:cases.length,measured,qualification:'already visible before first render source only; actual safe startup mounting/catch-up/native view needed'},null,2));process.exit(0);
}

const edge=edgeMap.get(worldSite.edge),detail=[];for(const [step,phase] of [[65.21739130434783,.471],[125,.767]]){const t=fixture(edge.id,1270,step,phase),timings=[];for(const dir of [1,-1])for(const v of [4,6,8])timings.push(timed(t,edge,dir,v,worldSite));const sight=[];for(const dir of [1,-1])for(const m of [1180,1210,1240,1270,1300,1330,1360])for(const distance of [120,160]){const p=surf(edge,m,0,dir),q=surf(edge,m+dir*distance,0,dir);sight.push({dir,m,distance,visible:visible(t,edge,{...p,y:p.y+1.6},{...q,y:q.y+1.3})});}const accelerationAborts=[];for(const trigger of [.5,3.5,5.5,7.5,8,8.5,9,9.5,10,11]){const tr=accelerationTrace(trigger),physical=tr.reason==='complete'?timed(t,edge,-1,6,worldSite,tr.trace):{reason:tr.reason};accelerationAborts.push({trigger,traceFinal:tr.trace.at(-1),physical});}const exits=[4,6,8].map(v=>({riderSpeed:v,result:exitSight(t,edge,v)}));detail.push({step,phase,owners:t.owners.map(o=>o.objectId),timings,sight,accelerationAborts,exits});}
if(process.argv.includes('--verify')){const fail=(msg)=>{throw Error(msg);};if(result.some(r=>r.assetId==='yorkshire.1940.van'&&r.passCount))fail('Unexpected van candidate: new audit required');if(detail.length!==2||detail.some(d=>d.timings.length!==6||d.timings.some(p=>p.reason!=='timed physical source pass')||d.accelerationAborts.length!==10||d.accelerationAborts.some(p=>p.physical.reason!=='timed physical source pass')||d.sight.some(p=>p.dir===-1&&p.distance===160&&!p.visible)))fail('Prior source fit changed');if(!detail.some(d=>d.sight.some(p=>p.dir===1&&p.distance===160&&!p.visible)))fail('Forward sight changed; re-audit required');if(detail.some(d=>d.exits.some(e=>e.result.reason==='possible natural source occlusion')))fail('Natural retirement may have changed; native re-audit required');}
console.log(JSON.stringify({policies,result,selected:worldSite,detail},null,2));
