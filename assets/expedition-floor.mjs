// Shared, deterministic forest litter. Instances remain in the same places at each detail setting.
// A 12.5 m shaped apron plus a 1.5 m scenery footprint reserve.
export const expeditionForkClear=(x,z,fork)=>!fork||Math.hypot(x-fork.x,z-fork.z)>=14;
export function expeditionGroundOffset(d,m,id){
 const x=Math.abs(d),s=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 const edge=id==='coral-passage'?0:Math.max(0,(x-40)/12)*6;
 return -.12-edge+s((x-4)/5)*(.038*Math.sin(m*.23+d*.71)+.025*Math.cos(m*.41-d*.52));
}
export function createForestFloor(T,root,sample){
 const group=new T.Group();group.name='Forest floor litter';root.add(group);
 const positions=[],colors=[],col=new T.Color();
 function tri(a,b,c,h){col.setHex(h);for(const v of [a,b,c]){positions.push(...v);colors.push(col.r,col.g,col.b);}}
 // Folded, tapered leaves with a raised midrib.
 const a=[0,.004,-.11],tip=[0,.009,.13],mid=[0,.024,0],l=[-.049,.008,-.012],r=[.049,.008,-.012];
 tri(a,l,mid,0xb5a076);tri(l,tip,mid,0xab925d);tri(tip,r,mid,0xc0ad7b);tri(r,a,mid,0xb9a46e);
 const leaf=new T.BufferGeometry();
 leaf.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 leaf.setAttribute('color',new T.Float32BufferAttribute(colors,3));leaf.computeVertexNormals();
 function batch(geo,mat,n,name){
  const m=new T.InstancedMesh(geo,mat,n);m.name=name;m.count=0;m.frustumCulled=false;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.receiveShadow=true;group.add(m);return m;
 }
 const leaves=batch(leaf,new T.MeshStandardMaterial({vertexColors:true,roughness:.98,side:T.DoubleSide}),3600,'Fallen leaves');
 const stones=batch(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({roughness:1,flatShading:true}),450,'Forest stones');
 const dummy=new T.Object3D(),c=new T.Color(),grid=new Map(),fork=sample(0);
 function cell(x,z){return Math.floor(x/16)+','+Math.floor(z/16);}
 for(let s=0;s<10000;s+=5){const p=sample(s),k=cell(p.x,p.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);}
 function clear(x,z){
  // The actual three-way apron extends beyond the centreline exclusion.
  if(!expeditionForkClear(x,z,fork))return false;
  const ix=Math.floor(x/16),iz=Math.floor(z/16);
  for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++)
   for(const p of grid.get(i+','+j)||[])if((p.x-x)**2+(p.z-z)**2<27)return false;
  return true;
 }
 function put(mesh,x,y,z,yaw,sx,sy,sz,tint,tilt=0){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  dummy.position.set(x,y,z);dummy.rotation.set(tilt,yaw,0,'YXZ');dummy.scale.set(sx,sy,sz);dummy.updateMatrix();
  mesh.setMatrixAt(mesh.count,dummy.matrix);mesh.setColorAt(mesh.count++,c.setHex(tint));
 }
 let last=-1,previous=-1;
 function update(s,detail){
  const tile=Math.floor(s/25),level=detail<30?0:detail<65?1:detail<85?2:3;
  if(tile===last&&level===previous)return;
  last=tile;previous=level;leaves.count=stones.count=0;
  if(level>0)for(let k=tile-3;k<=tile+6;k++){
   let seed=((k%400+400)%400)*7919+891;
   const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
   for(let j=0;j<320;j++){
    const station=((k*25+rand()*25)%10000+10000)%10000,p=sample(station);
    const d=(rand()<.5?-1:1)*(5.7+rand()*23),x=p.x-p.tz*d,z=p.z+p.tx*d;
    const yaw=rand()*6.283,scale=.55+rand()*1.25,which=rand(),tilt=(rand()-.5)*.11;
    if(j>=([0,72,172,320][level])||!clear(x,z))continue;
    const y=p.y+expeditionGroundOffset(d,station,'emerald-canopy')+.012;
    if(j%17===0)put(stones,x,y,z,yaw,.10+scale*.12,.07+scale*.075,.11+scale*.13,which<.5?0x645d4b:0x77705a);
    else put(leaves,x,y,z,yaw,scale,scale,scale,which<.28?0x8e754a:which<.60?0x997348:which<.85?0x73713f:0x836044,tilt);
   }
  }
  for(const m of [leaves,stones]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
 }
 return {update};
}
