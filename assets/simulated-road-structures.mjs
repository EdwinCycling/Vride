import {smoothSimulatedCutNormals} from './simulated-cut-wall-normals.mjs?v=1';
import {planSimulatedBridgeRails} from './simulated-bridge-rails.mjs?v=1';
// Virtual structures are designed from the rendered ground, not from claims
// about real bridges. The pavement remains the shared ride surface.
export function planSimulatedBridges(points,ground){
 const gaps=Float32Array.from(points,p=>Math.max(0,p.y-ground(p.x,p.z)));
 const bridge=new Uint8Array(points.length);
 for(let i=0;i<points.length;i++)if(gaps[i]>7){
  for(let j=Math.max(0,i-2);j<=Math.min(points.length-1,i+2);j++)bridge[j]=1;
 }
 // Join very short breaks so that a deck never has a one-row gap.
 for(let i=1;i<bridge.length-2;i++){
  if(bridge[i-1]&&!bridge[i]&&(bridge[i+1]||bridge[i+2]))bridge[i]=1;
 }
 return {gaps,bridge};
}
// Keep the existing center-supported nonbridge spans, but also let the shared
// embankment builder examine an exposed cross-slope edge. A mountain road may
// sit on its center ground while the downhill shoulder hangs above open air.
// This gate does not emit any geometry: the builder independently verifies
// its actual 3.65m edge gap and clearFootprint against every lower road.
export function simulatedEarthSupportSpan(points,rights,ground,bridgePlan,i,j){
 if(bridgePlan.bridge[i]||bridgePlan.bridge[j])return false;
 if(Math.max(bridgePlan.gaps[i],bridgePlan.gaps[j])>.15)return true;
 for(const row of [i,j]){const p=points[row],r=rights[row];if(!p||!r)continue;
  for(const side of [-1,1]){const y=ground(p.x+r.x*side*3.65,p.z+r.z*side*3.65);if(Number.isFinite(y)&&p.y+.015-y>=.4)return true;}
 }return false;
}
// A newly eligible (previously center-rejected) cross-slope span may have a
// small unsupported outer shoulder beyond the embankment's 3.65m edge. Join
// only that exposed strip to actual rendered terrain, with a narrow tapered
// toe or vertical fallback when the existing lower-road guard permits it.
export function planSimulatedDownhillShoulderFill({points,rights,rows,ground,bridgePlan,widths,index,clearFootprint},i,side){
 const j=i+1;if(!points[i]||!points[j]||!rights[i]||!rights[j]||!rows[i]||!rows[j]||typeof clearFootprint!=='function'||bridgePlan.bridge[i]||bridgePlan.bridge[j])return null;
 if(Math.max(bridgePlan.gaps[i],bridgePlan.gaps[j])>.15||!simulatedEarthSupportSpan(points,rights,ground,bridgePlan,i,j))return null;
 const edgeWidths=side<0?widths?.left:widths?.right;if(!edgeWidths||edgeWidths[i]>4.06||edgeWidths[j]>4.06)return null;
 const edge=(row,d)=>({x:Math.fround(points[row].x+rights[row].x*side*d),y:points[row].y-.075,z:Math.fround(points[row].z+rights[row].z*side*d)});
 const a=edge(i,4.05),b=edge(j,4.05),ga=a.y-ground(a.x,a.z)-.025,gb=b.y-ground(b.x,b.z)-.025;
 if(!Number.isFinite(ga)||!Number.isFinite(gb)||Math.min(ga,gb)<0||Math.max(ga,gb)<.4)return null;
 const wa=Math.min(.85,ga*.5),wb=Math.min(.85,gb*.5),anchors=[rows[i],rows[j]];
 for(const scale of [1,.75,.5,.25,0]){
  const toeA=edge(i,4.05+wa*scale),toeB=edge(j,4.05+wb*scale);toeA.y=ground(toeA.x,toeA.z)+.025;toeB.y=ground(toeB.x,toeB.z)+.025;
  if(!Number.isFinite(toeA.y)||!Number.isFinite(toeB.y)||toeA.y>a.y||toeB.y>b.y)continue;
  if(clearFootprint(index,anchors,[a,b,toeA],{allLevels:true})&&clearFootprint(index,anchors,[b,toeB,toeA],{allLevels:true}))return {toeA,toeB,reachA:wa*scale,reachB:wb*scale,topA:a,topB:b};
 }return null;
}
// The two native-audited Galibier hairpins use the same local EPSG2154
// source coordinates in both complete Marmotte variants/directions. No
// operation on the pavement, the source route, or other cut owners.
export function galibierFoldGuardScope(id,origin){
 return /^sim-(reverse-)?marmotte-(glandon|croix)$/.test(id)&&Array.isArray(origin)&&origin.length===2&&Number.isFinite(origin[0])&&Number.isFinite(origin[1])&&Math.abs(origin[0]-954495.8)<.001&&Math.abs(origin[1]-6459032.305)<.001;
}
export function galibierFoldGuardAtSpan(points,i){
 const inside=p=>p&&p.x>=13880&&p.x<=14020&&p.z>=12790&&p.z<=12950;
 return inside(points[i])&&inside(points[i+1]);
}
// Audited physical supplementary cut sites, shared by full and matching
// published sector routes. Datum + exact route ID + bounded physical rectangle
// are all required; no global curve/road/terrain modification.
const SELLA_CUT_BOXES=[[4140,4240,900,995]];
const HUEZ_CUT_BOXES=[[-15190,-15100,13410,13500],[-15120,-15025,13300,13395],[-14805,-14710,12430,12525]];
const CROIX_CUT_BOXES=[[4850,4935,-5250,-5160],[4610,4710,-5345,-5250]];
const sameCutDatum=(origin,e,n)=>Array.isArray(origin)&&origin.length===2&&Number.isFinite(origin[0])&&Number.isFinite(origin[1])&&Math.abs(origin[0]-e)<.001&&Math.abs(origin[1]-n)<.001;
export function sourceSupplementaryCutFoldGuard(id,origin){
 let boxes=[];
 if(sameCutDatum(origin,716527.4756763623,5155429.7860590685)&&['sim-sellaronda-forward','sim-sellaronda-reverse','sim-sella-pordoi-campolongo-forward','sim-sella-campolongo-pordoi-reverse'].includes(id))boxes=SELLA_CUT_BOXES;
 if(sameCutDatum(origin,954495.8,6459032.305)){
  if(/^sim-(reverse-)?marmotte-(glandon|croix)$/.test(id)||['sim-huez-classic-rifnel-forward','sim-huez-classic-rifnel-reverse'].includes(id))boxes=HUEZ_CUT_BOXES;
  if(['sim-marmotte-croix','sim-reverse-marmotte-croix','sim-croix-east-forward','sim-croix-east-reverse'].includes(id))boxes=[...boxes,...CROIX_CUT_BOXES];
 }
 if(!boxes.length)return null;
 const inside=(p,b)=>p&&p.x>=b[0]&&p.x<=b[1]&&p.z>=b[2]&&p.z<=b[3];
 return (points,i)=>boxes.some(b=>inside(points[i],b)&&inside(points[i+1],b));
}
// Supplemental inside cuts can fold when adjacent row normals intersect
// before their requested rim. Cap both participating rows BEFORE that
// physical intersection. The same final widths feed the terrain mask and
// the existing three-band wall renderer. Minimum shoulder is inviolate.
function guardFoldedCutWidths(points,rights,original,shoulderAtRow,eligibleSpan){
 if(points.length<2)return original;
 const n=points.length,eligible=new Uint8Array(n-1),allowed=new Uint8Array(n),base=i=>Math.fround(shoulderAtRow?.(i)??4.05),out={left:original.left.slice(),right:original.right.slice()},cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x),edge=(i,w)=>({x:Math.fround(points[i].x+rights[i].x*w),z:Math.fround(points[i].z+rights[i].z*w)}),lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
 let any=false;
 for(let i=0;i<n-1;i++)if(eligibleSpan(points,i)){eligible[i]=allowed[i]=allowed[i+1]=1;any=true;}
 if(!any)return original;
 const det=(a,b)=>a.x*b.z-a.z*b.x,margin=.25,eps=.002;
 for(const [key,side] of [['left',-1],['right',1]]){
  const w=out[key];
  for(let i=0;i<n-1;i++)if(eligible[i]){
   const j=i+1,u={x:rights[i].x*side,z:rights[i].z*side},v={x:rights[j].x*side,z:rights[j].z*side},d={x:points[j].x-points[i].x,z:points[j].z-points[i].z},den=det(u,v);
   if(Math.abs(den)<1e-8)continue;
   const a=det(d,v)/den,b=det(d,u)/den;
   // Parallel/diverging normals or an intersection at/below minimum
   // shoulder do not authorize any width change. Validation below fails
   // closed if existing non-invertible geometry cannot be repaired.
   if(a<base(i)+margin||b<base(j)+margin)continue;
   w[i]=Math.max(base(i),Math.min(w[i],a-margin));w[j]=Math.max(base(j),Math.min(w[j],b-margin));
  }
  // Reapply existing longitudinal taper exclusively within admitted spans.
  for(let i=1;i<n;i++)if(eligible[i-1])w[i]=Math.max(base(i),Math.min(w[i],w[i-1]+2.5));
  for(let i=n-2;i>=0;i--)if(eligible[i])w[i]=Math.max(base(i),Math.min(w[i],w[i+1]+2.5));
 }
 for(let i=0;i<n-1;i++){
  const changed=out.left[i]!==original.left[i]||out.right[i]!==original.right[i]||out.left[i+1]!==original.left[i+1]||out.right[i+1]!==original.right[i+1];
  if(!eligible[i]&&!changed)continue;
  for(const [key,side] of [['left',-1],['right',1]]){
   const w=out[key];if(changed&&Math.abs(w[i]-w[i+1])>2.50001)return original;
   if(w[i]<base(i)||w[i+1]<base(i+1)||w[i]>original[key][i]||w[i+1]>original[key][i+1]||(!allowed[i]&&w[i]!==original[key][i])||(!allowed[i+1]&&w[i+1]!==original[key][i+1]))return original;
   const a=edge(i,side*base(i)),b=edge(i+1,side*base(i+1)),c=edge(i,side*w[i]),d=edge(i+1,side*w[i+1]);
   if(side*cross(points[i],points[i+1],a)<-eps||side*cross(points[i+1],b,a)<-eps)return original;
   for(let band=0;band<3;band++){
    const p=lerp(a,c,band/3),q=lerp(b,d,band/3),u=lerp(a,c,(band+1)/3),v=lerp(b,d,(band+1)/3);
    if(side*cross(p,q,u)<-eps||side*cross(q,v,u)<-eps)return original;
   }
  }
  // Validate exactly the diagonal used by makeSimulatedTerrainCutIndex.
  const a=edge(i,-out.left[i]),b=edge(i,out.right[i]),c=edge(i+1,-out.left[i+1]),d=edge(i+1,out.right[i+1]);
  if(cross(a,b,c)>eps||cross(b,d,c)>eps)return original;
 }
 return out;
}
export function planSimulatedCutWidths(points,rights,ground,nearest,lengthMeters,stationAtRow=i=>i/(points.length-1)*lengthMeters,{loop=false,shoulderAtRow=null,narrowProtectedAtRow=null,foldGuardAtSpan=null}={}){
 const result={left:new Float32Array(points.length),right:new Float32Array(points.length)};
 for(const [name,sign] of [['left',-1],['right',1]]){
  const widths=result[name];
  for(let i=0;i<points.length;i++){
   const p=points[i],r=rights[i],base=shoulderAtRow?.(i)??4.05,x=p.x+r.x*sign*base,z=p.z+r.z*sign*base;
   const rise=Math.max(0,ground(x,z)-p.y);
   let width=base+(narrowProtectedAtRow?.(i)?Math.min(Math.max(0,3.8-base),rise*2.7):Math.min(14,rise*1.35));
   const station=stationAtRow(i);
   while(width>base+.01){
    const near=nearest(p.x+r.x*sign*width,p.z+r.z*sign*width,width+2);
    const gap=near?Math.abs(near.segmentProgressMeters-station):Infinity;
    if(!near||(loop?Math.min(gap,Math.abs(lengthMeters-gap)):gap)<40||near.d>width*.90)break;
    width=Math.max(base,width*.72);
   }
   widths[i]=width;
  }
  // Limit changes in the cut slope width without widening into another road.
  if(loop)widths[0]=widths[widths.length-1]=Math.min(widths[0],widths.at(-1));
  for(let i=1;i<widths.length;i++)widths[i]=Math.min(widths[i],widths[i-1]+2.5);
  for(let i=widths.length-2;i>=0;i--)widths[i]=Math.min(widths[i],widths[i+1]+2.5);
  if(loop){widths[0]=widths[widths.length-1]=Math.min(widths[0],widths.at(-1));for(let i=1;i<widths.length;i++)widths[i]=Math.min(widths[i],widths[i-1]+2.5);for(let i=widths.length-2;i>=0;i--)widths[i]=Math.min(widths[i],widths[i+1]+2.5);}
 }
 return typeof foldGuardAtSpan==="function"?guardFoldedCutWidths(points,rights,result,shoulderAtRow,foldGuardAtSpan):result;
}
export function mountSimulatedBridges(THREE,scene,points,ground,bridge,rights,{sourceRowAt=null}={}){
 const slabs=[],rails=[],columns=[],right=new THREE.Vector3(),forward=new THREE.Vector3(),up=new THREE.Vector3();
 const matrix=new THREE.Matrix4(),rotation=new THREE.Quaternion(),position=new THREE.Vector3(),scale=new THREE.Vector3();
 const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
 function box(list,a,b,width,height){
  forward.subVectors(b,a);const length=forward.length();if(length<1e-5)return;
  forward.multiplyScalar(1/length);right.set(forward.z,0,-forward.x).normalize();up.crossVectors(forward,right).normalize();
  matrix.makeBasis(right,up,forward);rotation.setFromRotationMatrix(matrix);
  position.copy(a).add(b).multiplyScalar(.5);scale.set(width,height,length+.08);
  list.push(new THREE.Matrix4().compose(position,rotation,scale));
 }
 function vertical(list,x,z,low,high,width){
  if(high<=low)return;
  list.push(new THREE.Matrix4().makeScale(width,high-low,width).setPosition(x,(high+low)/2,z));
 }
 const side=(p,r,d,y)=>vec(p.x+r.x*d,p.y+y,p.z+r.z*d);
 for(let i=0;i<points.length-1;i++){
  if(!bridge[i]&&!bridge[i+1])continue;
  const a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
  const r={x:-dz/len,z:dx/len};
  box(slabs,vec(a.x,a.y-.47,a.z),vec(b.x,b.y-.47,b.z),7.65,.65);
  const phase=sourceRowAt?sourceRowAt(i):i;
  if(Math.abs(phase-Math.round(phase))<1e-6&&Math.round(phase)%3===0){
   const floor=ground(a.x,a.z)-.5;
   if(a.y-.8-floor>1){
    vertical(columns,a.x,a.z,floor,a.y-.72,1.35);
    box(columns,side(a,r,-3.1,-.85),side(a,r,3.1,-.85),.95,.62);
   }
  }
 }
 const railPlan=planSimulatedBridgeRails(points,bridge,{rights});
 for(const {a,b} of railPlan.panels)for(const h of [.48,.91])box(rails,vec(a.x,a.y+h,a.z),vec(b.x,b.y+h,b.z),.09,.10);
 for(const p of railPlan.posts)vertical(rails,p.x,p.z,p.baseY,p.y+1,.085);
 const geo=new THREE.BoxGeometry(1,1,1),group=new THREE.Group();group.name='Virtual viaducts';scene.add(group);
 for(const [list,color] of [[slabs,0x77756b],[rails,0x747c7a],[columns,0x838071]]){
  if(!list.length)continue;
  const mesh=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({color,roughness:.88}),list.length);
  if(list===slabs){mesh.name='Virtual bridge deck';mesh.userData.weatherShelter=true;}
  list.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);
 }
 return {group,slabs:slabs.length,railAudit:{panels:railPlan.panels.length,posts:railPlan.posts.length,omitted:railPlan.omitted,proposed:railPlan.proposed}};
}

