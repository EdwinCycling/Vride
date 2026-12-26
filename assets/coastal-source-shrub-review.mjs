// Held representative coastal scrub envelope, never a botanical inventory.
// Actual direct observed root, height and local measured radius remain bounds.
const linear=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);
function hash(i){let h=Math.imul(i+1,0x9e3779b1);h=Math.imul(h^(h>>>16),0x7feb352d);return ((h^(h>>>15))>>>0)/4294967296;}
function norm(a){const m=Math.hypot(...a)||1;return a.map(v=>v/m);}
function bounded(p){const r=Math.hypot(p[0],p[2]),f=r>.98?.98/r:1;return [p[0]*f,Math.max(0,Math.min(1,p[1])),p[2]*f];}
function geometry(THREE,variant,far){
 const pos=[],nor=[],colors=[],emit=(p,n,c)=>{pos.push(...bounded(p));nor.push(...norm(n));colors.push(...c.map(linear));};const leafCount=far?30:110,clusterCount=far?3:6;
 const ball=new THREE.IcosahedronGeometry(1,far?0:1),positions=ball.attributes.position.array,normals=ball.attributes.normal.array,centers=[];
 for(let i=0;i<clusterCount;i++){
  const a=i*2.39996323+variant*.83,H=hash(variant*100+i),r=i===0?.12:.29+.13*H,scale=[.34+.1*H,.25+.09*hash(i+79),.32+.1*hash(i+39)],center=[Math.cos(a)*r,.48+.17*H,Math.sin(a)*r];if(i===0){center[1]=.66;scale[1]=.34;}centers.push({center,scale});let tint=hash(i+37+variant*71);
  for(let j=0;j<positions.length;j+=3){const p=[positions[j],positions[j+1],positions[j+2]],n=[normals[j]/scale[0],normals[j+1]/scale[1],normals[j+2]/scale[2]],f=.88+.17*hash(j+variant*913+i*37),xyz=p.map((v,k)=>center[k]+v*scale[k]*f);const brightness=.9+.2*hash(j+i*71+variant*13),rgb=[.255+.08*tint,.29+.10*tint,.165+.065*tint].map(x=>x*brightness);emit(xyz,n,rgb);}
 }
 ball.dispose();
 // Small irregular leaf silhouettes surrounding the smooth internal foliage.
 const face=(a,b,c,color)=>{a=bounded(a);b=bounded(b);c=bounded(c);const u=b.map((v,i)=>v-a[i]),v=c.map((w,i)=>w-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(Math.hypot(...n)<1e-10)return;for(const p of [a,b,c])emit(p,n,color);};
 for(let i=0;i<leafCount;i++){
  const cl=centers[i%centers.length],seed=i+variant*1009,az=hash(seed+7)*Math.PI*2,dy=hash(seed+23)*2-1,rr=Math.sqrt(1-dy*dy),axis=[Math.cos(az)*rr,dy,Math.sin(az)*rr],R=.83+hash(seed+31)*.29,p=cl.center.map((v,k)=>v+axis[k]*cl.scale[k]*R),theta=hash(seed+67)*Math.PI*2,az2=hash(seed+151)*Math.PI*2,u=norm([Math.cos(theta),hash(seed+227)*.9-.45,Math.sin(theta)]),v=norm([Math.cos(az2),hash(seed+331)*2-1,Math.sin(az2)]),len=.06+.075*hash(seed+19),wid=.022+.035*hash(seed+113),a=p.map((v,k)=>v-u[k]*len),b=p.map((x,k)=>x+v[k]*wid),c=p.map((v,k)=>v+u[k]*len),d=p.map((x,k)=>x-v[k]*wid);const hue=hash(i+variant*77),rgb=[.31+.12*hue,.35+.12*hue,.20+.085*hue];face(a,b,c,rgb);face(a,c,d,rgb);
 }
 // Short branching stems provide grounded silhouettes below canopy; no tree trunk.
 for(let i=0;i<clusterCount;i++){const c=centers[i].center,a=[c[0]*.15,0,c[2]*.15],b=[c[0]*.82,c[1]*.83,c[2]*.82],rad=.012+.010*hash(i+variant*19);const sides=5;for(let j=0;j<sides;j++){const v=j*2*Math.PI/sides,w=(j+1)*2*Math.PI/sides,A=[a[0]+rad*Math.cos(v),a[1],a[2]+rad*Math.sin(v)],B=[a[0]+rad*Math.cos(w),a[1],a[2]+rad*Math.sin(w)],C=[b[0]+rad*.5*Math.cos(v),b[1],b[2]+rad*.5*Math.sin(v)],D=[b[0]+rad*.5*Math.cos(w),b[1],b[2]+rad*.5*Math.sin(w)];face(A,B,C,[.32,.23,.145]);face(B,D,C,[.32,.23,.145]);}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeBoundingSphere();for(let i=0;i<pos.length;i+=3)if(pos[i+1]<0||pos[i+1]>1.00001||Math.hypot(pos[i],pos[i+2])>1.00001)throw Error('Shrub source envelope exceeded');return g;
}
export function mountCoastalReviewShrubs(THREE,group,plan,pack,sourceHeight,{staticSource=true}={}){
 if(!pack)return {count:0,maxContactErrorM:0,minClearanceM:null,dispose(){}};
 if(!plan?.held||plan.trainerAllowed||pack.schema!=='vride.coastal-source-shrub-review.v1'||!pack.reviewOnly||pack.section!==plan.key||!Array.isArray(pack.seeds)||pack.seeds.length>2000)throw Error('Held measured shrub source only');
 const key=s=>{const far=staticSource&&s.shoulderClearanceM-s.representativeRadiusM>30;return (far?'far':'near')+':'+(far?0:Math.floor(hash(Math.round(s.x*2+s.z*79))*2))+(staticSource?':'+Math.floor(s.x/64)+':'+Math.floor(s.z/64):'');};
 const counts=new Map(),templates=new Map();for(const s of pack.seeds){const k=key(s);counts.set(k,(counts.get(k)||0)+1);}
 const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.98}),chunks=new Map();for(const [k,count] of counts){const [tier,v]=k.split(':'),gk=tier+':'+v;if(!templates.has(gk))templates.set(gk,geometry(THREE,Number(v),tier==='far'));const mesh=new THREE.InstancedMesh(templates.get(gk),mat,count);mesh.name='Source-observed dune shrub '+k;mesh.receiveShadow=true;chunks.set(k,{mesh,count,next:0});}
 let maxErr=0,minClear=Infinity;const ob=new THREE.Object3D();const dist=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-t*dx,z-a[2]-t*dz);};const inTri=(x,z,a,b,c)=>{const s=[[a,b],[b,c],[c,a]].map(([u,v])=>(v[0]-u[0])*(z-u[2])-(v[2]-u[2])*(x-u[0]));return s.every(v=>v>=0)||s.every(v=>v<=0);};
 for(let i=0;i<pack.seeds.length;i++){const s=pack.seeds[i],{x,z,y,observedHeightM:h,representativeRadiusM:r,shoulderClearanceM:cert}=s;if(s.sourceClass!=='duin'||![x,z,y,h,r,cert].every(Number.isFinite)||h<.65||h>2.501||r<.399||r>1.651||cert<r+.35||![1,2,3].includes(s.semanticClass)||!Number.isInteger(s.measuredSupportCells)||s.measuredSupportCells<3)throw Error('Unverified measured shrub');const gy=sourceHeight(x,z);if(!Number.isFinite(gy)||Math.abs(gy-y)>.012)throw Error('Measured shrub root missing direct source ground');let nearest=Infinity;for(let j=1;j<plan.rows.length;j++){const a=plan.rows[j-1],b=plan.rows[j];if(Math.abs(a.c[0]-x)>90||Math.abs(a.c[2]-z)>90)continue;if(inTri(x,z,a.ls,a.rs,b.ls)||inTri(x,z,a.rs,b.rs,b.ls))throw Error('Measured shrub shoulder overlap');nearest=Math.min(nearest,dist(x,z,a.ls,b.ls),dist(x,z,a.rs,b.rs));}nearest=Math.min(nearest,dist(x,z,plan.rows[0].ls,plan.rows[0].rs),dist(x,z,plan.rows.at(-1).ls,plan.rows.at(-1).rs));if(nearest<r+.349)throw Error('Measured shrub swept radius intersects shoulder');maxErr=Math.max(maxErr,Math.abs(gy-y));minClear=Math.min(minClear,nearest-r);ob.position.set(x,gy,z);ob.rotation.set(0,i*2.39996323,0);ob.scale.set(r,h,r);ob.updateMatrix();const chunk=chunks.get(key(s));chunk.mesh.setMatrixAt(chunk.next++,ob.matrix);}
 for(const c of chunks.values()){if(c.next!==c.count)throw Error('Shrub source chunk owner mismatch');c.mesh.instanceMatrix.needsUpdate=true;c.mesh.computeBoundingSphere();group.add(c.mesh);}
 return {count:pack.seeds.length,chunkCount:chunks.size,maxContactErrorM:maxErr,minClearanceM:minClear,dispose(){mat.dispose();}};
}


