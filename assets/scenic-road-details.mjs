import {azureShoreRailAllowed} from './azure-rail-clearance.mjs?v=1';
import {applyScenicSurface} from './scenic-landforms.mjs?v=10';
import {swiftStreetSection,swiftStreetBranches,swiftWalkOpen} from './swift-street-layout.mjs?v=1';
import {crownForkWalkQuads,crownForkWalkActorAllowed} from './crown-fork-sidewalk.mjs?v=1';
const clamp=x=>Math.max(0,Math.min(1,x));
// Small, surface-aligned road details are streamed with the rider. The same
// contact sampler used by the bicycle owns the paint and kerb elevations.
export function mountScenicRoadDetails({THREE,scene,graph,surface,ground,texture,walkOpen=()=>true}){
 const azureSupportedBridge=graph.segments.some(e=>e.id==='scenicloop-azure-water-bridge'&&e.azureSupportedBridge);
 const chunks=[],cache=new Map(),boxGeo=new THREE.BoxGeometry(1,1,1),poleGeo=new THREE.CylinderGeometry(.5,.62,1,8);
 const roadMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.83,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2});
 if(texture)applyScenicSurface(roadMat,texture);
 const metal=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.65,metalness:.35});
 const light=new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:1.7,roughness:.4});
 light.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance*=vColor;');};
 const scratch=new THREE.Object3D(),col=new THREE.Color();
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 const ctx=canvas.getContext('2d'),grad=ctx.createRadialGradient(64,64,1,64,64,62);
 grad.addColorStop(0,'rgba(255,255,255,.9)');grad.addColorStop(.24,'rgba(255,255,255,.55)');
 grad.addColorStop(.66,'rgba(255,255,255,.14)');grad.addColorStop(1,'rgba(255,255,255,0)');
 ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
 const glowMap=new THREE.CanvasTexture(canvas),glowGeo=new THREE.PlaneGeometry(1,1);
 const glowMat=new THREE.MeshBasicMaterial({map:glowMap,transparent:true,opacity:.32,blending:THREE.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3});
 for(const edge of graph.segments.filter(e=>e.scenicArea&&!e.scenicBridge)){
  const n=Math.max(1,Math.ceil(edge.lengthMeters/300));
  for(let i=0;i<n;i++){
   const from=edge.lengthMeters*i/n,to=edge.lengthMeters*(i+1)/n,mid=surface({id:edge.id,ratio:(from+to)/2/edge.lengthMeters,direction:1},0,{});
   if(mid)chunks.push({id:edge.id+':'+i,edge,from,to,x:mid.x,z:mid.z});
  }
 }
 function makeChunk(c){
  const group=new THREE.Group(),pos=[],colors=[],indices=[],parts={box:[],pole:[],light:[]},glows=[];
  const urban=c.edge.scenicArea==='neon'||c.edge.scenicArea==='crown',neon=c.edge.scenicArea==='neon';
  const at=(m,lane=0)=>surface({id:c.id.split(':')[0],ratio:clamp(m/c.edge.lengthMeters),direction:1},lane,{});
  const offset=(p,d,h=0)=>[p.x-p.tz*d,p.y+h,p.z+p.tx*d];
  const quad=(a,b,d,e,color)=>{const j=pos.length/3;pos.push(...a,...b,...d,...e);col.setHex(color);for(let k=0;k<4;k++)colors.push(col.r,col.g,col.b);indices.push(j,j+1,j+2,j,j+2,j+3);};
  const part=(type,a,b,w,d,color)=>{const v=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)),len=v.length();if(!len)return;
   scratch.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);scratch.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());scratch.scale.set(w,len,d);scratch.updateMatrix();parts[type].push([scratch.matrix.clone(),color]);};
  const lo=Math.max(c.from,24),hi=Math.min(c.to,c.edge.lengthMeters-24);
  // Dashed centre paint, with an unpainted junction apron.
  for(let m=Math.ceil(lo/10)*10;m+3<hi;m+=10){const a=at(m,-.075),b=at(m,.075),d=at(m+3,.075),e=at(m+3,-.075);if(a&&b&&d&&e)quad([a.x,a.y+.025,a.z],[b.x,b.y+.025,b.z],[d.x,d.y+.025,d.z],[e.x,e.y+.025,e.z],0xe9c56d);}
  if(urban){
   for(const side of [-1,1])for(let block=Math.floor(lo/240);block<=Math.floor(hi/240);block++){
    const begin=Math.max(lo,block*240),end=Math.min(hi,(block+1)*240),cuts=swiftStreetBranches(c.edge.id,block,side);
    const stops=[begin,end,...cuts.flatMap(m=>[m-3.1,m+3.1]).filter(m=>m>begin&&m<end)];
    for(let m=begin+4;m<end;m+=4)stops.push(m);
    stops.sort((a,b)=>a-b);
    for(let i=1;i<stops.length;i++){
     const m=stops[i-1],next=stops[i],mid=(m+next)/2;
     if(!swiftWalkOpen(c.edge.id,mid,side,c.edge.lengthMeters)||!walkOpen(c.edge.id,mid,side))continue;
     const a=at(m),b=at(next);if(!a||!b)continue;
     const section=swiftStreetSection(c.edge.id,mid,side),inner=side*section.inner,outer=side*section.outer;
     const tone=[0x777b80,0x86847d,0x747a7c,0x8b8981][(block+(side>0?1:0))%4];
     const taper=crownForkWalkQuads({id:c.edge.id,length:c.edge.lengthMeters,side,m,next,section,a,b,walkOpen});
     if(taper){for(const q of taper){quad(...q.top,tone);quad(...q.face,0xb2b1a9);}continue;}
     quad(offset(a,inner,.16),offset(a,outer,.16),offset(b,outer,.16),offset(b,inner,.16),tone);
     quad(offset(a,inner,-.04),offset(a,inner,.16),offset(b,inner,.16),offset(b,inner,-.04),0xb2b1a9);
     // Expansion joints in the paving.
     const j=at(Math.min(hi,m+.045));if(j)quad(offset(a,inner,.166),offset(a,outer,.166),offset(j,outer,.166),offset(j,inner,.166),0x51575e);
     if(j&&section.width>2)quad(offset(a,side*(section.inner+1.05),.167),offset(a,side*(section.inner+1.085),.167),offset(j,side*(section.inner+1.085),.167),offset(j,side*(section.inner+1.05),.167),0x5c6268);
    }
   }
   for(let m=Math.ceil((lo+8)/38)*38;m+2<hi;m+=38){const p=at(m);if(!p)continue;
    for(const side of [-1,1]){
     if(!swiftWalkOpen(c.edge.id,m,side,c.edge.lengthMeters)||!walkOpen(c.edge.id,m,side))continue;
     if(!crownForkWalkActorAllowed(c.edge.id,c.edge.lengthMeters,side,m,walkOpen))continue;
     const section=swiftStreetSection(c.edge.id,m,side),foot=offset(p,side*(section.outer-.2),.18),top=[foot[0],foot[1]+5.5,foot[2]],arm=[top[0]+p.tz*side*1.35,top[1]+.20,top[2]-p.tx*side*1.35];
     part('pole',foot,top,.16,.16,0x535b65);part('box',top,arm,.14,.14,0x69727c);
     part('light',[arm[0]-.38*p.tx,arm[1],arm[2]-.38*p.tz],[arm[0]+.38*p.tx,arm[1],arm[2]+.38*p.tz],.15,.22,neon?(side<0?0x36dcff:0xff4cab):0xffd49a);
     if(neon){
      const o=new THREE.Object3D();o.position.set(arm[0],p.y+.185,arm[2]);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(0,1,0));
      o.scale.set(9,16,1);o.updateMatrix();glows.push([o.matrix.clone(),side<0?0x20bfff:0xff3194]);
     }
    }
   }
   // Pedestrian crossings at regular street intervals.
   for(let m=Math.ceil((lo+12)/600)*600;m+4<hi;m+=600)for(let lane=-3.1;lane<3.1;lane+=.95){
    const a=at(m,lane),b=at(m,lane+.48),d=at(m+3.4,lane+.48),e=at(m+3.4,lane);
    if(a&&b&&d&&e)quad([a.x,a.y+.028,a.z],[b.x,b.y+.028,b.z],[d.x,d.y+.028,d.z],[e.x,e.y+.028,e.z],0xd7d8d1);
   }
  }else if(c.edge.scenicArea==='snowridge'||c.edge.scenicArea==='redstone'||c.edge.scenicArea==='azure'){
   // Roadside posts and continuous short rails beside drops and water.
   for(let m=Math.ceil(lo/12)*12;m+12<hi;m+=12){if(!azureShoreRailAllowed(c.edge,m,azureSupportedBridge))continue;const a=at(m),b=at(m+12);if(!a||!b)continue;
    const side=1,fa=offset(a,side*4.25,.04),fb=offset(b,side*4.25,.04);
    part('box',fa,[fa[0],fa[1]+.95,fa[2]],.10,.10,0x777c80);
    part('box',[fa[0],fa[1]+.79,fa[2]],[fb[0],fb[1]+.79,fb[2]],.13,.14,0xb7bdbe);
   }
  }
  if(pos.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
   const mesh=new THREE.Mesh(g,roadMat);mesh.receiveShadow=true;group.add(mesh);}
  for(const [type,items] of Object.entries(parts))if(items.length){
   const mesh=new THREE.InstancedMesh(type==='pole'?poleGeo:boxGeo,type==='light'?light:metal,items.length);
   for(let i=0;i<items.length;i++){mesh.setMatrixAt(i,items[i][0]);mesh.setColorAt(i,col.setHex(items[i][1]));}
   mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=type!=='light';mesh.computeBoundingSphere();group.add(mesh);
  }
  if(glows.length){
   const mesh=new THREE.InstancedMesh(glowGeo,glowMat,glows.length);
   glows.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,col.setHex(c));});
   mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);
  }
  scene.add(group);return group;
 }
 function discard(group){scene.remove(group);group.traverse(o=>{if(o.isInstancedMesh)o.dispose();else if(o.isMesh)o.geometry.dispose();});}
 return {update(x,z){for(const c of chunks){const d=Math.hypot(c.x-x,c.z-z);if(d<1150&&!cache.has(c.id))cache.set(c.id,makeChunk(c));
   else if(d>1650&&cache.has(c.id)){discard(cache.get(c.id));cache.delete(c.id);}}
  },dispose(){for(const g of cache.values())discard(g);cache.clear();for(const r of [boxGeo,poleGeo,roadMat,metal,light,glowMap,glowGeo,glowMat])r.dispose();}};
}
