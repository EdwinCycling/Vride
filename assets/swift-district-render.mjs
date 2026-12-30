import {planSwiftDistrict} from './swift-street-layout.mjs?v=1';
import {applyScenicSurface} from './scenic-landforms.mjs?v=10';
import {SCENIC_LOOPS} from './scenic-loop-world.mjs?v=9';

// Stream only nearby blocks. Decorative streets never enter the ride graph.
export function mountSwiftDistricts({THREE:T,scene,graph,surface,ground,near,water,existing,texture}){
 const chunks=[],cache=new Map();
 const roadMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
 if(texture)applyScenicSurface(roadMat,texture);
 const landMat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
 const waterMat=new T.MeshStandardMaterial({color:0x527b78,roughness:.26,metalness:.18,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2});
 for(const edge of graph.segments.filter(e=>(e.scenicArea||e.id.startsWith('sceniclink-'))&&!e.scenicBridge&&!e.scenicOverpass)){
  for(let from=0;from<edge.lengthMeters;from+=480){
   const to=Math.min(edge.lengthMeters,from+480),p=surface({id:edge.id,ratio:(from+to)/2/edge.lengthMeters,direction:1},0,{});
   if(p){
    let local=edge;
    if(!edge.scenicArea){
     const distance=s=>Math.hypot((p.x-s.x)/s.rx,(p.z-s.z)/s.rz);
     const region=[...SCENIC_LOOPS].sort((a,b)=>distance(a)-distance(b))[0];
     if(distance(region)>2.3)continue;
     local={...edge,scenicArea:region.id,scenicConnector:true};
    }
    chunks.push({id:edge.id+':'+from,edge:local,from,to,x:p.x,z:p.z});
   }
  }
 }
 const color=new T.Color();
 function geometry(quads,material){
  if(!quads.length)return null;
  const pos=[],col=[],uv=[],idx=[];
  for(const [a,b,c,d,hex] of quads){const k=pos.length/3;color.setHex(hex);
   for(const p of [a,b,c,d]){pos.push(p.x,p.y,p.z);col.push(color.r,color.g,color.b);uv.push(p.x*.12,p.z*.12);}
   idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();const m=new T.Mesh(g,material);m.receiveShadow=true;return m;
 }
 function make(c){
  const avoid=(existing.get(c.edge.scenicArea)??[]).filter(p=>Math.hypot(p.x-c.x,p.z-c.z)<450);
  const plan=planSwiftDistrict({edge:c.edge,surface,ground,near,water,avoid,from:c.from,to:c.to});
  const road=[],land=[],wet=[],group=new T.Group();
  function ribbon(points,width,quads,hex,lift=0){
   const rows=points.map((p,i)=>{const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1;
    return [-1,1].map(side=>({x:p.x-dz/n*side*width/2,y:p.y+lift,z:p.z+dx/n*side*width/2}));
   });
   for(let i=1;i<rows.length;i++)quads.push([rows[i-1][0],rows[i-1][1],rows[i][1],rows[i][0],hex]);
  }
  for(const s of plan.streets)ribbon(s.points,s.width,road,0x646565);
  for(const s of plan.streams){ribbon(s.points,s.width+1.1,land,0x746e54,-.015);ribbon(s.points,s.width,wet,0xffffff,.025);}
  for(const f of plan.fields){const tones=[0x75834b,0x829055,0x697b48];
   for(let i=0;i<f.rows-1;i++)for(let j=0;j<f.columns-1;j++){
    const k=i*f.columns+j;land.push([f.points[k],f.points[k+1],f.points[k+f.columns+1],f.points[k+f.columns],tones[f.tone]]);
   }
  }
  for(const [q,mat] of [[road,roadMat],[land,landMat],[wet,waterMat]]){const m=geometry(q,mat);if(m)group.add(m);}
  scene.add(group);return {plan,group};
 }
 function drop(c){scene.remove(c.group);c.group.traverse(o=>o.geometry?.dispose());}
 return {update(x,z){const buildings=[],animals=[],plants=[];
  for(const c of chunks){const d=Math.hypot(c.x-x,c.z-z);
   if(d<1450&&!cache.has(c.id))cache.set(c.id,make(c));
   else if(d>1850&&cache.has(c.id)){drop(cache.get(c.id));cache.delete(c.id);}
   const entry=cache.get(c.id);if(!entry||d>1550)continue;
   buildings.push(...entry.plan.buildings);animals.push(...entry.plan.animals);plants.push(...entry.plan.plants);
  }
  return {buildings,animals,plants};
 },dispose(){for(const c of cache.values())drop(c);cache.clear();for(const m of [roadMat,landMat,waterMat])m.dispose();}};
}
