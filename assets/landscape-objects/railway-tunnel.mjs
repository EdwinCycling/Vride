// Reusable metre-gauge tunnel section, oriented along the local X axis.
export function createRailwayTunnelKit(T){
  const section=[[-3.0,-.6],[-3.0,2.4]];
  for(let i=1;i<=16;i++){
    const a=Math.PI-i*Math.PI/16;
    section.push([3*Math.cos(a),2.4+3.4*Math.sin(a)]);
  }
  section.push([3,-.6]);
  const vertices=[],indices=[],uv=[];
  section.forEach(([z,y],i)=>{
    vertices.push(-.5,y,z,.5,y,z);uv.push(0,i/section.length,2,i/section.length);
  });
  for(let i=0;i<section.length-1;i++){
    const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);
  }
  const shell=new T.BufferGeometry();
  shell.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  shell.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  shell.setIndex(indices);shell.computeVertexNormals();
  const n=128,grain=new Uint8Array(n*n*4);
  let seed=81253;
  for(let i=0;i<n*n;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const v=150+(seed>>>26)+Math.round(13*Math.sin((i%n)*.43+Math.floor(i/n)*.11));
    grain.set([v,v,v,255],i*4);
  }
  const texture=new T.DataTexture(grain,n,n,T.RGBAFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipMapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  const stone=new T.MeshStandardMaterial({color:0x746e64,map:texture,roughness:1,side:T.DoubleSide});
  const floor=new T.MeshStandardMaterial({color:0x49453d,map:texture,roughness:1});
  const light=new T.MeshBasicMaterial({color:0xffe6ad});
  const lamp=new T.BoxGeometry(1,1,1);
  return {shell,stone,floor,light,lamp};
}
