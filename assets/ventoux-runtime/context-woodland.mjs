import {contextWoodlandLod,contextCellDistance} from '../landscape-objects/context-woodland-lod.mjs';
import {contextAppearance,terrainAppearance,triangleHeight} from './terrain-style.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
const resources=new WeakMap();
function random(x,z){
  let n=Math.imul(x|0,0x632be5ab)^Math.imul(z|0,0x85157af5);
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
// Outside the surveyed tiles, small woodland stands are a visual inference
// from the background terrain. They never influence road or ride heights.
export function addContextWoodland(T,parent,{x0,z0,x1,z1,origin,tileKeys,groundAt,centre=[9000,-2500]}){
  const radius=17500;
  if(Math.hypot((x0+x1)/2-centre[0],(z0+z1)/2-centre[1])>radius+6000)return [];
  const cells=new Map(),spacing=38;
  const covered=(x,z)=>tileKeys.has(Math.floor((origin[0]+x)/1000)+','+
    Math.floor((origin[1]-z)/1000));
  for(let ix=Math.floor(x0/spacing);ix<=Math.floor(x1/spacing);ix++)
    for(let iz=Math.floor(z0/spacing);iz<=Math.floor(z1/spacing);iz++){
      const cx=(ix+.12+random(ix,iz)*.76)*spacing,
        cz=(iz+.12+random(iz+63,ix-71)*.76)*spacing;
      if(cx<x0||cx>=x1||cz<z0||cz>=z1||covered(cx,cz))continue;
      const distance=Math.hypot(cx-centre[0],cz-centre[1]);
      if(distance>radius)continue;
      const g=groundAt(cx,cz);if(!g)continue;
      const look=terrainAppearance(cx,cz,g.height,Math.hypot(g.dx,g.dz),null);
      const cover=contextAppearance(cx,cz,g.height,Math.hypot(g.dx,g.dz),look);
      const fade=1-clamp((distance-14000)/3500);
      if(random(ix+27,iz-41)>cover.woodland*fade*.87||look.rock>.72)continue;
      const count=3+Math.floor(random(iz-8,ix+4)*3);
      for(let k=0;k<count;k++){
        const a=k*2.39996+random(ix+k,iz)*1.1,r=k?4+random(iz+k,ix)*8:0;
        const x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
        if(x<x0||x>=x1||z<z0||z>=z1||covered(x,z))continue;
        const base=groundAt(x,z);if(!base)continue;
        const v=random(ix+19*k+1,iz-23*k),h=6.2+v*7.0,
          width=2.7+v*2.15,shade=.76+random(ix+11*k,iz+17)*.31;
        const cell=Math.floor(x/2000)+','+Math.floor(z/2000);
        if(!cells.has(cell))cells.set(cell,[]);
        cells.get(cell).push({x,z,y:base.height-.55,h,width,a,shade,
          cool:clamp((base.height-750)/850)});
      }
    }
  if(!cells.size)return [];
  let shared=resources.get(T);
  if(!shared){
  function makeCrown(detail){const crown=new T.IcosahedronGeometry(1,detail),p=crown.attributes.position,
      normals=crown.attributes.normal,cols=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const ripple=1+.09*Math.sin(x*11+z*8)*Math.cos(y*7-z*5);
      p.setXYZ(i,x*ripple,y*(1+.04*Math.sin(z*9)),z*ripple);
      const n=Math.hypot(x,y,z);normals.setXYZ(i,x/n,y/n,z/n);
      const s=.68+.32*clamp((y+1)*.5);cols.push(s,s,s);
    }
    crown.setAttribute('color',new T.Float32BufferAttribute(cols,3));crown.userData.ventouxOwned=true;return crown;}
    const crown=makeCrown(1),farCrown=makeCrown(0),
      stem=new T.CylinderGeometry(.70,1,1,5),farStem=new T.CylinderGeometry(.70,1,1,3,1,true),leaf=new T.MeshStandardMaterial({vertexColors:true,roughness:1}),
      bark=new T.MeshStandardMaterial({color:0x635540,roughness:1});
    stem.userData.ventouxOwned=farStem.userData.ventouxOwned=true;
    shared={crown,farCrown,stem,farStem,leaf,bark};resources.set(T,shared);
  }
  const {crown,farCrown,stem,farStem,leaf,bark}=shared;
  const o=new T.Object3D(),colour=new T.Color(),warm=new T.Color(0x697940),cool=new T.Color(0x536e45);
  const result=[];for(const rows of cells.values()){
    const leaves=new T.InstancedMesh(crown,leaf,rows.length),trunks=new T.InstancedMesh(stem,bark,rows.length);
    leaves.userData.ventouxOwned=trunks.userData.ventouxOwned=true;
    leaves.name='Ventoux context woodland crown';trunks.name='Ventoux context woodland trunk';
    const bounds={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity};
    rows.forEach(({x,y,z,h,width,a,shade,cool:c},i)=>{
      const extent=width*1.1;bounds.minX=Math.min(bounds.minX,x-extent);bounds.maxX=Math.max(bounds.maxX,x+extent);
      bounds.minZ=Math.min(bounds.minZ,z-extent);bounds.maxZ=Math.max(bounds.maxZ,z+extent);
      o.position.set(x,y+h*.68,z);o.rotation.set(0,a,0);o.scale.set(width,h*.34,width*(.82+.14*Math.sin(a)));
      o.updateMatrix();leaves.setMatrixAt(i,o.matrix);
      colour.copy(warm).lerp(cool,c).multiplyScalar(shade);leaves.setColorAt(i,colour);
      o.position.set(x,y+h*.29,z);o.scale.set(.18+h*.009,h*.60,.18+h*.009);
      o.updateMatrix();trunks.setMatrixAt(i,o.matrix);
    });
    leaves.computeBoundingSphere();trunks.computeBoundingSphere();parent.add(leaves,trunks);
    // Keep exact transforms, instance colours, conservative original bounds and
    // tree count. Only the closed 3D geometry is swapped at distant screen sizes.
    result.push({leaves,trunks,bounds,lod:'near',geometry:shared});
  }
  return result;
}
export function updateContextWoodland(cells,x,z,detail){
  for(const c of cells){const next=contextWoodlandLod(contextCellDistance(c.bounds,x,z),detail,c.lod);
    if(next===c.lod)continue;c.lod=next;
    c.leaves.geometry=next==='far'?c.geometry.farCrown:c.geometry.crown;
    c.trunks.geometry=next==='far'?c.geometry.farStem:c.geometry.stem;
  }
}

// Match the rendered grid triangles when anchoring trees in the background.
export function backgroundGround(pos,valid,nx,nz,x0,z0,spacing,x,z){
  const u=Math.max(0,Math.min(nx-1,(x-x0)/spacing)),v=Math.max(0,Math.min(nz-1,(z-z0)/spacing));
  const i=Math.min(nx-2,Math.floor(u)),j=Math.min(nz-2,Math.floor(v)),a=j*nx+i;
  const y00=pos[a*3+1],y10=pos[(a+1)*3+1],y01=pos[(a+nx)*3+1],y11=pos[(a+nx+1)*3+1];
  if([a,a+1,a+nx,a+nx+1].some(k=>!valid[k]))return null;
  const f=u-i,g=v-j;
  const dx=(f+g<=1?y10-y00:y11-y01)/spacing;
  const dz=(f+g<=1?y01-y00:y11-y10)/spacing;
  return {height:triangleHeight(y00,y10,y01,y11,f,g),dx,dz};
}
