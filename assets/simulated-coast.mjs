// A representative sea connected to the western edge of the coastal DEM.
// Inland lowlands remain dry unless connected at sea level.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function planSimulatedSea(heights,width,step){
 const count=heights.length,wet=new Uint8Array(count),queue=new Int32Array(count);
 let head=0,tail=0;
 const visit=i=>{if(!wet[i]&&heights[i]<=.05){wet[i]=1;queue[tail++]=i;}};
 for(let z=0;z<width;z++)visit(z*width);
 const neighbors=(i,fn)=>{const x=i%width,z=Math.floor(i/width);if(x)fn(i-1);if(x+1<width)fn(i+1);if(z)fn(i-width);if(z+1<width)fn(i+width);};
 while(head<tail)neighbors(queue[head++],visit);
 function distances(seedWet){
  const d=new Float32Array(count).fill(Infinity);head=0;tail=0;
  for(let i=0;i<count;i++)if(Boolean(wet[i])===seedWet){d[i]=0;queue[tail++]=i;}
  while(head<tail){const i=queue[head++];neighbors(i,j=>{if(d[j]===Infinity){d[j]=d[i]+step;queue[tail++]=j;}});}
  return d;
 }
 const toLand=distances(false),toSea=distances(true),sand=new Float32Array(count);
 for(let i=0;i<count;i++)sand[i]=(1-smooth(15,155,toSea[i]))*(1-smooth(2,7,heights[i]));
 return {wet,toLand,sand,width,step};
}
export function mountSimulatedSea(THREE,scene,plan,{x0,z0,patchWater}){
 const {wet,toLand,width,step}=plan,n=width*width;
 const pos=new Float32Array(n*3),shore=new Float32Array(n),ocean=new Float32Array(n).fill(1),indices=[];
 for(let z=0;z<width;z++)for(let x=0;x<width;x++){
  const i=z*width+x;pos.set([x0+x*step,.045,z0+z*step],i*3);shore[i]=Number.isFinite(toLand[i])?toLand[i]:1000;
  if(x+1>=width||z+1>=width)continue;
  const b=i+width,c=b+1,d=i+1;
  if(wet[i]||wet[b]||wet[c]||wet[d])indices.push(i,b,d,b,c,d);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
 g.setAttribute('aShoreDist',new THREE.BufferAttribute(shore,1));g.setAttribute('aOcean',new THREE.BufferAttribute(ocean,1));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
 const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.65,side:THREE.DoubleSide});
 material.onBeforeCompile=patchWater;
 const water=new THREE.Mesh(g,material);water.name='Virtual coastal sea';water.receiveShadow=true;scene.add(water);return water;
}
