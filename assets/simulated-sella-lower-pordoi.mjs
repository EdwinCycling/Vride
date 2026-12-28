// Source-backed virtual profile and single physical terrain owner.
// Modeled recreation, not certified road deck Z; exact catalogue release gate.
import {LOWER_PORDOI_SOURCE as S} from './simulated-sella-lower-pordoi-source.mjs?v=1';
import {makeSimulatedStations} from './simulated-routes.mjs?v=14';
import {buildSimulatedClimbGates} from './simulated-climb-gates.mjs?v=1';
import {planSimulatedBridges,planSimulatedAutomaticRoofs} from './simulated-road-structures.mjs?v=14';
import {sellaRawRights} from './simulated-sella-fillets.mjs?v=2';
const A=S.anchors,lo=A[0][0],hi=A.at(-1)[0],clamp=(v,a,b)=>Math.max(a,Math.min(v,b)),smooth=(a,b,v)=>{let t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const raw=Uint8Array.from(atob(S.ground),c=>c.charCodeAt(0)),dv=new DataView(raw.buffer),groundData=new Float32Array(raw.length/2);for(let i=0;i<groundData.length;i++){const z=dv.getInt16(i*2,true);groundData[i]=z===S.missing?NaN:S.heightBaseM+z*S.heightScaleM;}
export function lowerPordoiSourceGround(x,z){const u=(x-S.bounds[0])/S.stepM,v=(z-S.bounds[1])/S.stepM,i=Math.floor(u),j=Math.floor(v),w=S.nx+1;if(i<0||j<0||i>=S.nx||j>=S.nz)return null;const t=u-i,q=v-j,k=j*w+i,h=[groundData[k],groundData[k+1],groundData[k+w],groundData[k+w+1]];return h.every(Number.isFinite)?h[0]*(1-t)*(1-q)+h[1]*t*(1-q)+h[2]*(1-t)*q+h[3]*t*q:null;}
export function lowerPordoiProject(x,z){let best=null;for(let i=0;i<A.length-1;i++){const a=A[i],b=A[i+1],dx=b[1]-a[1],dz=b[2]-a[2],t=clamp(((x-a[1])*dx+(z-a[2])*dz)/(dx*dx+dz*dz),0,1),dist=Math.hypot(x-a[1]-dx*t,z-a[2]-dz*t),at=a[0]+t*(b[0]-a[0]);if(!best||dist<best.dist)best={dist,at,delta:(a[4]-a[3])*(1-t)+(b[4]-b[3])*t};}return best;}
export function planLowerPordoiProfile(route){const id=route.simulation?.id;if(!['sim-sellaronda-forward','sim-sellaronda-reverse'].includes(id)||route.terrainOriginEPSG25832?.some((v,i)=>Math.abs(v-S.originEPSG25832[i])>.001))return null;const rev=id.endsWith('-reverse'),road=route.road.map(p=>p.slice()),changed=[];for(let i=0;i<road.length;i++){const p=road[i],s=route.stations.stationAtRow(i),expected=rev?51549.98*(1-s/route.stations.lengthM):s;if(expected<lo-130||expected>hi+130)continue;const q=lowerPordoiProject(p[0],p[2]);if(!q||q.at<=lo||q.at>=hi||Math.abs(q.at-expected)>100)continue;if(q.dist>1.0)return null;if(Math.abs(q.delta)<1e-7)continue;p[1]+=q.delta;changed.push({i,s,at:q.at,dist:q.dist,delta:q.delta});}return changed.length?{road,changed}:null;}
// Plan exact ownership of coarse cells intersecting the source corridor, with
// fine grid triangles and C0 zero residual at old cell edges. Terrain sampled
// from authoritative PAT ground, not from modeled road elevations.
export function planLowerPordoiTerrain({ground,grid,rawPoints,existing=[],widthM=60,referenceTerrain=null}){const {x0,z0,step,nx,nz}=grid,div=Math.ceil(step/3.5),fine=step/div,width=div+1,keyAt=(a,b)=>a+':'+b,cell=(i,j)=>j*nx+i,eligible=new Set(),values=new Map();const pad=widthM+Math.SQRT2*step,box=S.bounds;
 const other=rawPoints.filter(p=>!(p.at>=lo-20&&p.at<=hi+20)&&p.x>=box[0]-15&&p.x<=box[2]+15&&p.z>=box[1]-15&&p.z<=box[3]+15);const distToOther=(x,z)=>{let d=Infinity;for(const p of other){if(Math.abs(p.x-x)>15||Math.abs(p.z-z)>15)continue;d=Math.min(d,Math.hypot(p.x-x,p.z-z));}return d;};
 for(let j=Math.max(0,Math.floor((box[1]-z0)/step));j<=Math.min(nz-1,Math.floor((box[3]-z0)/step));j++)for(let i=Math.max(0,Math.floor((box[0]-x0)/step));i<=Math.min(nx-1,Math.floor((box[2]-x0)/step));i++){if(existing.some(p=>p?.contains(i,j)))continue;const x=x0+(i+.5)*step,z=z0+(j+.5)*step;if(lowerPordoiProject(x,z).dist<pad)eligible.add(cell(i,j));}
 const edgeDistance=(gx,gz,x,z)=>{let edge=24,i0=Math.floor(gx/div),j0=Math.floor(gz/div);for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){const i=i0+di,j=j0+dj;if(eligible.has(cell(i,j)))continue;const xx=x0+i*step,zz=z0+j*step;edge=Math.min(edge,Math.hypot(Math.max(xx-x,0,x-xx-step),Math.max(zz-z,0,z-zz-step)));}return edge;};
 let maxResidual=0;for(const k of eligible){const i=k%nx,j=Math.floor(k/nx);for(let b=0;b<=div;b++)for(let a=0;a<=div;a++){const gx=i*div+a,gz=j*div+b,key=keyAt(gx,gz);if(values.has(key))continue;const x=x0+gx*fine,z=z0+gz*fine,h=ground(x,z),q=lowerPordoiProject(x,z),src=lowerPordoiSourceGround(x,z),edge=edgeDistance(gx,gz,x,z),wt=edge>0&&src!==null?(1-smooth(12,widthM,q.dist))*smooth(lo+3,lo+45,q.at)*(1-smooth(hi-28,hi-3,q.at))*smooth(6,15,distToOther(x,z))*smooth(0,12,edge):0;const canonical=referenceTerrain?.heightAt(x,z),refWeight=canonical!=null&&edge>0?(1-smooth(18,widthM,q.dist))*smooth(lo+3,lo+20,q.at)*(1-smooth(hi-20,hi-3,q.at))*smooth(6,15,distToOther(x,z))*smooth(0,12,edge):0,sourceResidual=wt?(src-h)*wt:0,v=sourceResidual*(1-refWeight)+(canonical==null?0:(canonical-h)*refWeight);if(!Number.isFinite(h)||!Number.isFinite(v))return null;values.set(key,{gx,gz,x,z,h,v,edge,lowProtected:!edge,canonicalLocked:refWeight>=.999999,refWeight});maxResidual=Math.max(maxResidual,Math.abs(v));}}
 // Cap residual grade with symmetric sign-preserving projection; never alter
 // exact zero original boundaries, source coverage or out-of-corridor nodes.
 const cap=.40*fine;for(let pass=0;pass<150;pass++){let changed=false;for(const p of values.values())for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){if(p.canonicalLocked)continue;const q=values.get(keyAt(p.gx+dx,p.gz+dz));if(!q)continue;const v=p.v>=0?Math.max(0,Math.min(p.v,q.v+cap)):Math.min(0,Math.max(p.v,q.v-cap));if(Math.abs(v-p.v)>1e-7){p.v=v;changed=true;}}if(!changed)break;}
 let maxGrade=0,maxReferenceGrade=0,boundaryNodes=0,changed=0;for(const p of values.values()){if(!p.edge){boundaryNodes++;if(Math.abs(p.v)>1e-8)return null;}if(Math.abs(p.v)>1e-6)changed++;for(const [dx,dz] of [[1,0],[0,1]]){const q=values.get(keyAt(p.gx+dx,p.gz+dz));if(q){const d=Math.abs(p.v-q.v)/fine;if(p.canonicalLocked||q.canonicalLocked)maxReferenceGrade=Math.max(maxReferenceGrade,d);else maxGrade=Math.max(maxGrade,d);}}}if(maxGrade>.400001||!changed)return null;
 const cells=new Map();for(const k of eligible){const i=k%nx,j=Math.floor(k/nx),delta=new Float64Array(width*width);for(let b=0;b<=div;b++)for(let a=0;a<=div;a++)delta[b*width+a]=values.get(keyAt(i*div+a,j*div+b)).v;if(delta.some(v=>Math.abs(v)>1e-8))cells.set(k,{i,j,x:x0+i*step,z:z0+j*step,delta,cutters:[]});}
 const heightAt=(x,z)=>{const fx=(x-x0)/step,fz=(z-z0)/step,i=Math.floor(fx),j=Math.floor(fz),c=cells.get(cell(i,j));if(!c)return null;const u=(fx-i)*div,v=(fz-j)*div,a=Math.min(div-1,Math.floor(u)),b=Math.min(div-1,Math.floor(v)),t=u-a,q=v-b,k=b*width+a,d=c.delta;return ground(x,z)+(t+q<=1?d[k]+(d[k+1]-d[k])*t+(d[k+width]-d[k])*q:d[k+width+1]+(d[k+width]-d[k+width+1])*(1-t)+(d[k+1]-d[k+width+1])*(1-q));};
 return{grid,div,width,fine,ground,heightAt,cells,values,keyAt,contains:(i,j)=>cells.has(cell(i,j)),attachCut(cut){for(const [k,c] of cells)c.cutters=cut.cells.get(k)??[];},stats:{cells:cells.size,changed,boundaryNodes,maxResidualM:maxResidual,maxResidualGrade:maxGrade,maxCanonicalResidualGrade:maxReferenceGrade,canonicalCoreNodes:[...values.values()].filter(p=>p.canonicalLocked).length,plannedFineTriangles:cells.size*div*div*2}};
}
// Atomic source preparation, preserving source stations and baseline fillet XY.
export function prepareLowerPordoiCandidate(route,baselineFillet,density,ground,derived=null,canonicalGround=ground){
 if(baselineFillet&&(!baselineFillet.points?.length||!baselineFillet.renderStations))return null;
 const isFull=route.loop&&['sim-sellaronda-forward','sim-sellaronda-reverse'].includes(route.simulation.id),profile=isFull?planLowerPordoiProfile(route):(derived??planLowerPordoiDerivedProfile(route));if(!profile)return null;
 const rev=route.simulation.id.endsWith('-reverse'),before=route.stations,stations=makeSimulatedStations(profile.road,before.lengthM,{loop:!!route.loop}),rawPoints=route.road.map(([x,y,z],i)=>{const expected=rev?51549.98*(1-before.stationAtRow(i)/before.lengthM):before.stationAtRow(i),q=lowerPordoiProject(x,z),at=isFull?(rev?(q.dist<=1&&Math.abs(q.at-expected)<100?q.at:Infinity):expected):(q.dist<=1&&q.at>=lo-20&&q.at<=hi+20?q.at:Infinity);return{x,y,z,at};});
 const n=Math.max(2,Math.round(route.cells*density)),grid={x0:-route.size/2,z0:-route.size/2,step:route.size/n,nx:n,nz:n},canonicalN=route.cells,canonicalGrid={x0:-route.size/2,z0:-route.size/2,step:route.size/canonicalN,nx:canonicalN,nz:canonicalN},canonicalTerrain=planLowerPordoiTerrain({ground:canonicalGround,grid:canonicalGrid,rawPoints});if(!canonicalTerrain)return null;const terrain=density===1?canonicalTerrain:planLowerPordoiTerrain({ground,grid,rawPoints,referenceTerrain:canonicalTerrain});if(!terrain)return null;
 const referenceGround=(x,z)=>canonicalTerrain.heightAt(x,z)??canonicalGround(x,z);
 const points=baselineFillet?.points.map(([x,y,z],i)=>[x,y+stations.elevationAt(baselineFillet.renderStations[i])-before.elevationAt(baselineFillet.renderStations[i]),z]);
 const ascent=road=>road.slice(1).reduce((sum,p,i)=>sum+Math.max(0,p[1]-road[i][1]),0),ascentDelta=ascent(profile.road)-ascent(route.road);
 // Rebuild exact source gate fingerprints. Full ring keeps its native-tested
 // landmark inference, verified equal to independently loaded source metadata.
 const climbs=isFull?rebuildLowerPordoiRingClimbs(route,profile.road,stations):buildSimulatedClimbGates({routeId:route.simulation.id,road:profile.road,stations,landmarks:route.climbLandmarks,region:'sellaronda'});
 if(!climbs||climbs.length!==route.climbs.length||climbs.some((c,i)=>c.id!==route.climbs[i].id||c.startMeters!==route.climbs[i].startMeters||c.summitMeters!==route.climbs[i].summitMeters))return null;
 return{profile,terrain,referenceGround,baselineRoad:route.road,stations,fillet:baselineFillet?{...baselineFillet,points}:null,ascentDelta,climbs,stats:{baselineRawFallback:!baselineFillet,rawRows:profile.changed.length,ascentDelta,sourceGround:true,modeledProfile:true,sourceScopeM:[lo,hi],terrain:terrain.stats}};
}
// Scoped material/underlay finish for the tested lower Pordoi earth support.
// Does not add triangles, expand footprint, replace cut walls or change road grade.
export function finishLowerPordoiSupport(g,{stoneWeights,ground,nearest,appearance}){
 const p=g.attributes.position,mix=g.attributes.aMix,color=g.attributes.color,shade=g.attributes.aShade;let raised=0,maxRaise=0,painted=0,maxGroundBlend=0;const local=[];
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),y=p.getY(i);if(x<S.bounds[0]||x>S.bounds[2]||z<S.bounds[1]||z>S.bounds[3])continue;
  const ref=lowerPordoiProject(x,z),weight=smooth(lo+3,lo+28,ref.at)*(1-smooth(hi-28,hi-3,ref.at));if(!weight||ref.dist>18)continue;
  const near=nearest(x,z,18);if(!near||Math.abs(lowerPordoiProject(near.x,near.z).at-ref.at)>9||lowerPordoiProject(near.x,near.z).dist>1)continue;
  const gy=ground(x,z);if(!Number.isFinite(gy))continue;
  // Old shared support applies a uniform -.18m crown drop. On this exact dry-land
  // corridor restore a little of the crown under the overlapping asphalt/shoulder.
  // Outer shoulder surface is road Y-.07m; leave at least .015m clearance.
  const crown=weight*(1-smooth(3.55,3.8,near.d))*smooth(.08,.30,y-gy);
  const dy=Math.max(0,Math.min(.08*crown,near.y-.085-y));
  if(dy>1e-6&&near.d<=3.8&&y>=near.y-.25){p.setY(i,y+dy);raised++;maxRaise=Math.max(maxRaise,dy);}
  local.push({i,x,z,gy,weight});
 }
 if(raised){p.needsUpdate=true;g.computeVertexNormals();}
 const n=g.attributes.normal;
 for(const {i,x,z,gy,weight} of local){
  const y=p.getY(i),gap=y-gy,nearGround=1-smooth(.10,1.15,Math.abs(gap)),a=appearance(x,z),ny=Math.abs(n.getY(i));
  if(!a||![...a].every(Number.isFinite))continue;
  // Actual support slope remains rock where steep, but its toe merges into the
  // existing terrain samples instead of a separate white/brown material sheet.
  const slopeRock=smooth(.82,.48,ny),rock=Math.max(stoneWeights[i]*.80,slopeRock),blend=nearGround*.88;
  const targetRock=rock*(1-blend)+a[3]*blend;
  mix.setXY(i,mix.getX(i)*(1-weight)+targetRock*weight,mix.getY(i)*(1-weight)+a[4]*nearGround*weight);
  color.setXYZ(i,...[0,1,2].map(k=>1+(a[k]-1)*weight*(.45+.55*nearGround)));
  shade.setX(i,1+(a[5]-1)*weight*nearGround);
  // At the buried toe, use the same rendered height function to avoid a normal
  // discontinuity across two touching meshes. Do not modify surface positions.
  const d=.65,gx=ground(x-d,z)-ground(x+d,z),gz=ground(x,z-d)-ground(x,z+d),len=Math.hypot(gx,2*d,gz),w=weight*nearGround*.70;
  if(len>0&&Number.isFinite(len)){const v=[n.getX(i)*(1-w)+gx/len*w,n.getY(i)*(1-w)+2*d/len*w,n.getZ(i)*(1-w)+gz/len*w],l=Math.hypot(...v);if(l>0)n.setXYZ(i,...v.map(t=>t/l));}
  painted++;maxGroundBlend=Math.max(maxGroundBlend,nearGround);
 }
 for(const a of [n,mix,color,shade])a.needsUpdate=true;
 return {raised,maxRaise,painted,maxGroundBlend,geometryExpanded:false};
}
// A derivative must carry the complete same physical source corridor, not just
// a nearby road. Requires monotonic raw station order and old model <= .15m
// from canonical raw Y. All other rows are bit-identical.
export function planLowerPordoiDerivedProfile(route){
 if(route?.simulation?.region!=='sellaronda'||!Array.isArray(route.terrainOriginEPSG25832)||route.terrainOriginEPSG25832.length!==2||route.terrainOriginEPSG25832.some((v,i)=>!Number.isFinite(v)||Math.abs(v-S.originEPSG25832[i])>.001))return null;
 const matches=[];for(let i=0;i<route.road.length;i++){
  const [x,y,z]=route.road[i];if(x<S.bounds[0]||x>S.bounds[2]||z<S.bounds[1]||z>S.bounds[3])continue;
  const q=lowerPordoiProject(x,z);if(q.at<=lo||q.at>=hi||q.dist>5)continue;
  if(q.dist>1)return null;const j=A.findIndex(a=>a[0]>=q.at),a=A[j-1],b=A[j],t=(q.at-a[0])/(b[0]-a[0]),old=a[3]*(1-t)+b[3]*t;
  if(Math.abs(y-old)>.15)return null;matches.push({i,s:route.stations.stationAtRow(i),at:q.at,dist:q.dist,delta:q.delta});
 }
 if(matches.length<70||matches.length>80||Math.abs(matches.at(-1).at-matches[0].at)<570)return null;
 const sign=Math.sign(matches.at(-1).at-matches[0].at);for(let i=1;i<matches.length;i++)if(matches[i].i!==matches[i-1].i+1||(matches[i].at-matches[i-1].at)*sign<=0||Math.abs(matches[i].at-matches[i-1].at)>12)return null;
 const road=route.road.map(p=>p.slice());for(const q of matches)road[q.i][1]+=q.delta;
 const stations=makeSimulatedStations(road,route.stations.lengthM,{loop:!!route.loop});
 const ascent=pts=>pts.slice(1).reduce((sum,p,i)=>sum+Math.max(0,p[1]-pts[i][1]),0),ascentDelta=ascent(road)-ascent(route.road);
 return {road,stations,changed:matches,direction:sign>0?'forward':'reverse',ascentDelta,ascentMeters:route.simulation.ascentMeters+ascentDelta,sourceScopeM:[lo,hi],modeled:true};
}

