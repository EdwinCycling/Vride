// Decorative pasture fences only: guard the complete rail footprint against
// the existing rendered pavement; keep the two posts rooted independently.
// This neither changes the road or terrain nor models safety infrastructure.
const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
const dist=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l)):0;return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);};
function segmentDistance(a,b,c,d){
 if(Math.max(a.x,b.x)>=Math.min(c.x,d.x)&&Math.max(c.x,d.x)>=Math.min(a.x,b.x)&&Math.max(a.z,b.z)>=Math.min(c.z,d.z)&&Math.max(c.z,d.z)>=Math.min(a.z,b.z)&&cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return 0;
 return Math.min(dist(a,c,d),dist(b,c,d),dist(c,a,b),dist(d,a,b));
}
const inside=(p,t)=>{const c=t.map((a,i)=>cross(a,t[(i+1)%3],p));return c.every(n=>n>=0)||c.every(n=>n<=0)};
export function makeFencePavementGuard(T,mesh){
 // The exact rendered triangles, including actual bend miters and closure.
 const g=mesh.geometry,p=g.getAttribute('position'),ix=g.getIndex(),buckets=new Map(),cell=12,keys=(x,z)=>`${x},${z}`;
 mesh.updateMatrixWorld(true);
 const v=new T.Vector3(),read=i=>{v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);return {x:v.x,z:v.z};};
 for(let k=0;k<(ix?.count??p.count);k+=3){const t=[0,1,2].map(j=>read(ix?ix.getX(k+j):k+j));if(Math.abs(cross(...t))<1e-8)continue;
  for(let z=Math.floor(Math.min(...t.map(q=>q.z))/cell);z<=Math.floor(Math.max(...t.map(q=>q.z))/cell);z++)for(let x=Math.floor(Math.min(...t.map(q=>q.x))/cell);x<=Math.floor(Math.max(...t.map(q=>q.x))/cell);x++){
   const key=keys(x,z),bucket=buckets.get(key);if(bucket)bucket.push(t);else buckets.set(key,[t]);
  }
 }
 return (a,b,radius)=>{
  const found=new Set();for(let z=Math.floor((Math.min(a.z,b.z)-radius)/cell);z<=Math.floor((Math.max(a.z,b.z)+radius)/cell);z++)for(let x=Math.floor((Math.min(a.x,b.x)-radius)/cell);x<=Math.floor((Math.max(a.x,b.x)+radius)/cell);x++)for(const t of buckets.get(keys(x,z))??[])found.add(t);
  for(const t of found) if(inside(a,t)||inside(b,t)||t.some((q,i)=>segmentDistance(a,b,q,t[(i+1)%3])<=radius))return false;
  return true;
 };
}
export function planGenericFencePanel({x,z,tx,tz,roadY,ground,clear}){
 const n=Math.hypot(tx,tz);if(!Number.isFinite(n)||n<1e-7)return null;
 const dx=tx/n,dz=tz/n,at=(m,v=0)=>{const xx=x+dx*m-dz*v,zz=z+dz*m+dx*v;return{x:xx,z:zz,y:ground(xx,zz)};};
 const a=at(-1.5),b=at(1.5),mid=at(0);
 if(![a.y,b.y,mid.y,roadY].every(Number.isFinite)||Math.max(Math.abs(a.y-roadY),Math.abs(b.y-roadY),Math.abs(mid.y-roadY))>1.8||Math.abs(b.y-a.y)>.72)return null;
 // Capsule covers posts, rail end extrusion and a further 14cm safety margin.
 // Reject all overlapping roads at any height rather than guessing ownership.
 if(!clear(a,b,.30))return null;
 // Conservative footprint contacts: reject unstable footing or a local hump
 // that would cut through the lower beam. Both posts remain vertically rooted.
 for(const [which,foot] of [[-1,a],[1,b]])for(const du of [-.055,0,.055])for(const dv of [-.055,0,.055]){
  const p=at(1.5*which+du,dv);if(!Number.isFinite(p.y)||Math.abs(p.y-foot.y)>.07)return null;
 }
 for(let i=0;i<=12;i++){
  const t=i/12,yy=a.y+(b.y-a.y)*t;for(const dv of [-.035,0,.035]){const p=at(3*t-1.5,dv);if(!Number.isFinite(p.y)||Math.abs(p.y-yy)>.15)return null;}
 }
 return {a,b};
}
export function mountGenericFencePanels(T,scene,panels,material){
 if(!panels.length)return [];
 const posts=new T.InstancedMesh(new T.BoxGeometry(.11,1.05,.11).translate(0,.40,0),material,panels.length*2);
 const rails=new T.InstancedMesh(new T.BoxGeometry(1,.08,.05),material,panels.length*2);
 const q=new T.Quaternion(),m=new T.Matrix4(),p=new T.Vector3(),s=new T.Vector3(),axis=new T.Vector3(1,0,0),dir=new T.Vector3(),up=new T.Vector3(0,1,0);
 for(const [i,{a,b}] of panels.entries()){
  dir.set(b.x-a.x,b.y-a.y,b.z-a.z);const len=dir.length();dir.normalize();
  q.setFromAxisAngle(up,Math.atan2(-(b.z-a.z),b.x-a.x));
  for(const [j,foot] of [a,b].entries())posts.setMatrixAt(2*i+j,m.compose(p.set(foot.x,foot.y,foot.z),q,s.set(1,1,1)));
  q.setFromUnitVectors(axis,dir);
  for(const [j,h] of [.46,.82].entries())rails.setMatrixAt(2*i+j,m.compose(p.set((a.x+b.x)/2,(a.y+b.y)/2+h,(a.z+b.z)/2),q,s.set(len+.12,1,1)));
 }
 posts.name='Grounded pasture fence posts';rails.name='Terrain-pitched pasture fence rails';
 for(const mesh of [posts,rails]){mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();mesh.userData.maxInstanceCount=mesh.count;scene.add(mesh);}
 return [posts,rails];
}
