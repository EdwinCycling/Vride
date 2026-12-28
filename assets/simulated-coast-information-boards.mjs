// PDOK BGT active ground-level informatiebord point identities, CC0.
// Dimensions, orientation, visual graphic and finish are representative, not surveyed.
export const COAST_BOARD_SOURCE=Object.freeze([
 ['e06d2a30-5736-5a7d-b126-fd9533ab0689',89611.9000579298,473275.3494514414],
 ['17b42d8e-ade1-5c0e-9be9-4dbc3dd880db',89674.47305798806,473347.62145148794],
 ['bf22971c-d2aa-5441-bbef-02c109439d47',89688.850058001,473340.6384514889],
 ['7944dbcd-0ed4-59d1-b3e7-51b4c673ac5b',89695.62505800725,473345.0144514872],
]);
export const COAST_BOARD_ROUTE_IDS=Object.freeze(['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken','sim-coast-scheveningen-noordwijk','sim-coast-noordwijk-scheveningen']);
const W=1.38,D=.24,H=1.85,R=Math.hypot(W/2,D/2);
export function planCoastBoards({id,origin,nearest,ground,clearance,habitat,excluded=()=>false}){
 if(!COAST_BOARD_ROUTE_IDS.includes(id)||!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||!habitat)return null;
 const [E,N]=origin,items=[],rejected={road:0,habitat:0,ground:0,occupied:0};
 for(const [id,e,n] of COAST_BOARD_SOURCE){const x=e-E,z=N-n,q=nearest(x,z,24);if(!q||q.d<5||q.d>24||![q.x,q.z].every(Number.isFinite)){rejected.road++;continue;}
  const yaw=Math.atan2(q.x-x,q.z-z),c=Math.cos(yaw),s=Math.sin(yaw),place=(a,b)=>[x+a*c+b*s,z-a*s+b*c];
  const feet=[place(-.51,0),place(.51,0)],points=[place(0,0),...feet,...[-1,1].flatMap(a=>[-1,1].map(b=>place(a*W/2,b*D/2)))];
  if(points.some(([a,b])=>!clearance(a,b,.55)||(nearest(a,b,24)?.d??Infinity)<5)){rejected.road++;continue;}
  if(points.some(([a,b])=>[0,8,10].includes(habitat.at(a,b)))){rejected.habitat++;continue;}
  if(points.some(([a,b])=>excluded(a,b))){rejected.occupied++;continue;}
  const ys=points.map(([a,b])=>ground(a,b)),lo=Math.min(...ys),hi=Math.max(...ys);if(!ys.every(Number.isFinite)||lo<.7||hi>35||hi-lo>.16){rejected.ground++;continue;}
  const y=lo-.025,supports=points.map(([a,b],i)=>[a,b,ys[i],y]);items.push({id,sourceRD:[e,n],x,z,y,yaw,d:q.d,station:q.segmentProgressMeters,width:W,depth:D,height:H,relief:hi-lo,supports});
 }
 return {items,stats:{count:items.length,rejected},excludes:(x,z,padding=0)=>items.some(p=>Math.hypot(x-p.x,z-p.z)<R+padding)};
}
export function mountCoastBoards(T,merge,scene,plan){
 // Single cheap instanced vertex-colour mesh. A neutral original dune/sea
 // interpretation on both faces; no copied official logo, arrow or wording.
 const parts=[];function box(x,y,z,w,h,d,color){const g=new T.BoxGeometry(w,h,d).toNonIndexed(),col=new T.Color(color);g.translate(x,y,z);const a=new Float32Array(g.attributes.position.count*3);for(let i=0;i<a.length;i+=3)a.set([col.r,col.g,col.b],i);g.setAttribute('color',new T.BufferAttribute(a,3));parts.push(g);}
 const frame=0x516063,wood=0x776a51,cream=0xe0d5b9,blue=0x377b97,sand=0xc9ae7b,grass=0x64864e;
 for(const x of [-.51,.51]){box(x,.68,0,.085,1.36,.085,wood);box(x,.045,0,.18,.09,.18,0x848786);}
 box(0,1.34,0,1.38,1.02,.105,frame);for(const side of [-1,1]){const face=side*.059,put=(x,y,w,h,col,layer=2)=>box(x,y,face+side*(.004+layer*.009),w,h,.008,col);
  put(0,1.34,1.294,.94,cream,0);put(0,1.72,1.294,.17,blue,1);put(0,1.435,1.13,.32,0xb5c9c6,1);put(-.29,1.39,.55,.18,blue);put(.10,1.38,.38,.16,sand);put(.405,1.36,.25,.12,grass);
  // Neutral visual hierarchy of a real visitor interpretation panel, no
  // invented arrows, names, directions, or pretend legible local facts.
  for(let i=0;i<4;i++){put(-.32,1.20-i*.055,.48-.06*(i%2),.017,0x687775);put(.29,1.20-i*.055,.42-.09*(i%3),.015,0x748180);}
 }
 const g=merge(parts),mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.82});parts.forEach(p=>p.dispose());const mesh=new T.InstancedMesh(g,mat,plan.items.length),dummy=new T.Object3D();mesh.name='Noordwijk exact BGT information board locations; representative design';mesh.userData={visualOnly:true,collision:false};mesh.castShadow=true;mesh.receiveShadow=true;for(let i=0;i<plan.items.length;i++){const p=plan.items[i];dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.yaw,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();scene.add(mesh);let enabled=true,near=true;const sync=()=>mesh.visible=enabled&&near;
 return {mesh,stats:{...plan.stats,batches:1,triangles:g.attributes.position.count/3*plan.items.length},update(x,z){near=plan.items.some(p=>Math.hypot(x-p.x,z-p.z)<350);sync();},setEnabled(v){enabled=!!v;sync();return enabled;},dispose(){scene.remove(mesh);g.dispose();mat.dispose();}};
}
