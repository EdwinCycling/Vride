// Azure and Crown are authored virtual landscapes, not surveyed bridges. Keep the
// existing logical route and all shoreline axes, correct only two split ramps.
import {createPolylineSampler} from './world-scenery.js?v=8';
import {createElevationProfileSampler} from './world-route-runtime.js?v=45';
import {subtractPavementTriangle} from './road-corridor.js?v=7';
export const AZURE_BRIDGE='scenicloop-azure-water-bridge', AZURE_LENGTH=9450.910463547767;
export const CROWN_BRIDGE='scenicloop-crown-water-bridge', CROWN_LENGTH=9040.233084347308;
const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const length=p=>p.slice(1).reduce((s,q,i)=>s+Math.hypot(q[0]-p[i][0],q[1]-p[i][1]),0);
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.00001;
const WINDOWS=[
 {end:77,length:224.1565417996528,from:[12608.007625797622,-20819.15724313433],to:[12620.788159372818,-20595.834588771362],k:.4,sign:1},
 {end:227,length:663.1318100269608,from:[4944.292254229441,-20980.84275686567],to:[5020.401883275703,-20336.843716761174],k:.3,sign:-1}
];
const AZURE={id:AZURE_BRIDGE,length:AZURE_LENGTH,rows:3205,name:'Azure',flag:'azureSupportedBridge',nodes:['scenicloop-azure-n0','scenicloop-azure-n2'],elevations:[7.117589241406845,7.358342326851174],windows:WINDOWS};
const CROWN={id:CROWN_BRIDGE,length:CROWN_LENGTH,rows:3069,name:'Crown',flag:'crownSupportedBridge',nodes:['scenicloop-crown-n0','scenicloop-crown-n2'],elevations:[14.10505797325897,17.20873321777351],windows:[
 {end:79,length:229.81214697753833,from:[-5406.804833913164,-20838.08915930496],to:[-5513.66659237231,-20634.690566992398],k:.375,sign:1},
 {end:94,length:274.0296923501575,from:[-12956.685295160807,-20961.91084069504],to:[-12820.508353728943,-20724.20036608907],k:.4,sign:-1}
]};
export const azureBridgeProfile=edge=>bridgeProfile(edge,AZURE);
export const crownBridgeProfile=edge=>bridgeProfile(edge,CROWN);
function bridgeProfile(edge,spec){
 if(edge.id!==spec.id||Math.abs(edge.lengthMeters-spec.length)>1e-6)return edge;
 const old=edge.elevationProfile,H=createElevationProfileSampler(old),L=edge.lengthMeters,y0=H(0),y1=H(L);
 if(Math.abs(y0-spec.elevations[0])>1e-6||Math.abs(y1-spec.elevations[1])>1e-6)throw Error(spec.name+' original profile anchors changed');
 const base=m=>y0+(y1-y0)*m/L, h=m=>{const d=Math.min(m,L-m),target=base(m)+18*smooth((d-30)/270),w=smooth((d-300)/20);return target*(1-w)+H(m)*w;};
 return {...edge,elevationProfile:[...Array.from({length:161},(_,i)=>[i*2,h(i*2)]),...old.filter(p=>p[0]>320&&p[0]<L-320),...Array.from({length:161},(_,i)=>{const m=L-320+i*2;return[m,h(m)];})]};
}
function approach(p,w,name){
 const core=p.slice(0,w.end+1),L=length(core);
 if(!near(p[0],w.from)||!near(p[w.end],w.to)||Math.abs(L-w.length)>1e-5)throw Error(name+' original ramp geometry changed');
 const sample=createPolylineSampler(core),steps=Math.ceil(L/1.5);
 return Array.from({length:steps+1},(_,i)=>{
  if(!i)return p[0];if(i===steps)return p[w.end];
  const m=L*i/steps,q=sample(m/L),a=sample(clamp((m-.5)/L)),b=sample(clamp((m+.5)/L)),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),offset=w.sign*w.k*m*(1-m/L)**3;
  return[q[0]-dz/l*offset,q[1]+dx/l*offset];
 });
}
export const shapeAzureBridge=graph=>shapeBridge(graph,AZURE);
export const shapeCrownBridge=graph=>shapeBridge(graph,CROWN);
function shapeBridge(graph,spec){
 const edge=graph.segments.find(e=>e.id===spec.id);
 if(!edge||Math.abs(edge.lengthMeters-spec.length)>1e-6)return graph;
 const p=edge.mapPoints,[w0,w1]=spec.windows;
 if(p.length!==spec.rows)throw Error(spec.name+' original rendered row count changed');
 const a=approach(p,w0,spec.name),b=approach([...p].reverse(),w1,spec.name).reverse();
 return {...graph,segments:graph.segments.map(e=>e!==edge?e:{...e,mapPoints:[...a,...p.slice(w0.end+1,p.length-w1.end-1),...b],[spec.flag]:true})};
}
const avg=p=>p.reduce((s,v)=>s+v[1]/p.length,0);
const tris=(a,b)=>[[a.a,a.b,b.a],[a.b,b.b,b.a]];
export function azureEndPolygons(layout,node,clippers,limit){
 const e=layout.segment,rev=e.to===node,L=e.lengthMeters,out=[];
 if(e.from!==node&&!rev)return out;
 for(const run of layout.chunks.flatMap(c=>c.runs)){
  if((rev?1-run.to:run.from)*L>limit)continue;
  const step=(run.to-run.from)/run.steps;
  let a=layout.row(run.from);
  for(let i=1;i<=run.steps;i++){
   const r=run.from+step*i,b=layout.row(r);
   if((rev?1-r:r)*L<limit+2){
    for(const t of tris(a,b))for(const p of clippers.get(e.id)?.clip(r,t)??[t])if(p.length>=3)out.push(p);
   }
   a=b;
  }
 }
 return out;
}
function triangleY(t,x,z){
 const [a,b,c]=t,d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
 if(Math.abs(d)<1e-9)return;
 const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;
 if(Math.min(u,v,1-u-v)<-1e-7)return;
 return u*a[1]+v*b[1]+(1-u-v)*c[1];
}
const fan=p=>p.slice(1,-1).map((a,i)=>[p[0],a,p[i+2]]);
export const mergeAzureApproachPavement=(layouts,clippers)=>mergeBridgeApproach(layouts,clippers,AZURE);
export const mergeCrownApproachPavement=(layouts,clippers)=>mergeBridgeApproach(layouts,clippers,CROWN);
function mergeBridgeApproach(layouts,clippers,spec){
 const bridge=layouts.get(spec.id);if(!bridge?.segment[spec.flag])return clippers;
 for(const node of spec.nodes){
  const owner=[...layouts.values()].filter(l=>l.segment.id!==spec.id&&(l.segment.from===node||l.segment.to===node)).flatMap(l=>azureEndPolygons(l,node,clippers,34).flatMap(fan));
  const old=clippers.get(spec.id),rev=bridge.segment.to===node,within=r=>(rev?1-r:r)*spec.length<34;
  clippers.set(spec.id,{
   isSeam:r=>within(r)||old?.isSeam(r),
   clip:(r,t)=>{let pieces=old?.clip(r,t)??[t];if(!within(r))return pieces;const y=avg(t);for(const q of owner){if(Math.abs(avg(q)-y)>.02)continue;pieces=pieces.flatMap(p=>subtractPavementTriangle(p,q,false));}return pieces;},
   surfaceHeight:(x,z,y)=>{const base=old?.surfaceHeight(x,z,y);let best=base;if(Math.hypot(x-bridge.xyAt(rev?1:0)[0],z-bridge.xyAt(rev?1:0)[1])>42)return best;for(const t of owner){const q=triangleY(t,x,z);if(Number.isFinite(q)&&Math.abs(q-y)<.02&&(best===undefined||Math.abs(q-y)<Math.abs(best-y)))best=q;}return best;}
  });
 }
 return clippers;
}
// Actual emitted pavement and rendered ground are the only support references.
// Do not pull terrain up to the elevated deck or modify the adjoining shoreline.
const quad=(out,a,b,c,d)=>out.push(...a,...b,...c,...a,...c,...d);
const xyz=p=>p.slice(0,3),level=(p,h)=>[p[0],h,p[2]],lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export const planAzureBridgeStructure=(layouts,clippers,ground)=>planBridgeStructure(layouts,clippers,ground,AZURE);
export const planCrownBridgeStructure=(layouts,clippers,ground)=>planBridgeStructure(layouts,clippers,ground,CROWN);
function planBridgeStructure(layouts,clippers,ground,spec){
 const l=layouts.get(spec.id);if(!l?.segment[spec.flag])return null;
 const L=l.segment.lengthMeters,deck=[],abutments=[],piers=[],tiles=new Map();
 const getTile=(x,z)=>{const k=Math.floor(x/500)+':'+Math.floor(z/500);if(!tiles.has(k))tiles.set(k,{deck:[],abutments:[],x,z});return tiles.get(k);};
 const sections=[36/L,1-36/L];
 for(const run of l.chunks.flatMap(c=>c.runs)){
  const step=(run.to-run.from)/run.steps;for(let i=0;i<=run.steps;i++){const r=run.from+step*i;if(r>36/L&&r<1-36/L)sections.push(r);}
 }
 const ratios=[...new Set(sections)].sort((a,b)=>a-b);
 function section(r){
  const row=l.row(r),a=xyz(row.a),b=xyz(row.b),w=Math.hypot(a[0]-b[0],a[2]-b[2]),dx=(a[0]-b[0])/w*.3,dz=(a[2]-b[2])/w*.3;
  return {a,b,outerA:[a[0]+dx,a[1]-.06,a[2]+dz],outerB:[b[0]-dx,b[1]-.06,b[2]-dz],bottomA:[a[0]+dx,a[1]-.95,a[2]+dz],bottomB:[b[0]-dx,b[1]-.95,b[2]-dz]};
 }
 let prev=section(ratios[0]);
 for(const r of ratios.slice(1)){
  const next=section(r),out=getTile(prev.a[0],prev.a[2]).deck;
  // Asphalt is the top owner. Only exposed side ledges, fascia and underside.
  quad(out,level(prev.a,prev.a[1]-.06),prev.outerA,next.outerA,level(next.a,next.a[1]-.06));
  quad(out,prev.outerB,level(prev.b,prev.b[1]-.06),level(next.b,next.b[1]-.06),next.outerB);
  quad(out,prev.outerA,prev.bottomA,next.bottomA,next.outerA);
  quad(out,prev.bottomB,prev.outerB,next.outerB,next.bottomB);
  quad(out,prev.bottomA,prev.bottomB,next.bottomB,next.bottomA);
  prev=next;
 }
 for(const node of spec.nodes){
  const bridgePolys=azureEndPolygons(l,node,clippers,36),all=[...layouts.values()].filter(q=>q.segment.from===node||q.segment.to===node).flatMap(q=>azureEndPolygons(q,node,clippers,38).flatMap(fan));
  const ownerAt=(x,z,y)=>all.some(t=>{const h=triangleY(t,x,z);return Number.isFinite(h)&&Math.abs(h-y)<.15;});
  for(const p of bridgePolys)for(let i=0;i<p.length;i++){
   const a=xyz(p[i]),b=xyz(p[(i+1)%p.length]),d=Math.hypot(b[0]-a[0],b[2]-a[2]);if(d<.003)continue;
   const nx=(b[2]-a[2])/d,nz=-(b[0]-a[0])/d,n=Math.max(1,Math.ceil(d/.5));
   for(let q=0;q<n;q++){
    const u=lerp(a,b,q/n),v=lerp(a,b,(q+1)/n),m=lerp(u,v,.5);
    // Interior/touching polygon boundaries have road ownership on both sides.
    if(ownerAt(m[0]+nx*.015,m[2]+nz*.015,m[1])&&ownerAt(m[0]-nx*.015,m[2]-nz*.015,m[1]))continue;
    const gu=ground(u[0],u[2]),gv=ground(v[0],v[2]);
    if(!Number.isFinite(gu)||!Number.isFinite(gv))throw Error(spec.name+' bridge needs rendered ground');
    if(u[1]-.035<=gu&&v[1]-.035<=gv)continue;
    const out=getTile(u[0],u[2]).abutments;
    quad(out,level(u,u[1]-.035),level(v,v[1]-.035),level(v,Math.min(v[1]-.035,gv-.25)),level(u,Math.min(u[1]-.035,gu-.25)));
   }
  }
 }
 for(let m=48;m<L-36;m+=48){
  const row=l.row(m/L),a=row.a,b=row.b,x=(a[0]+b[0])/2,z=(a[2]+b[2])/2,top=(a[1]+b[1])/2-.95,g=ground(x,z);
  if(!Number.isFinite(g))throw Error(spec.name+' pier ground unavailable');
  if(top<=g+.05)continue;
  const rx=(a[0]-b[0])/7,rz=(a[2]-b[2])/7,tx=rz,tz=-rx;
  const foot=[g,...[-1,1].flatMap(u=>[-1,1].map(v=>ground(x+u*rx*.75+v*tx*1.1,z+u*rz*.75+v*tz*1.1)))];
  if(foot.some(v=>!Number.isFinite(v)))throw Error(spec.name+' pier corner ground unavailable');
  piers.push({x,z,top,bottom:Math.min(...foot)-.25,rx,rz});
 }
 for(const tile of tiles.values()){deck.push(...tile.deck);abutments.push(...tile.abutments);}
 return {name:spec.name,tiles,deck,abutments,piers,stats:{deckTriangles:deck.length/9,abutmentTriangles:abutments.length/9,piers:piers.length}};
}
export function mountAzureBridgeStructure(THREE,scene,plan){
 if(!plan)return;
 const mat=new THREE.MeshStandardMaterial({color:0x85857b,roughness:.88,side:THREE.DoubleSide});
 const meshes=[];
 for(const tile of plan.tiles.values())for(const [part,vertices] of [['deck',tile.deck],['abutment',tile.abutments]]){
  if(!vertices.length)continue;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,mat);mesh.name=plan.name+' supported bridge '+part;mesh.receiveShadow=true;scene.add(mesh);meshes.push(mesh);
 }
 const g=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D(),batches=new Map();
 for(const t of plan.piers){const key=Math.floor(t.x/500)+':'+Math.floor(t.z/500);if(!batches.has(key))batches.set(key,[]);batches.get(key).push(t);}
 for(const batch of batches.values()){const p=new THREE.InstancedMesh(g,mat,batch.length*2);
  for(const [i,t] of batch.entries()){dummy.rotation.set(0,Math.atan2(-t.rz,t.rx),0);dummy.position.set(t.x,(t.top+t.bottom)/2,t.z);dummy.scale.set(1.5,t.top-t.bottom,2.2);dummy.updateMatrix();p.setMatrixAt(2*i,dummy.matrix);
   dummy.position.set(t.x,t.top-.35,t.z);dummy.scale.set(7.4,.7,1.1);dummy.updateMatrix();p.setMatrixAt(2*i+1,dummy.matrix);}
  p.instanceMatrix.needsUpdate=true;p.computeBoundingSphere();p.name=plan.name+' terrain-grounded bridge piers';p.receiveShadow=true;scene.add(p);meshes.push(p);}
 return {meshes};
}
