import {surfaceUV} from './surface-materials.mjs';
import {terrainAppearance} from './terrain-style.mjs';

// SRTM is used for the distant skyline only. IGN and the 100 m context take
// precedence inside their bounds. Heights are EGM96 and never drive the rider.
export async function addVentouxHorizon(T,scene,base,origin,terrainMaterial,nearBounds){
  const url=new URL('horizon/terrain.json',base);
  const response=await fetch(url);
  if(!response.ok)throw Error('Horizonmanifest ontbreekt');
  const m=await response.json(),[west,south,east,north]=m.bounds||[];
  if(m.schema!=='vride.ventoux.context.v1'||m.projection!=='EPSG:2154'||
    m.stepMeters!==200||![west,south,east,north].every(Number.isFinite)||
    m.width!==(east-west)/200+1||m.height!==(north-south)/200+1||
    m.width*m.height>8000000)throw Error('Ongeldig horizonmanifest');
  const data=await fetch(new URL('terrain.u16',url)).then(r=>{
    if(!r.ok)throw Error('Horizondata ontbreekt');return r.arrayBuffer();
  });
  if(data.byteLength!==m.width*m.height*2)throw Error('Ongeldige horizongrootte');
  const view=new DataView(data),w=m.width,h=m.height,step=m.stepMeters;
  const at=(i,j)=>{const v=view.getUint16((j*w+i)*2,true);return v===65535?null:v/10;};
  const material=terrainMaterial.clone(),[nw,ns,ne,nn]=nearBounds;
  const inner=new T.Vector4(nw-origin[0],origin[1]-nn,ne-nw,nn-ns);
  material.onBeforeCompile=shader=>{
    terrainMaterial.onBeforeCompile(shader);
    shader.uniforms.uInnerBounds={value:inner};
    shader.fragmentShader='uniform vec4 uInnerBounds;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 inner=vLandWorld.xz-uInnerBounds.xy;
      if(all(greaterThanEqual(inner,vec2(0.))) && all(lessThanEqual(inner,uInnerBounds.zw)))discard;
      #include <map_fragment>
    `);
  };
  material.customProgramCacheKey=()=> 'ventoux-horizon-v1';
  const group=new T.Group(),colour=new T.Color(),soil=new T.Color(0x899160),rock=new T.Color(0xbab8ae);
  const chunk=80,stride=2;
  for(let j0=0;j0<h-1;j0+=chunk)for(let i0=0;i0<w-1;i0+=chunk){
    const ei=Math.min(w-1,i0+chunk),ej=Math.min(h-1,j0+chunk);
    const mx=west+(i0+ei)*step/2,mn=north-(j0+ej)*step/2;
    if(mx-(ei-i0)*step/2>=nw&&mx+(ei-i0)*step/2<=ne&&
       mn-(ej-j0)*step/2>=ns&&mn+(ej-j0)*step/2<=nn)continue;
    const nx=Math.ceil((ei-i0)/stride)+1,nz=Math.ceil((ej-j0)/stride)+1;
    const pos=[],norm=[],colors=[],weights=[],indices=[];
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
      const c=Math.min(ei,i0+i*stride),r=Math.min(ej,j0+j*stride),y=at(c,r);
      const x=west+c*step-origin[0],z=origin[1]-north+r*step;
      const dx=((at(Math.min(w-1,c+1),r)??y??0)-(at(Math.max(0,c-1),r)??y??0))/(2*step);
      const dz=((at(c,Math.min(h-1,r+1))??y??0)-(at(c,Math.max(0,r-1))??y??0))/(2*step);
      const a=terrainAppearance(x,z,y??0,Math.hypot(dx,dz),null);
      colour.copy(soil).lerp(rock,a.rock).multiplyScalar(a.brightness);
      // Approximate curvature beyond the locally flat context.
      const d=Math.max(0,Math.hypot(x-8500,z+2500)-35000);
      pos.push(x,(y??0)-d*d/12742000,z);
      const l=Math.hypot(dx,1,dz);norm.push(-dx/l,1/l,-dz/l);
      colors.push(colour.r,colour.g,colour.b);weights.push(a.rock);
      const nc=Math.min(ei,c+stride),nr=Math.min(ej,r+stride);
      if(i<nx-1&&j<nz-1&&[y,at(nc,r),at(c,nr),at(nc,nr)].every(v=>v!==null)){
        const k=j*nx+i;indices.push(k,k+nx,k+1,k+1,k+nx,k+nx+1);
      }
    }
    if(!indices.length)continue;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('terrainRock',new T.Float32BufferAttribute(weights,1));g.setIndex(indices);
    surfaceUV(T,g,'ground',32);group.add(new T.Mesh(g,material));
  }
  scene.add(group);
}
