export function gardenaShoulders(THREE,scene,road,ground){
 const clusters=[[9604,9612,9624,9632],[9872,9883,9918,9929]];
 const positions=[], boxes=[];
 function contact(s,l){
  const c=road(s,l,{}); if(!c||!Number.isFinite(c.y))throw Error('Missing local shoulder road reference');
  return c;
 }
 for(const [a,f1,f2,b] of clusters){
  let prior;let box=[Infinity,Infinity,-Infinity,-Infinity];
  for(let i=0;i<=(b-a)*2;i++){
   const s=a+i*.5, level=Math.max(0,Math.min(1,(s-a)/(f1-a),(b-s)/(b-f2))), center=contact(s,0);
   const curr=[-6.75,-3.45,-2.6,0,2.6,3.45,6.75].map(l=>{
    const inner=Math.abs(l)<4, edge=contact(s,inner?l:Math.sign(l)*3.45);
    const scale=inner?1:Math.abs(l)/3.45;
    const x=center.x+(edge.x-center.x)*scale,z=center.z+(edge.z-center.z)*scale,h=ground(x,z);
    box=[Math.min(box[0],x),Math.min(box[1],z),Math.max(box[2],x),Math.max(box[3],z)];
    return [x,inner?Math.min(edge.y-.30,h+Math.max(0,edge.y-.30-h)*level)-.012:h-.025,z];
   });
   if(prior)for(let k=0;k<curr.length-1;k++)for(const p of [prior[k],curr[k],prior[k+1],curr[k],curr[k+1],prior[k+1]])positions.push(...p);
   prior=curr;
  }
  boxes.push(box);
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.computeVertexNormals();
 const material=new THREE.MeshStandardMaterial({color:0x706453,roughness:.98,side:THREE.DoubleSide});
 const mesh=new THREE.Mesh(geo,material);mesh.receiveShadow=true;scene.add(mesh);mesh.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),origin=new THREE.Vector3();
 const hit=(x,y,z)=>{
  if(!boxes.some(([minX,minZ,maxX,maxZ])=>x>=minX&&x<=maxX&&z>=minZ&&z<=maxZ))return null;
  ray.set(origin.set(x,y+20,z),down);return ray.intersectObject(mesh,false)[0]?.point.y??null;
 };
 return {hit,mesh,triangles:positions.length/9};
}