export function rebuildLowerPordoiRingClimbs(route,road,stations){
 if(!route.loop||route.climbs?.length!==4||!['sim-sellaronda-forward','sim-sellaronda-reverse'].includes(route.simulation.id))return null;
 const landmarks=route.climbs.map(c=>({id:c.id.split(':').at(-1),name:c.name,foot:route.road[Math.round(route.stations.rowAtStation(c.startMeters))],top:route.road[Math.round(route.stations.rowAtStation(c.summitMeters))]}));
 const result=buildSimulatedClimbGates({routeId:route.simulation.id,road,stations,landmarks,region:'sellaronda'});
 if(result.length!==4||result.some((c,i)=>c.id!==route.climbs[i].id||c.startMeters!==route.climbs[i].startMeters||c.summitMeters!==route.climbs[i].summitMeters))return null;
 return result;
}
// The legacy standalone decorative shoulder goes out to 6.8m; the actual SIM
// cut+shoulder+source terrain owns this lower Pordoi section. The exact 4.05m
// shoulder/cut shared edge can miss a vertical ray by one Float32 ULP, so retain
// the existing underlay to 4.10m; trim ONLY its unsupported outer width. Preserve
// indices, near edge, all previous texture station V values and outside rows.
export function trimLowerPordoiLegacyShoulder(g,points,sourceOwner){
 const p=g.attributes.position,uv=g.attributes.uv;if(!p||!uv||p.count!==uv.count||p.count%2||!points?.length||typeof sourceOwner!=='function')return {trimmedRows:0};
 let trimmedRows=0,maxTrim=0;for(let i=0;i<p.count/2;i++){
  const a=points[i%points.length],q=lowerPordoiProject(a.x,a.z);if(q.dist>1||q.at<=lo+5||q.at>=hi-5||!sourceOwner(a.x,a.z))continue;
  const weight=smooth(lo+5,lo+22,q.at)*(1-smooth(hi-22,hi-5,q.at));if(!weight)continue;
  const d=[Math.hypot(p.getX(i*2)-a.x,p.getZ(i*2)-a.z),Math.hypot(p.getX(i*2+1)-a.x,p.getZ(i*2+1)-a.z)],far=d[0]>d[1]?i*2:i*2+1,near=far===i*2?i*2+1:i*2,outer=Math.max(...d),inner=Math.min(...d);if(inner<3.45||inner>3.55||outer<6.75||outer>6.85)continue;
  const factor=1-weight*(1-(4.10-inner)/(outer-inner));
  p.setXYZ(far,p.getX(near)+(p.getX(far)-p.getX(near))*factor,p.getY(near)+(p.getY(far)-p.getY(near))*factor,p.getZ(near)+(p.getZ(far)-p.getZ(near))*factor);
  uv.setX(far,uv.getX(near)+(uv.getX(far)-uv.getX(near))*factor);trimmedRows++;maxTrim=Math.max(maxTrim,(outer-inner)*(1-factor));
 }
 if(trimmedRows){p.needsUpdate=true;uv.needsUpdate=true;g.computeVertexNormals();}return {trimmedRows,maxTrim,retainedWidthM:4.10};
}
export function lowerPordoiSourceSupportSpan(a,b,sourceOwner){
 if(!a||!b||!sourceOwner)return false;const q=lowerPordoiProject(a.x,a.z),r=lowerPordoiProject(b.x,b.z);return q.at>=lo+5&&q.at<=hi-5&&r.at>=lo+5&&r.at<=hi-5&&q.dist<=1&&r.dist<=1&&Math.abs(q.at-r.at)<=12&&sourceOwner((a.x+b.x)/2,(a.z+b.z)/2);
}
// Shared structural owner. D100 source-ground classification is independent
// of graphics density. Preserve original actual masks outside the verified
// corridor; only an automatic upper-boundary tail may be handled separately.
export function planLowerPordoiStructures({before,after,loop=false,groundBefore,groundAfter,referenceGround,allowUpperTail=false}){
 const rawBefore=before.map(([x,y,z])=>({x,y,z})),rawAfter=after.map(([x,y,z])=>({x,y,z}));
 if(before.length!==after.length||before.some((p,i)=>p[0]!==after[i][0]||p[2]!==after[i][2]))return null;
 const oldB=planSimulatedBridges(rawBefore,groundBefore),oldR=planSimulatedAutomaticRoofs(rawBefore,sellaRawRights(before,loop),groundBefore),newB=planSimulatedBridges(rawAfter,groundAfter),newR=planSimulatedAutomaticRoofs(rawAfter,sellaRawRights(after,loop),groundAfter),refB=planSimulatedBridges(rawAfter,referenceGround),refR=planSimulatedAutomaticRoofs(rawAfter,sellaRawRights(after,loop),referenceGround);
 const owner=new Set();for(let i=0;i<rawAfter.length;i++){const p=rawAfter[i];if(p.x<S.bounds[0]||p.x>S.bounds[2]||p.z<S.bounds[1]||p.z>S.bounds[3])continue;const q=lowerPordoiProject(p.x,p.z);if(q.dist<=1&&q.at>=lo&&q.at<=hi)owner.add(i);}
 if(owner.size<70||owner.size>80)return null;
 const bridge=oldB.bridge.slice(),roof=oldR.slice(),stats={ownedRows:owner.size,referenceBridges:0,referenceRoofs:0,actualLocalBridges:0,actualLocalRoofs:0,removedCoarseRoofs:0,upperTail:0,outsideChanged:0,maxLocalGap:0};
 for(let i=0;i<rawAfter.length;i++){
  if(owner.has(i)){stats.referenceBridges+=refB.bridge[i];stats.referenceRoofs+=refR[i];stats.actualLocalBridges+=newB.bridge[i];stats.actualLocalRoofs+=newR[i];stats.removedCoarseRoofs+=oldR[i]&&!refR[i];stats.maxLocalGap=Math.max(stats.maxLocalGap,newB.gaps[i]);bridge[i]=refB.bridge[i];roof[i]=refR[i];if(refB.bridge[i]||refR[i]||newB.gaps[i]>=7||newR[i])return null;continue;}
  if(oldR[i]!==newR[i])return null; // No new or removed roofs outside source owner.
  if(oldB.bridge[i]===newB.bridge[i])continue;
  // The old >7m gap inside source scope can dilate one automated bridge row
  // just past the zero-delta upper endpoint. It is not a real new bridge.
  const p=rawAfter[i],q=lowerPordoiProject(p.x,p.z),nearOwner=owner.has(i-1)||owner.has(i+1);
  if(allowUpperTail&&oldB.bridge[i]===1&&newB.bridge[i]===0&&q.at===hi&&q.dist<=8.1&&nearOwner&&newB.gaps[i]<7&&before[i][1]===after[i][1]&&Math.abs(groundBefore(p.x,p.z)-groundAfter(p.x,p.z))<1e-6){bridge[i]=0;stats.upperTail++;continue;}
  return null; // Any other outside classification change needs source review.
 }
 return {bridge,roof,gaps:newB.gaps,stats};
}
