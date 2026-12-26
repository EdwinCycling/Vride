import {SIMULATED_COAST_WATER_SOURCE as source} from './simulated-coast-water-source.mjs?v=1';

// A deliberately bounded subset of the public, held harbour water footprint.
// The two half planes leave a broad intact land/road buffer. No source road,
// terrain height, bridge or vertical water level is carried across into SIM.
const N=[-.81,.586],BUFFER=25,WATER=.045,BOTTOM=-.65,MIN_ROAD=22,EPS=1e-7;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),area=t=>((t[1].x-t[0].x)*(t[2].z-t[0].z)-(t[1].z-t[0].z)*(t[2].x-t[0].x))/2;
const cross=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
const key=p=>`${p.x},${p.z}`,edgeKey=(a,b)=>[key(a),key(b)].sort().join('|');
const pointSegment=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);};
function segmentDistance(a,b,c,d){
 if(Math.max(a.x,b.x)+EPS>=Math.min(c.x,d.x)&&Math.max(c.x,d.x)+EPS>=Math.min(a.x,b.x)&&Math.max(a.z,b.z)+EPS>=Math.min(c.z,d.z)&&Math.max(c.z,d.z)+EPS>=Math.min(a.z,b.z)){
  const u=cross(a,b,c),v=cross(a,b,d),w=cross(c,d,a),q=cross(c,d,b);if(u*v<=EPS&&w*q<=EPS)return 0;
 }
 return Math.min(pointSegment(a,c,d),pointSegment(b,c,d),pointSegment(c,a,b),pointSegment(d,a,b));
}
const inside=(p,t)=>{const a=cross(t[0],t[1],p),b=cross(t[1],t[2],p),c=cross(t[2],t[0],p);return (a>=-EPS&&b>=-EPS&&c>=-EPS)||(a<=EPS&&b<=EPS&&c<=EPS);};
const triangleRoadDistance=(t,a,b)=>inside(a,t)||inside(b,t)?0:Math.min(...t.map((p,i)=>segmentDistance(p,t[(i+1)%3],a,b)));
function clip(poly,side){
 const f=p=>side*(N[0]*p[0]+N[1]*p[1])-BUFFER,out=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],u=f(a),v=f(b);if(u>=0)out.push(a);
  if((u>=0)!==(v>=0)){const t=u/(u-v);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
 }return out;
}
const bounds=t=>({minX:Math.min(...t.map(p=>p.x)),maxX:Math.max(...t.map(p=>p.x)),minZ:Math.min(...t.map(p=>p.z)),maxZ:Math.max(...t.map(p=>p.z))});
// Split the vertical quay at all base grid triangle boundaries, and at most one
// metre between samples. The top exactly follows the uncut rendered terrain.
function boundarySteps(a,b,grid){
 const length=distance(a,b),steps=Math.max(1,Math.ceil(length)),ts=Array.from({length:steps+1},(_,i)=>i/steps);
 const add=(start,end,origin)=>{if(Math.abs(end-start)<EPS)return;const lo=Math.ceil((Math.min(start,end)-origin)/grid.step),hi=Math.floor((Math.max(start,end)-origin)/grid.step);for(let n=lo;n<=hi;n++){const t=(origin+n*grid.step-start)/(end-start);if(t>EPS&&t<1-EPS)ts.push(t);}};
 add(a.x,b.x,grid.x0);add(a.z,b.z,grid.z0);add(a.x+a.z,b.x+b.z,grid.x0+grid.z0);
 return [...new Set(ts.map(t=>Math.round(t*1e9)/1e9))].sort((a,b)=>a-b).map(t=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}));
}
// Representative marina context only. A conservative hull rectangle is entirely
// inside one cut component and strictly separated from *every* shoreline edge.
// A direct mooring line runs to the closest wall, at a plausible ring height.
const projectToSegment=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return {x:a.x+t*dx,z:a.z+t*dz};};
// Only narrow representative paved coping/apron patches along safe straight
// land edges. Trim every corner, keep the overlay clear of all water and road
// boundaries, and reject any patch that cannot follow the original terrain.
function planQuayApron(cutters,boundary,ground,local){
 const strips=[],positions=[];let areaM2=0;
 const nearestBoundary=p=>Math.min(...boundary.map(([a,b])=>pointSegment(p,a,b)));
 const outside=p=>!cutters.some(t=>inside(p,t))&&nearestBoundary(p)>.025&&local.every(([a,b])=>pointSegment(p,a,b)>=MIN_ROAD);
 for(const [a,b] of [...boundary].sort((a,b)=>distance(b[0],b[1])-distance(a[0],a[1]))){
  const len=distance(a,b);if(len<3.4)continue;const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len,nx=-dz,nz=dx,mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
  const land=[-1,1].find(side=>outside({x:mid.x+nx*.18*side,z:mid.z+nz*.18*side}));if(!land)continue;
  const pos=(d,w)=>({x:a.x+dx*d+nx*w*land,z:a.z+dz*d+nz*w*land});const start=.72,end=len-.72,insideW=.09,outsideW=1.35;
  const quad=[pos(start,insideW),pos(end,insideW),pos(end,outsideW),pos(start,outsideW)],tris=[[quad[0],quad[1],quad[2]],[quad[0],quad[2],quad[3]]];
  if(!quad.every(outside)||tris.some(t=>boundary.some(([u,v])=>triangleRoadDistance(t,u,v)<.025)||local.some(([u,v])=>triangleRoadDistance(t,u,v)<MIN_ROAD)))continue;
  if(strips.some(t=>tris.some(q=>q.some(p=>inside(p,t))||t.some(p=>inside(p,q))||q.some((p,i)=>t.some((r,j)=>segmentDistance(p,q[(i+1)%3],r,t[(j+1)%3])<.025)))))continue;
  const n=Math.max(1,Math.ceil((end-start)/.65)),patch=[];let valid=true;
  for(let i=0;i<n;i++){
   const u=start+(end-start)*i/n,v=start+(end-start)*(i+1)/n,points=[pos(u,insideW),pos(v,insideW),pos(v,outsideW),pos(u,outsideW)].map(p=>({...p,y:ground(p.x,p.z)+.028}));
   for(const t of [[points[0],points[1],points[2]],[points[0],points[2],points[3]]]){
    const test=(u,v)=>{const a=t[0],b=t[1],c=t[2],x=a.x*(1-u-v)+b.x*u+c.x*v,z=a.z*(1-u-v)+b.z*u+c.z*v,y=a.y*(1-u-v)+b.y*u+c.y*v;return Math.abs(y-ground(x,z)-.028);};
    if(!t.every(p=>Number.isFinite(p.y))||Math.max(test(1/3,1/3),test(.5,0),test(0,.5),test(.5,.5))>.017){valid=false;break;}
    patch.push(...t.flatMap(p=>[p.x,p.y,p.z]));
   }if(!valid)break;
  }if(!valid)continue;
  strips.push(...tris);positions.push(...patch);areaM2+=(end-start)*(outsideW-insideW);
 }
 return {apronPositions:positions,authoredQuayApronM2:areaM2};
}
function planBoatContext(cutters,boundary,groups,ground,local,center){
 const boats=[],bollards=[];
 for(const ids of groups){const tris=ids.map(i=>cutters[i]),extent=bounds(tris.flat());let best=null;
  for(let z=Math.ceil(extent.minZ);z<=extent.maxZ;z+=1)for(let x=Math.ceil(extent.minX);x<=extent.maxX;x+=1){
   const p={x,z};if(!tris.some(t=>inside(p,t)))continue;
   if(Math.min(...boundary.map(([a,b])=>pointSegment(p,a,b)))<1.6)continue;
   for(let j=0;j<12;j++){const yaw=j*Math.PI/12,cos=Math.cos(yaw),sin=Math.sin(yaw),footprint=[[-1.2,-3.3],[1.2,-3.3],[1.2,3.3],[-1.2,3.3]].map(([u,v])=>({x:x+u*cos+v*sin,z:z-u*sin+v*cos}));
    if(!footprint.every(q=>tris.some(t=>inside(q,t))))continue;
    let clearanceM=Infinity;for(let i=0;i<4;i++)for(const [a,b] of boundary)clearanceM=Math.min(clearanceM,segmentDistance(footprint[i],footprint[(i+1)%4],a,b));
    if(clearanceM<.70)continue;
    const near=boundary.map(([a,b])=>({a,b,q:projectToSegment(p,a,b)})).sort((a,b)=>distance(p,a.q)-distance(p,b.q))[0],d=distance(p,near.q),score=Math.abs(clearanceM-.95)+.002*distance(p,{x:center[0],z:center[1]});
    if(best&&score>=best.score)continue;
    const ux=(near.q.x-x)/d,uz=(near.q.z-z)/d,localX=ux*cos-uz*sin,localZ=ux*sin+uz*cos,r=.67*Math.min(1.2/Math.max(.0001,Math.abs(localX)),3.3/Math.max(.0001,Math.abs(localZ)));
    best={x,z,yaw,waterY:WATER,footprint,clearanceM,authored:true,score,mooring:{from:[x+ux*r,WATER+.55,z+uz*r],to:[near.q.x-ux*.035,WATER+.95,near.q.z-uz*.035],normal:[-ux,-uz],distanceM:d}};
   }
  }
  if(best){const {score,...boat}=best;boats.push(boat);}
 }
 // Quayside bollards stand on intact land, never on a water triangle, and retain
 // a conservative 22m clearance from all actual ride-axis segments.
 const longest=[...boundary].sort((a,b)=>distance(b[0],b[1])-distance(a[0],a[1]));
 for(const [a,b] of longest){if(bollards.length>=8)break;const l=distance(a,b);if(l<2.5)continue;
  for(const fraction of [.5,.2,.8]){if(bollards.length>=8)break;const p={x:a.x+(b.x-a.x)*fraction,z:a.z+(b.z-a.z)*fraction},nx=-(b.z-a.z)/l,nz=(b.x-a.x)/l;
   for(const side of [-1,1]){const x=p.x+nx*.8*side,z=p.z+nz*.8*side,q={x,z};if(cutters.some(t=>inside(q,t))||boundary.some(([u,v])=>pointSegment(q,u,v)<.25)||local.some(([u,v])=>pointSegment(q,u,v)<MIN_ROAD)||bollards.some(b=>distance(q,b)<9))continue;
    const y=ground(x,z);if(!Number.isFinite(y)||y<WATER+1)continue;bollards.push({x,y,z,authored:true});break;
   }
  }
 }
 return {boats,bollards};
}
export function planSimulatedCoastWater({origin,road,stations,nearest,ground,grid}){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||!Array.isArray(road)||road.length<2||!stations||typeof nearest!=='function'||typeof ground!=='function'||!grid||![grid.x0,grid.z0,grid.step,grid.nx,grid.nz].every(Number.isFinite)||grid.step<=0)return null;
 const center=[source.originRD[0]-origin[0],origin[1]-source.originRD[1]],near=nearest(...center,30);
 if(!near||near.d>10||!Number.isFinite(near.segmentProgressMeters))return null;
 const anchorM=near.segmentProgressMeters;
 const project=p=>({x:Math.fround(Math.round((p[0]+center[0])*1000)/1000),z:Math.fround(Math.round((p[1]+center[1])*1000)/1000)});
 const cutters=[],sourceTriangles=[];
 for(let i=0;i<source.triangles.length;i+=3){const t=source.triangles.slice(i,i+3).map(j=>source.vertices[j]);sourceTriangles.push(t.map(project));for(const side of [-1,1]){
  const polygon=clip(t,side).map(project),unique=polygon.filter((p,j)=>j===0||key(p)!==key(polygon[j-1]));if(unique.length>1&&key(unique[0])===key(unique.at(-1)))unique.pop();
  for(let n=1;n<unique.length-1;n++){const tri=[unique[0],unique[n],unique[n+1]];if(Math.abs(area(tri))>EPS)cutters.push(tri);}
 }}
 if(!cutters.length)return null;
 const extent=bounds(cutters.flat()),pad=MIN_ROAD+10,local=[];
 if(extent.minX<grid.x0||extent.minZ<grid.z0||extent.maxX>grid.x0+grid.step*grid.nx||extent.maxZ>grid.z0+grid.step*grid.nz)return null;
 for(let i=1;i<road.length;i++){
  const a={x:road[i-1][0],z:road[i-1][2]},b={x:road[i][0],z:road[i][2]};if(![a.x,a.z,b.x,b.z].every(Number.isFinite))return null;
  if(Math.max(a.x,b.x)<extent.minX-pad||Math.min(a.x,b.x)>extent.maxX+pad||Math.max(a.z,b.z)<extent.minZ-pad||Math.min(a.z,b.z)>extent.maxZ+pad)continue;local.push([a,b]);
 }
 if(!local.length)return null;
 let minRoadM=Infinity;for(const t of cutters)for(const [a,b] of local)minRoadM=Math.min(minRoadM,triangleRoadDistance(t,a,b));
 // The maximum existing road cut is 18.05m. Safety uses actual segment-to-
 // triangle distances, not sparse point samples or mutable nearest results.
 if(minRoadM<MIN_ROAD)return null;
 const edges=new Map(),adj=cutters.map(()=>[]);
 for(let i=0;i<cutters.length;i++)for(let j=0;j<3;j++){
  const a=cutters[i][j],b=cutters[i][(j+1)%3],k=edgeKey(a,b),e=edges.get(k);if(e){e.ids.push(i);if(e.ids.length>2)return null;adj[i].push(e.ids[0]);adj[e.ids[0]].push(i);}else edges.set(k,{a,b,ids:[i]});
 }
 const boundary=[...edges.values()].filter(e=>e.ids.length===1).map(({a,b})=>[a,b]);
 const degree=new Map();for(const [a,b] of boundary)for(const p of [a,b])degree.set(key(p),(degree.get(key(p))??0)+1);if([...degree.values()].some(n=>n!==2))return null;
 let components=0;const seen=new Set(),groups=[];for(let i=0;i<cutters.length;i++)if(!seen.has(i)){components++;const q=[i],ids=[];seen.add(i);while(q.length){const k=q.pop();ids.push(k);for(const j of adj[k])if(!seen.has(j)){seen.add(j);q.push(j);}}groups.push(ids);}
 if(components!==2)return null;
 const floorPositions=[],waterPositions=[],waterShore=[],wallPositions=[],wallContact=[];let minWallM=Infinity,maxWallM=0;
 // A water face and submerged floor exactly fill each terrain cutter. No open
 // void, no water outside the polygon, no underwater route alteration.
  for(const t of cutters){const center={x:(t[0].x+t[1].x+t[2].x)/3,z:(t[0].z+t[1].z+t[2].z)/3};if(!Number.isFinite(ground(center.x,center.z))||ground(center.x,center.z)<WATER+1)return null;
  for(const p of t){floorPositions.push(p.x,BOTTOM,p.z);}
  // A vertical quay does not have a beach-like shallow shelf; the quiet-water
  // shader receives constant representative deep water, independent of triangulation.
  for(let i=0;i<3;i++)for(const p of [t[i],t[(i+1)%3],center]){waterPositions.push(p.x,WATER,p.z);waterShore.push(12);}
 }
 for(const [a,b] of boundary){const steps=boundarySteps(a,b,grid),contact=steps.map(p=>{const y=ground(p.x,p.z);return {...p,groundY:y,topY:y+.025,bottomY:BOTTOM};});if(contact.some(p=>!Number.isFinite(p.groundY)||p.groundY<WATER+1||p.topY-WATER>8))return null;
  wallContact.push(...contact);
  for(const p of contact){minWallM=Math.min(minWallM,p.topY-WATER);maxWallM=Math.max(maxWallM,p.topY-WATER);}
  for(let i=1;i<contact.length;i++){const p=contact[i-1],q=contact[i];wallPositions.push(p.x,p.bottomY,p.z,q.x,q.bottomY,q.z,p.x,p.topY,p.z,q.x,q.bottomY,q.z,q.x,q.topY,q.z,p.x,p.topY,p.z);}
 }
 const excludes=(x,z,padding=7)=>{const p={x,z};if(x<extent.minX-padding||x>extent.maxX+padding||z<extent.minZ-padding||z>extent.maxZ+padding)return false;return cutters.some(t=>inside(p,t))||boundary.some(([a,b])=>pointSegment(p,a,b)<padding);};
 const sourceAreaM2=sourceTriangles.reduce((n,t)=>n+Math.abs(area(t)),0),mountedAreaM2=cutters.reduce((n,t)=>n+Math.abs(area(t)),0);
 if(mountedAreaM2<500||mountedAreaM2>sourceAreaM2)return null;
 const {boats,bollards}=planBoatContext(cutters,boundary,groups,ground,local,center),{apronPositions,authoredQuayApronM2}=planQuayApron(cutters,boundary,ground,local);
 return {center,anchorM,cutters,boundary,waterY:WATER,floorPositions,waterPositions,waterShore,wallPositions,wallContact,boats,bollards,apronPositions,excludes,stats:{visualOnly:true,sourceRoadSupport:false,sourceWaterLevelRetained:false,sourceAreaM2,mountedAreaM2,minRoadM,minWallM,maxWallM,components,authoredBoats:boats.length,authoredBollards:bollards.length,authoredQuayApronM2,sourceKind:'bounded-public-harbour-footprint-with-authored-quay-and-water-level'}};
}
export function addWaterTerrainCuts(cut,plan,grid){
 if(!cut||!plan)return 0;let added=0;
 for(const tri of plan.cutters){const b=bounds(tri),minX=Math.max(0,Math.floor((b.minX-grid.x0)/grid.step)),maxX=Math.min(grid.nx-1,Math.floor((b.maxX-grid.x0)/grid.step)),minZ=Math.max(0,Math.floor((b.minZ-grid.z0)/grid.step)),maxZ=Math.min(grid.nz-1,Math.floor((b.maxZ-grid.z0)/grid.step));for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++){const k=z*cut.nx+x;if(!cut.cells.has(k))cut.cells.set(k,[]);cut.cells.get(k).push(tri);added++;}}
 return added;
}
function mountBoatDetails(THREE,parent,plan){
 const white=new THREE.MeshStandardMaterial({color:0xe9e9df,roughness:.65}),deckMat=new THREE.MeshStandardMaterial({color:0xb5a17e,roughness:.92}),glass=new THREE.MeshStandardMaterial({color:0x344c55,roughness:.48}),iron=new THREE.MeshStandardMaterial({color:0x5d6869,metalness:.45,roughness:.6}),ropeMat=new THREE.MeshStandardMaterial({color:0xa59c82,roughness:.96});
 const dark=[0x254655,0x334a43].map(color=>new THREE.MeshStandardMaterial({color,roughness:.68}));
 const vec=a=>new THREE.Vector3(...a);
 const beam=(group,a,b,radius,mat,segments=6)=>{const d=vec(b).sub(vec(a)),len=d.length();if(len<.001)return;const m=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,len,segments),mat);m.position.copy(vec(a).add(vec(b)).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());m.castShadow=true;group.add(m);return m;};
 const box=(group,x,y,z,sx,sy,sz,mat)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);m.position.set(x,y,z);m.castShadow=true;group.add(m);return m;};
 const geom=positions=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();return g;};
 const outline=[[-.88,-2.87],[.88,-2.87],[1.13,-1.7],[1.14,.85],[.80,2.1],[0,3.22],[-.80,2.1],[-1.14,.85],[-1.13,-1.7]];
 for(let k=0;k<plan.boats.length;k++){
  const b=plan.boats[k],group=new THREE.Group();group.name='Authored representative moored sailboat';group.userData={authored:true,sourceLocation:false};group.position.set(b.x,b.waterY,b.z);group.rotation.y=b.yaw;parent.add(group);
  const ring=(y,scale)=>outline.map(([x,z])=>[x*scale,y,z*(scale*.8+.2)]),bottom=ring(-.42,.52),line=ring(.04,.96),top=ring(.56,1);
  for(const [a,c,mat] of [[bottom,line,dark[k%2]],[line,top,white]]){const pos=[];for(let i=0;i<a.length;i++){const j=(i+1)%a.length;pos.push(...a[i],...a[j],...c[i],...a[j],...c[j],...c[i]);}const m=new THREE.Mesh(geom(pos),mat);m.material.side=THREE.DoubleSide;m.castShadow=true;group.add(m);}
  const deck=[];for(let i=0;i<top.length;i++)deck.push(0,.565,0,...top[(i+1)%top.length],...top[i]);const d=new THREE.Mesh(geom(deck),deckMat);d.material.side=THREE.DoubleSide;d.receiveShadow=true;group.add(d);
  box(group,0,.79,.25,1.36,.42,1.75,white);box(group,0,.88,1.14,1.2,.23,.055,glass);
  for(const x of [-.69,.69])box(group,x,.88,.25,.055,.23,1.30,glass);
  box(group,0,.60,-1.46,1.25,.075,1.08,glass);box(group,0,.86,-2.24,1.48,.24,.31,white);
  // Bare mast, boom with furled sail and thin standing rigging. No sail deployed
  // while moored; mast silhouette distinguishes the water body from a dry cut.
  beam(group,[0,.86,.52],[0,7.15,.52],.055,iron,9);beam(group,[0,1.72,.52],[0,1.72,-2.22],.052,iron,8);
  beam(group,[0,1.79,.50],[0,1.79,-2.05],.095,white,8);beam(group,[0,7.02,.52],[0,.57,3.0],.014,ropeMat);beam(group,[0,6.7,.52],[0,.62,-2.70],.012,ropeMat);
  for(const side of [-1,1])beam(group,[0,5.6,.52],[side*1,.67,-.10],.012,ropeMat);
  for(const z of [-2.60,.55,2.0])for(const x of [-.80,.80])if(Math.abs(z)<2.2||z<0)beam(group,[x,.56,z],[x,.79,z],.024,iron);
  const to=b.mooring.to,from=b.mooring.from;beam(parent,from,to,.025,ropeMat,6);
  const ringMesh=new THREE.Mesh(new THREE.TorusGeometry(.10,.024,6,12),iron);ringMesh.position.set(...to);ringMesh.rotation.y=Math.atan2(b.mooring.normal[0],b.mooring.normal[1]);ringMesh.name='Representative quay mooring ring';parent.add(ringMesh);
 }
 const bollardMat=new THREE.MeshStandardMaterial({color:0x353c3b,metalness:.45,roughness:.7});
 for(const b of plan.bollards){const duck=new THREE.Group();duck.name='Authored quay bollard';duck.position.set(b.x,b.y,b.z);parent.add(duck);for(const [r,h,y] of [[.18,.06,.025],[.085,.46,.25],[.13,.09,.52]]){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,10),bollardMat);m.position.y=y;m.castShadow=true;duck.add(m);}}
}
function quayMaterial(THREE,document,geometry){
 const pos=geometry.getAttribute('position'),colors=new Float32Array(pos.count*3);for(let i=0;i<pos.count;i++){
  const wet=Math.max(0,Math.min(1,(pos.getY(i)-WATER)/1.2)),v=.62+.38*wet;colors.set([v,v,v*.97],i*3);
 }geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
 let map=null;if(document){const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#777b77';ctx.fillRect(0,0,512,256);
  for(let row=0;row<8;row++)for(let col=-1;col<8;col++){const x=col*80+(row%2)*40,y=row*32,v=110+((row*43+col*71+901)%25);ctx.fillStyle=`rgb(${v+8},${v+10},${v+5})`;ctx.fillRect(x+1,y+1,78,30);ctx.fillStyle='rgba(245,242,230,.12)';ctx.fillRect(x+2,y+2,76,1);}
  for(let i=0;i<1700;i++){const x=(i*149+13)%512,y=(i*131+17)%256;ctx.fillStyle=i%2?'rgba(75,77,73,.10)':'rgba(220,219,206,.08)';ctx.fillRect(x,y,1+(i%3),1);}
  map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;
 }return new THREE.MeshStandardMaterial({color:map?0xffffff:0x858780,map,vertexColors:true,roughness:.92,side:THREE.DoubleSide});
}
export function mountSimulatedCoastWater(THREE,scene,plan,{patchWater,document}={}){
 if(!plan)return null;
 const group=new THREE.Group();group.name='Virtual Scheveningen harbour water and authored quay';group.userData={visualOnly:true,collision:false};scene.add(group);
 const geometry=values=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(values,3));g.computeVertexNormals();g.computeBoundingSphere();return g;};
 const quay=geometry(plan.wallPositions),qpos=quay.getAttribute('position'),uv=new Float32Array(qpos.count*2);
 for(let i=0;i<qpos.count;i++){uv[i*2]=(qpos.getX(i)+qpos.getZ(i))/2;uv[i*2+1]=qpos.getY(i)/1.2;}quay.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 const wall=new THREE.Mesh(quay,quayMaterial(THREE,document,quay));wall.name='Ground-contact authored harbour quay';wall.receiveShadow=true;wall.castShadow=true;group.add(wall);
 const floor=new THREE.Mesh(geometry(plan.floorPositions),new THREE.MeshStandardMaterial({color:0x484739,roughness:1,side:THREE.DoubleSide}));floor.name='Submerged virtual basin floor';group.add(floor);
 const w=geometry(plan.waterPositions);w.setAttribute('aShoreDist',new THREE.Float32BufferAttribute(plan.waterShore,1));w.setAttribute('aOcean',new THREE.Float32BufferAttribute(new Float32Array(plan.waterShore.length),1));
 const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.58,side:THREE.DoubleSide});if(patchWater)material.onBeforeCompile=patchWater;const water=new THREE.Mesh(w,material);water.name='Bounded representative harbour water';water.receiveShadow=true;group.add(water);
 if(plan.apronPositions.length){const apron=new THREE.Mesh(geometry(plan.apronPositions),new THREE.MeshStandardMaterial({color:0x9b978a,roughness:.96,side:THREE.DoubleSide}));apron.name='Ground-contact representative paved quay apron';apron.receiveShadow=true;group.add(apron);}
 mountBoatDetails(THREE,group,plan);
 return {group,water,wall,floor,stats:plan.stats};
}
