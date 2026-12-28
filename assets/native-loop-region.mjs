// Native standalone-loop region adapter. Deliberately separate from the world
// graph: its station and ground data must not be re-smoothed or scaled by the
// current 2-D world sampler. All coordinates remain metres.
import {createStandaloneGradeSampler} from './ride-load-transition.js?v=2';
import {smoothStationGrade} from './bounded-source-ribbon.mjs';
import {roundHorizontalSamples} from './ride-horizontal-rounding.mjs';
const wrap=(s,l)=>((s%l)+l)%l;
const clamp=(s,a,b)=>Math.max(a,Math.min(b,s));
export function nativeValleyControls(){
 return Array.from({length:22},(_,i)=>{const a=i/22*Math.PI*2,r=430+110*Math.sin(a*3+.6)+60*Math.sin(a*5+2.1);return [Math.cos(a)*r,40+16*Math.sin(a*2+1)+4*Math.sin(a*5),Math.sin(a)*r]});
}
export function createNativeLoop(THREE,controls,{id,startStationM=0,horizontalRoundingM=0}={}){
 if(!id||!Array.isArray(controls)||controls.length<3||controls.some(p=>!Array.isArray(p)||p.length!==3||p.some(x=>!Number.isFinite(x))))throw new TypeError('Invalid native route controls');
 const nativeControls=controls.map(p=>[...p]);
 // This is the original ride.html recipe, including its 3-D arc-length grid.
 const curve=new THREE.CatmullRomCurve3(nativeControls.map(p=>new THREE.Vector3(...p)),true,'centripetal');
 curve.arcLengthDivisions=Math.max(4000,nativeControls.length*12);
 const lengthM=curve.getLength(),n=Math.max(2,Math.floor(lengthM/1.5)),rawSamples=curve.getSpacedPoints(n).slice(0,n);
 const samples=horizontalRoundingM>0?roundHorizontalSamples(rawSamples,lengthM/n,{radiusM:horizontalRoundingM}).map(p=>new THREE.Vector3(p.x,p.y,p.z)):rawSamples;
 const tangents=samples.map((_,i)=>samples[(i+1)%n].clone().sub(samples[(i-1+n)%n]).normalize());
 const sourceGrade=smoothStationGrade(createStandaloneGradeSampler(rawSamples,lengthM,{loop:true}),{lengthM,loop:true,windowM:24,gridM:3});
 const anchor=wrap(startStationM,lengthM),station=(d,dir)=>wrap(anchor+wrap(dir==='reverse'?-d:d,lengthM),lengthM);
 const sample=(d,dir='forward')=>{
  const s=station(d,dir),f=s/lengthM*n,i=Math.floor(f),p=samples[i].clone().lerp(samples[(i+1)%n],f-i),t=tangents[i].clone().lerp(tangents[(i+1)%n],f-i).normalize();
  if(dir==='reverse')t.negate();
  return {x:p.x,y:p.y,z:p.z,tx:t.x,ty:t.y,tz:t.z,sourceStationM:s};
 };
 return {id,nativeControls,lengthM,samples,startStationM:anchor,stepM:lengthM/n,sample,gradeAt:(d,dir='forward')=>sourceGrade(station(d,dir))*(dir==='reverse'?-1:1)};
}
export function createRigidRegionFrame({x,z,rotationRad=0}){
 if(![x,z,rotationRad].every(Number.isFinite))throw new TypeError('Invalid rigid region transform');
 const c=Math.cos(rotationRad),s=Math.sin(rotationRad);
 const toWorld=({x:a,y,z:b,tx,ty,tz,...rest})=>({...rest,x:x+a*c-b*s,y,z:z+a*s+b*c,...(Number.isFinite(tx+tz)?{tx:tx*c-tz*s,ty,tz:tx*s+tz*c}:{})});
 const toLocal=({x:a,y,z:b,tx,ty,tz,...rest})=>{const dx=a-x,dz=b-z;return {...rest,x:dx*c+dz*s,y,z:-dx*s+dz*c,...(Number.isFinite(tx+tz)?{tx:tx*c+tz*s,ty,tz:-tx*s+tz*c}:{})};};
 return {x,z,rotationRad,toWorld,toLocal};
}
export function createLeckhamptonTerrain(data,frame){
 const {size,cells,demMin,demMax,dem}=data,stepM=size/cells,w=cells+1,half=size/2;
 if(![size,cells,demMin,demMax].every(Number.isFinite)||cells<1||size<=0||typeof dem!=='string')throw new TypeError('Invalid surveyed raster');
 const bytes=Uint8Array.from(atob(dem),c=>c.charCodeAt(0)),q=new Uint16Array(bytes.buffer);
 if(q.length!==w*w)throw new Error('Surveyed raster dimensions do not match');
 const heights=Float32Array.from(q,v=>demMin+v/65535*(demMax-demMin));
 const heightAtLocal=(x,z)=>{
  if(Math.abs(x)>half+1e-8||Math.abs(z)>half+1e-8)return null;
  const fx=clamp((x+half)/stepM,0,cells),fz=clamp((z+half)/stepM,0,cells),ix=Math.min(cells-1,Math.floor(fx)),iz=Math.min(cells-1,Math.floor(fz)),u=fx-ix,v=fz-iz,k=iz*w+ix;
  return (heights[k]*(1-u)+heights[k+1]*u)*(1-v)+(heights[k+w]*(1-u)+heights[k+w+1]*u)*v;
 };
 return {size,cells,stepM,heights,heightAtLocal,heightAt:(x,z)=>{const p=frame.toLocal({x,z});return heightAtLocal(p.x,p.z);}};
}
// Two gateway edges partition a native loop. The samples retain each native
// 3-D station knot; no 2-D normalization/new splines or synthetic loop closure.
export function splitNativeLoop(loop,frame,{gatewayBStationM}){
 const L=loop.lengthM,b=gatewayBStationM;
 if(!(b>0&&b<L))throw new RangeError('Gateway B must be inside native loop');
 const knots=loop.samples.map((_,i)=>wrap(i*loop.stepM-loop.startStationM,L)).sort((a,b)=>a-b);
 const edge=(from,to,fromId,toId)=>{
  const lengthM=to-from,stations=[from,...knots.filter(d=>d>from+1e-7&&d<to-1e-7),to];
  const sampleAt=d=>frame.toWorld(loop.sample(from+clamp(d,0,lengthM)));
  return {id:`${loop.id}-native-${fromId}-${toId}`,from:`${loop.id}-${fromId}`,to:`${loop.id}-${toId}`,fromStationM:from,lengthM,sourceRouteId:loop.id,
   stationSamples:stations.map(d=>{const p=sampleAt(d-from);return [d-from,p.x,p.y,p.z];}),sampleAt,gradeAt:d=>loop.gradeAt(from+clamp(d,0,lengthM))};
 };
 return [edge(0,b,'a','b'),edge(b,L,'b','a')];
}
// Preserve the procedural valley landform in its own local frame. Inject the
// exact native noise and initial sun-flat direction; don't re-seed globally.
export function nativeValleyBaseHeight(x,z,{fbm,ridged,sunFlat}){
 const smooth=(a,b,v)=>{const u=clamp((v-a)/(b-a),0,1);return u*u*(3-2*u);};
 const r=Math.hypot(x,z)||1;
 let h=40+(fbm(x/300+5,z/300+9)-.5)*110+(fbm(x/60,z/60,4)-.5)*14;
 const gap=smooth(.55,.95,(x*sunFlat.x+z*sunFlat.z)/r);
 h+=(ridged(x/120+7,z/120+3,3)-.25)*14;
 const mtn=smooth(720,1500,r)*(1-.92*gap);
 if(mtn<=0)return h;
 // This is a fictional mountain envelope, not surveyed DEM data. Keep the
 // original mountain baselines, but round the high-frequency ridge cusps in
 // world metres so the 16.67m mesh does not read as sawtooth rock slabs.
 const relief=(px,pz)=>ridged(px/300+11,pz/300+5)*300+ridged(px/75,pz/75,3)*55;
 const raw=relief(x,z),d=28;
 const average=(raw*4+relief(x-d,z)+relief(x+d,z)+relief(x,z-d)+relief(x,z+d))/8;
 const rounded=raw+(average-raw)*.86;
 return h+mtn*(90+fbm(x/420+40,z/420,5)*400+rounded);
}
// Mapped source rows retain all dimensions, classification and woodland grid.
// This helper is for a bounded scenery window, not eager mounting 8240 houses.
export function transformNativeOsm(osm,frame){
 const at=(x,z)=>frame.toWorld({x,z});
 return {...osm,buildings:(osm.buildings||[]).map(([x,z,w,d,a,...rest])=>{const p=at(x,z);return [p.x,p.z,w,d,a+frame.rotationRad,...rest];}),trees:(osm.trees||[]).map(([x,z,...rest])=>{const p=at(x,z);return [p.x,p.z,...rest];}),lines:(osm.lines||[]).map(([x1,z1,x2,z2,...rest])=>{const a=at(x1,z1),b=at(x2,z2);return [a.x,a.z,b.x,b.z,...rest];})};
}