// A local soft-soil cut rounds the toe and crest without moving either
// boundary; it is never used for ordinary rock, road or support surfaces.
export function simulatedCutSlopeFraction(t,roundness=0){const u=Math.max(0,Math.min(1,t)),w=Math.max(0,Math.min(1,roundness));return Math.pow(u,.83)*(1-w)+u*u*(3-2*u)*w;}
// The regular cut terrain has triangles divided along local u+v=1. A road
// row is not guaranteed to stay inside one triangle. Split the outer rim at
// every vertical, horizontal and diagonal grid crossing, then sample the
// same rendered ground. Internal band edge and all road/cut XY are unchanged.
export function simulatedCutRimSections(innerA,innerB,outerA,outerB,ground,grid){
 const {x0,z0,step}=grid??{};
 if(!Number.isFinite(x0)||!Number.isFinite(z0)||!(Number.isFinite(step)&&step>0))return [[innerA,innerB,outerA,outerB]];
 const ax=(outerA.x-x0)/step,az=(outerA.z-z0)/step,bx=(outerB.x-x0)/step,bz=(outerB.z-z0)/step;
 if(![ax,az,bx,bz].every(Number.isFinite))return [[innerA,innerB,outerA,outerB]];
 const t=[0,1],crossings=(a,b)=>{if(Math.abs(a-b)<1e-10)return;for(let n=Math.ceil(Math.min(a,b));n<=Math.floor(Math.max(a,b));n++){const u=(n-a)/(b-a);if(u>1e-7&&u<1-1e-7)t.push(u);}};
 crossings(ax,bx);crossings(az,bz);crossings(ax+az,bx+bz);t.sort((a,b)=>a-b);
 const unique=t.filter((v,i)=>!i||v-t[i-1]>1e-7);if(unique.length===2)return [[innerA,innerB,outerA,outerB]];
 const lerp=(a,b,u)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u});
 const inner=unique.map(u=>u===0?innerA:u===1?innerB:lerp(innerA,innerB,u));
 const outer=unique.map(u=>{if(u===0)return outerA;if(u===1)return outerB;const p=lerp(outerA,outerB,u),y=ground(p.x,p.z);return {...p,y:y+.025};});
 if(!outer.every(p=>Number.isFinite(p.y)))return [[innerA,innerB,outerA,outerB]];
 return inner.slice(0,-1).map((a,i)=>[a,inner[i+1],outer[i],outer[i+1]]);
}
export function simulatedCutRimTriangles(innerA,innerB,outerA,outerB,ground,grid){
 const parts=simulatedCutRimSections(innerA,innerB,outerA,outerB,ground,grid);
 return [[innerA,innerB,outerA],...parts.map(([,,a,b])=>[innerB,b,a])];
}
export function planSimulatedAutomaticRoofs(points,rights,ground){
 const rows=new Uint8Array(points.length);
 for(let i=0;i<points.length;i++){const p=points[i],r=rights[i],a=ground(Math.fround(p.x-r.x*4.05),Math.fround(p.z-r.z*4.05)),b=ground(Math.fround(p.x+r.x*4.05),Math.fround(p.z+r.z*4.05));if(a>p.y+6&&b>p.y+6)rows[i]=1;}
 for(let i=0;i<rows.length;){if(!rows[i]){i++;continue;}let j=i+1;while(j<rows.length&&rows[j])j++;if(j-i<4)rows.fill(0,i,j);i=j;}
 return rows;
}
export function mountSimulatedCutWalls(THREE,scene,points,rights,ground,{automaticRoofRows=null,rockMap,gravelMap,widths,terrainMaterial,terrainAppearance,coastal=false,onCutFace=null,cutRoundness=null,rimGrid=null,safeCutNormals=false,tunnelSourceGuard=null,openRoadSourceGuard=null,downhillFill=null,fillGrid=null,cutSurfaceTreatment=null,cutSnowTreatment=null,shoulderAtRow=null,pavementAtRow=null,rimGridAtRow=null,skipSpanAt=null}={}){
 const group=new THREE.Group();group.name='Virtual cut slopes and shoulders';scene.add(group);
 const outer=4.05,inner=3.48,outerAt=i=>shoulderAtRow?.(i)??outer,innerAt=i=>pavementAtRow?pavementAtRow(i)-.02:inner,edge=(i,offset)=>({
  x:Math.fround(points[i].x+rights[i].x*offset),y:points[i].y,z:Math.fround(points[i].z+rights[i].z*offset)
 });
 const rim=(i,side)=>edge(i,side*(side<0?(widths?.left[i]??outerAt(i)):(widths?.right[i]??outerAt(i))));
 const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
 const tunnel=automaticRoofRows?.length===points.length?automaticRoofRows:planSimulatedAutomaticRoofs(points,rights,ground);
 // A source guard is opt-in. Non-French/native callers retain their original
 // authored behavior. A French mapped source guard must explicitly identify
 // the same active named tunnel at both ends and the midpoint of each span.
 const confirmedRoofs=tunnelSourceGuard?tunnelSourceGuard.selectRoofSpans(tunnel,rights):null;
 const sourceTunnelNames=new Map();let suppressedRoofRows=0,openRoadSuppressedRoofs=0;
 // A verified open-road source only suppresses old automatic roofs, never
 // a source-confirmed tunnel or roof elsewhere. The same mask controls shelter.
 const openRoadSpans=openRoadSourceGuard&&!confirmedRoofs?Uint8Array.from({length:points.length-1},(_,i)=>+openRoadSourceGuard.isOpenSpan(i)):null;
 const rock=terrainMaterial?terrainMaterial.clone():new THREE.MeshStandardMaterial({map:rockMap||null,color:0xa2a298,roughness:1});
 rock.side=THREE.DoubleSide;
 if(terrainMaterial){
  // The terrain shader is extended later in scene initialization. Forward to
  // its final shader so both surfaces retain the same rock and grass treatment.
  rock.onBeforeCompile=function(shader,renderer){terrainMaterial.onBeforeCompile.call(this,shader,renderer);cutSurfaceTreatment?.patch(shader);};
  rock.customProgramCacheKey=()=>terrainMaterial.customProgramCacheKey()+'-virtual-cut'+(cutSurfaceTreatment?'-'+(cutSurfaceTreatment.cacheKey??'french-surface-v1'):'');
 }
 const wallMaterial=terrainMaterial&&cutSnowTreatment?rock.clone():rock;
 if(wallMaterial!==rock){wallMaterial.color=rock.color;wallMaterial.onBeforeCompile=function(shader,renderer){rock.onBeforeCompile.call(this,shader,renderer);cutSnowTreatment.patch(shader);};wallMaterial.customProgramCacheKey=()=>rock.customProgramCacheKey()+'-'+cutSnowTreatment.cacheKey;}
 const gravel=new THREE.MeshStandardMaterial({map:gravelMap||null,color:0xb7ad96,roughness:1,side:THREE.DoubleSide});
 const roof=new THREE.MeshStandardMaterial({map:rockMap||null,color:0x625e55,roughness:1,side:THREE.DoubleSide});
 // Root small grass clumps on the actual cut triangles, keeping them clear of
 // pavement and steep exposed rock. The shared geometry is instanced by chunk.
 const blades=[],bladeColors=[],grassChunks=[],grassColor=new THREE.Color(0x758349),tipColor=new THREE.Color(0xa6a45e);
 const random=(a,b)=>{let n=Math.imul(a+1,0x9e3779b1)^Math.imul(b+11,0x85ebca77);n=Math.imul(n^(n>>>16),0x21f0aaad);return ((n^(n>>>15))>>>0)/4294967296;};
 for(let i=0;i<7;i++){
  const angle=i*2.39996,dx=Math.cos(angle),dz=Math.sin(angle),x=dx*random(i,1)*.12,z=dz*random(i,1)*.12;
  const h=.19+random(i,2)*.27,tx=-dz*.026,tz=dx*.026,bend=.07+random(i,3)*.10;
  const a=[x-tx,0,z-tz],b=[x+tx,0,z+tz],c=[x+dx*bend*.35,h*.60,z+dz*bend*.35],d=[x+dx*bend,h,z+dz*bend];
  for(const [p,col] of [[a,grassColor],[b,grassColor],[c,tipColor],[a,grassColor],[c,tipColor],[d,tipColor]]){
   blades.push(...p);bladeColors.push(col.r,col.g,col.b);
  }
 }
 const grassGeo=new THREE.BufferGeometry();grassGeo.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));
 grassGeo.setAttribute('color',new THREE.Float32BufferAttribute(bladeColors,3));grassGeo.computeVertexNormals();
 const grassMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1});
 const dummy=new THREE.Object3D(),tint=new THREE.Color();
 function smoothNormals(g){
  const p=g.attributes.position,n=g.attributes.normal,shared=new Map();
  for(let i=0;i<p.count;i++){
   const key=p.getX(i)+','+p.getY(i)+','+p.getZ(i);let item=shared.get(key);
   if(!item){item={x:0,y:0,z:0,ids:[]};shared.set(key,item);}
   item.x+=n.getX(i);item.y+=n.getY(i);item.z+=n.getZ(i);item.ids.push(i);
  }
  for(const a of shared.values()){const d=Math.hypot(a.x,a.y,a.z)||1;for(const i of a.ids)n.setXYZ(i,a.x/d,a.y/d,a.z/d);}
 }
 let cutCount=0,tunnelCount=0,faceId=0,roundedCuts=0,derivedFillCount=0;
 const shoulderOwnerSpans=coastal?new Uint8Array(points.length-1):null;
 for(let start=0;start<points.length-1;start+=160){
  const end=Math.min(points.length-1,start+160),buffers={wall:[],shoulder:[],roof:[],fill:[]},uvs={wall:[],shoulder:[],roof:[],fill:[]},cover=[];
  function grassOnFace(a,b,c,seed){
   const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z;
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,area2=Math.hypot(nx,ny,nz);
   if(area2<.1||Math.abs(ny)/area2<.78)return;
   const count=Math.min(10,Math.floor(area2*.032+random(seed,1)));
   for(let j=0;j<count;j++){
    const u=Math.sqrt(random(seed,j*4+2)),v=random(seed,j*4+3),x=a.x*(1-u)+b.x*u*(1-v)+c.x*u*v,
      y=a.y*(1-u)+b.y*u*(1-v)+c.y*u*v,z=a.z*(1-u)+b.z*u*(1-v)+c.z*u*v;
    if(y>2250||(coastal&&y<.7))continue;
    cover.push({x,y:y-.035,z,angle:random(seed,j*4+4)*Math.PI*2,scale:.65+random(seed,j*4+5)*.8});
   }
  }
  function wallTriangle(a,b,c,vertical=false,type='wall'){
   for(const p of [a,b,c]){buffers[type].push(p.x,p.y,p.z);uvs[type].push(vertical?(p.x+p.z)/4:p.x/4,vertical?p.y/4:p.z/4);}
   if(type==='wall'){grassOnFace(a,b,c,faceId);onCutFace?.(a,b,c,faceId++);}
  }
  function quad(type,a,b,c,d,vertical=false){
   for(const p of [a,b,c,b,d,c]){
    buffers[type].push(p.x,p.y,p.z);
    uvs[type].push(vertical?(p.x+p.z)/4:p.x/4,vertical?p.y/4:p.z/4);
   }
   if(type==='wall'){grassOnFace(a,b,c,faceId);onCutFace?.(a,b,c,faceId++);grassOnFace(b,d,c,faceId);onCutFace?.(b,d,c,faceId++);}
  }
  for(let i=start;i<end;i++){
   if(skipSpanAt?.(i))continue;
   for(const side of [-1,1]){
    const fill=downhillFill?.(i,side)??null,a=fill?.toeA??rim(i,side),b=fill?.toeB??rim(i+1,side),ia=edge(i,side*innerAt(i)),ib=edge(i+1,side*innerAt(i+1));
    if(fill)derivedFillCount++;
    const ba=edge(i,side*outerAt(i)),bb=edge(i+1,side*outerAt(i+1));
    quad('shoulder',{...ia,y:ia.y-.012},{...ib,y:ib.y-.012},{...ba,y:ba.y-.07},{...bb,y:bb.y-.07});
    if(shoulderOwnerSpans)shoulderOwnerSpans[i]|=side<0?1:2;
    for(let n=0;n<3;n++){
     const t0=n/3,t1=(n+1)/3,p0=lerp(ba,a,t0),q0=lerp(bb,b,t0),p1=lerp(ba,a,t1),q1=lerp(bb,b,t1);
     const gp=ground(a.x,a.z)+.025,gq=ground(b.x,b.z)+.025;
     const softA=gp>ba.y+.5&&Math.hypot(a.x-ba.x,a.z-ba.z)>2?(cutRoundness?.(ba.x,ba.z)??0):0,softB=gq>bb.y+.5&&Math.hypot(b.x-bb.x,b.z-bb.z)>2?(cutRoundness?.(bb.x,bb.z)??0):0;
     const y=(base,top,t,soft)=>base.y-.075+(top-base.y+.075)*simulatedCutSlopeFraction(t,soft);
     p0.y=y(ba,gp,t0,softA);q0.y=y(bb,gq,t0,softB);p1.y=y(ba,gp,t1,softA);q1.y=y(bb,gq,t1,softB);
     if(softA>.001||softB>.001)roundedCuts++;
     if(fill||gp>ba.y-.075||gq>bb.y-.075||Math.hypot(a.x-ba.x,a.z-ba.z)>.1||Math.hypot(b.x-bb.x,b.z-bb.z)>.1){
      const grid=fill?fillGrid:(rimGridAtRow?.(i,side)??rimGrid),type=fill?'fill':'wall',faces=n===2&&grid?simulatedCutRimTriangles(p0,q0,p1,q1,ground,grid):null,vertical=Math.hypot(a.x-ba.x,a.z-ba.z)<.1;
      if(faces&&faces.length>2){
       // Preserve the original first triangle and fan only the original
       // second triangle from its inside corner. This is exactly the same
       // XY triangle union (even for a concave or vertical cut band).
       for(const [a0,b0,c0] of faces)wallTriangle(a0,b0,c0,vertical,type);
      }else quad(type,p0,q0,p1,q1,vertical);
      if(!fill)cutCount++;
     }
    }
   }
   const sourceRoof=confirmedRoofs?.[i];
   if(confirmedRoofs&&tunnel[i]&&tunnel[i+1]&&!sourceRoof)suppressedRoofRows++;
   if(tunnel[i]&&tunnel[i+1]&&openRoadSpans?.[i])openRoadSuppressedRoofs++;
   if(tunnel[i]&&tunnel[i+1]&&!openRoadSpans?.[i]&&(!confirmedRoofs||sourceRoof)){
    const a=edge(i,-outerAt(i)),b=edge(i,outerAt(i)),c=edge(i+1,-outerAt(i+1)),d=edge(i+1,outerAt(i+1));
    for(const p of [a,b,c,d])p.y+=4.8;
    quad('roof',a,c,b,d);tunnelCount++;
    if(sourceRoof){
     sourceTunnelNames.set(sourceRoof.way,sourceRoof.name);
     // A representative supported interior, not a reconstruction of actual
     // tunnel cross-section. The sides meet the existing shoulder outside
     // pavement and the same retained roof edges; no collision/road change.
     const floor=p=>({...p,y:p.y-4.8-.075});
     quad('roof',floor(a),floor(c),a,c,true);
     quad('roof',floor(b),floor(d),b,d,true);
    }
    if(sourceRoof?confirmedRoofs[i-1]?.way!==sourceRoof.way:!tunnel[i-1])quad('roof',{...a,y:a.y-.5},{...b,y:b.y-.5},a,b,true);
    if(sourceRoof?confirmedRoofs[i+1]?.way!==sourceRoof.way:!tunnel[i+2])quad('roof',{...c,y:c.y-.5},{...d,y:d.y-.5},c,d,true);
   }
  }
  for(const [type,mat] of [['wall',wallMaterial],['shoulder',gravel],['roof',roof],['fill',rock]]){
   if(!buffers[type].length)continue;
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(buffers[type],3));
   g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs[type],2));g.computeVertexNormals();g.computeBoundingSphere();
   if((type==='wall'||type==='fill')&&terrainAppearance){
    if(safeCutNormals)g.attributes.normal.array.set(smoothSimulatedCutNormals(g.attributes.position.array,g.attributes.normal.array));
    else smoothNormals(g);
    const p=g.attributes.position,n=g.attributes.normal,count=p.count,colors=new Float32Array(count*3),mix=new Float32Array(count*2),shade=new Float32Array(count),sand=new Float32Array(count),sample=new Float32Array(7),cutSurface=cutSurfaceTreatment?new Float32Array(count*2):null,cutSnow=type==='wall'&&cutSnowTreatment?new Float32Array(count*2):null;
    for(let i=0;i<count;i++){
     const x=p.getX(i),z=p.getZ(i),ny=Math.abs(n.getY(i));terrainAppearance(x,z,sample);
     const t=Math.max(0,Math.min(1,(.86-ny)/.20)),steep=t*t*(3-2*t);
     colors.set(sample.subarray(0,3),i*3);mix.set([Math.max(sample[3],steep),sample[4]],i*2);
     shade[i]=sample[5];sand[i]=sample[6];g.attributes.uv.setXY(i,x/4,z/4);
     if(cutSurface)cutSurfaceTreatment.sample({y:p.getY(i),groundY:ground(x,z),ny,rock:sample[3],snow:sample[4]},cutSurface,i*2);
     if(cutSnow)cutSnowTreatment.sample({y:p.getY(i),groundY:ground(x,z),ny,rock:sample[3],snow:sample[4]},cutSnow,i*2);
    }
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));g.setAttribute('aMix',new THREE.BufferAttribute(mix,2));
    g.setAttribute('aShade',new THREE.BufferAttribute(shade,1));g.setAttribute('aSimSand',new THREE.BufferAttribute(sand,1));
    if(cutSurface)g.setAttribute('aFrenchCutSurface',new THREE.BufferAttribute(cutSurface,2));
    if(cutSnow)g.setAttribute('aAlpineCutSnow',new THREE.BufferAttribute(cutSnow,2));
   }
   const mesh=new THREE.Mesh(g,mat);if(type==='wall')mesh.name='Virtual rendered cut wall';if(type==='fill')mesh.name='Virtual derived downhill shoulder fill';if(type==='roof'&&confirmedRoofs)mesh.name='Virtual source-confirmed tunnel cover and sides';if(type==='roof')mesh.userData.weatherShelter=true;mesh.receiveShadow=true;mesh.castShadow=type!=='shoulder';group.add(mesh);

  }
  if(cover.length){
   const mesh=new THREE.InstancedMesh(grassGeo,grassMat,cover.length);
   cover.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.y=p.angle;dummy.scale.setScalar(p.scale);dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);tint.setScalar(.79+.24*random(i,start));mesh.setColorAt(i,tint);});
   mesh.name='Virtual rooted grass';mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);
   grassChunks.push({mesh,x:mesh.boundingSphere.center.x,z:mesh.boundingSphere.center.z,r:mesh.boundingSphere.radius});
  }
 }
 const update=(x,z)=>{for(const c of grassChunks)c.mesh.visible=Math.hypot(c.x-x,c.z-z)<450+c.r;};
 const isShelteredAt=fraction=>{
  const i=Math.max(0,Math.min(tunnel.length-2,Math.floor(fraction*(tunnel.length-1))));
  return !!(tunnel[i]&&tunnel[i+1]&&!openRoadSpans?.[i]&&(!confirmedRoofs||confirmedRoofs[i]));
 };
 return {group,shoulderOwnerSpans,shoulderMaterial:gravel,rootedGrassMaterial:grassMat,cutCount,tunnelCount,roundedCuts,derivedFillCount,suppressedRoofRows,openRoadSuppressedRoofs,sourceTunnelNames:[...sourceTunnelNames.entries()],update,isShelteredAt};
}
