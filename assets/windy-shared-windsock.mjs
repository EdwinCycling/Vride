// A single existing roadside marker is replaced by the shared Route Life kit.
// This helper never moves a marker, edits terrain, adds a second owner, or
// touches trainer physics. Missing runtime terrain/road/scene evidence keeps
// the existing marker unchanged.
import {createRouteLife} from './landscape-objects/route-life.mjs';
import {createScenePlacementProbe} from './landscape-objects/scene-placement-probe.mjs?v=2';
import {sourceSampler} from './landscape-objects/placement-context.mjs';
export const WINDY_SOCK_STATION=3200;
const sweepRadius=2.1,baseRadius=.24;
const fail=reason=>({ok:false,reason});
function* disk(r,step){
 for(let x=-r;x<=r+.001;x+=step)for(let z=-r;z<=r+.001;z+=step)
  if(Math.hypot(x,z)<=r+.001)yield [x,z];
 yield [0,0];
 for(let i=0;i<32;i++)yield [Math.cos(i*Math.PI/16)*r,Math.sin(i*Math.PI/16)*r];
}
export function measureWindySock({marker,ground,nearest,water,obstacleAt,sourceAt}){
 const {m,x,z,segmentId}=marker;
 if(segmentId!=='windy-canyon'||m!==WINDY_SOCK_STATION||!Number.isFinite(x)||!Number.isFinite(z))return fail('source');
 if(![ground,nearest,water,obstacleAt,sourceAt].every(f=>typeof f==='function'))return fail('missing evidence');
 const road=sourceAt(segmentId,m);if(!road||Math.abs(Math.hypot(x-road.x,z-road.z)-8)>.35)return fail('canonical offset');
 const base=[];let minClearance=Infinity,probeCount=0;
 for(const [dx,dz] of disk(baseRadius,.10)){
  const xx=x+dx,zz=z+dz,y=ground(xx,zz);if(!Number.isFinite(y)||water(xx,zz))return fail('base ground');
  base.push(y);
 }
 const low=Math.min(...base),high=Math.max(...base);
 if(high-low>.05||Math.abs(ground(x,z)-road.y)>5)return fail('base relief');
 for(const [dx,dz] of disk(baseRadius,.10))if(obstacleAt(x+dx,z+dz,high+.075,low+1.25)!==false)return fail('mast obstacle');
 // The entire rotating cloth envelope stays off even the widest ordinary
 // or track pavement. The mast plate contacts the highest and lowest ground
 // sampled under it; its bottom is slightly buried so it cannot float.
 for(const [dx,dz] of disk(sweepRadius,.35)){
  const xx=x+dx,zz=z+dz,y=ground(xx,zz),n=nearest(xx,zz,40);
  if(!Number.isFinite(y)||water(xx,zz)||!n||!Number.isFinite(n.d)||n.d<5.8)return fail('sweep clearance');
  minClearance=Math.min(minClearance,n.d-4.5);
  if(y>low+1.25||obstacleAt(xx,zz,low+1.25,low+3.95)!==false)return fail('sweep obstacle');
  probeCount++;
 }
 // Verify recognisable approaches rather than merely a clear overhead view.
 for(const dm of [-28,28]){
  const p=sourceAt(segmentId,m+dm);if(!p)return fail('approach');
  const distance=Math.hypot(p.x-x,p.z-z),steps=Math.ceil(distance/1.5);
  for(let i=1;i<steps;i++){
   const t=i/steps,xx=p.x+(x-p.x)*t,zz=p.z+(z-p.z)*t,y=p.y+1.6+(low+3.5-p.y-1.6)*t,g=ground(xx,zz);
   if(!Number.isFinite(g)||g>y-.08||obstacleAt(xx,zz,y-.08,y+.08)!==false)return fail('approach sight');
  }
 }
 return {ok:true,y:low-.004,relief:high-low,minClearance,probeCount};
}
export function mountWindySock({T,scene,marker,samples,ground,nearest,water,exclude=[]}){
 if(marker.segmentId!=='windy-canyon'||marker.m!==WINDY_SOCK_STATION)return null;
 const sourceAt=sourceSampler(samples.filter(p=>p.segmentId==='windy-canyon'));
 // A cheap first pass prevents any large scene scan when actual terrain is
 // already unsafe; it is never sufficient to mount an object.
 const env={marker,ground,nearest,water,sourceAt};
 const preflight=measureWindySock({...env,obstacleAt:()=>false});
 if(!preflight.ok)return preflight;
 const probe=createScenePlacementProbe(T,scene,{areas:[{x:marker.x,z:marker.z,radius:36}],exclude,accelerate:false});
 const result=measureWindySock({...env,obstacleAt:probe});
 if(!result.ok)return result;
 const kit=createRouteLife(T),root=kit.make('windsock',0);
 root.position.set(marker.x,result.y,marker.z);
 root.name='Windsock windy-canyon 0.32 (shared Route Life)';
 root.userData.objectId='windy-canyon:windsock:3200';
 root.userData.sourceStation=marker.m;
 scene.add(root);
 return {...result,root,stats:probe.stats(),update(time,pose){root.rotation.y=pose.yaw;root.userData.update(time,Math.min(1,pose.speed/10),0);},dispose(){scene.remove(root);kit.dispose();}};
}
