// A small industrial building used between the existing Swift city blocks.
export function makeSwiftFactory(T){
 const group=new T.Group(),box=new T.BoxGeometry(1,1,1),cylinder=new T.CylinderGeometry(.8,1,1,12);
 const mats=new Map();
 function part(geometry,color,x,y,z,w,h,d){
  if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.82}));
  const m=new T.Mesh(geometry,mats.get(color));m.position.set(x,y,z);m.scale.set(w,h,d);group.add(m);
 }
 part(box,0x825743,0,3.8,0,23,7.6,13);
 part(box,0x64594e,0,.24,0,24,.48,14);
 // Sawtooth roof and its north-facing glazing.
 for(let i=0;i<5;i++){
  const x=-9.2+i*4.6;
  const roof=new T.Group();roof.position.set(x,8.05,0);group.add(roof);
  const panel=new T.Mesh(box,mats.get(0x64594e));panel.scale.set(4.7,.22,13.4);panel.rotation.z=.20;roof.add(panel);
  part(box,0x66838a,x-2.2,8.05,0,.16,.9,13);
 }
 for(const side of [-1,1])for(let i=0;i<8;i++){
  const x=-10+i*2.85;
  part(box,0x413b35,x,4.7,side*6.54,2.1,2.6,.16);
  part(box,0x75939a,x,4.75,side*6.64,1.8,2.25,.12);
  part(box,0xc0ad8e,x,4.75,side*6.73,.075,2.3,.09);
 }
 part(box,0x4c4942,5,1.8,6.65,3.4,3.6,.22);
 part(cylinder,0x875a43,-9,6.6,-4,1.0,13.2,1.0);
 part(cylinder,0x605448,-9,13.15,-4,1.12,.36,1.12);
 group.updateMatrixWorld(true);
 // One instanced draw per material when the factory is repeated in a district.
 const batches=new Map();group.traverse(m=>{if(!m.isMesh)return;
  const g=m.geometry.toNonIndexed();g.applyMatrix4(m.matrixWorld);
  if(!batches.has(m.material))batches.set(m.material,[]);batches.get(m.material).push(g);
 });
 group.clear();box.dispose();cylinder.dispose();
 for(const [material,parts] of batches){
  const g=new T.BufferGeometry();
  for(const name of ['position','normal','uv']){
   const size=parts[0].getAttribute(name).itemSize,values=[];
   for(const p of parts)values.push(...p.getAttribute(name).array);
   g.setAttribute(name,new T.Float32BufferAttribute(values,size));
  }
  parts.forEach(p=>p.dispose());group.add(new T.Mesh(g,material));
 }
 group.updateMatrixWorld(true);return group;
}
