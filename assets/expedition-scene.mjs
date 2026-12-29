import {coralBermStyle,installCoralBermTexture} from './coral-berm.mjs?v=1';
import {installExpeditionSurface} from './expedition-surface.mjs?v=1';
import {expeditionGroundOffset,createForestFloor} from './expedition-floor.mjs?v=2';
import {createReef} from './reef-scene.mjs?v=4';
import {createJungle} from './jungle-scene.mjs?v=5';
import {createFjord,fjordRimY} from './fjord-scene.mjs?v=7';

const factories={'coral-passage':createReef,'emerald-canopy':createJungle,'fjord-frost':createFjord};
export function expeditionRoad(T,id){
 const jungle=id==='emerald-canopy',sea=id==='coral-passage';
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=1024;
 const ctx=canvas.getContext('2d'),img=ctx.createImageData(512,1024);
 let seed=42;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let y=0;y<1024;y++)for(let x=0;x<512;x++){
   const d=Math.abs(x/512-.5),j=4*(y*512+x);
   const wave=Math.sin(y*Math.PI/128)*.016+Math.cos(y*Math.PI/32)*.006;
   const green=d+wave+.075*rnd()>.317||d<.034+.015*Math.sin(y*Math.PI/64)+.03*rnd();
   const base=jungle?(green?[83,94,46]:[131,102,72]):sea?[58,70,75]:[87,90,93];
   const lum=.76+rnd()*.44+(jungle&&Math.abs(d-.136-wave)<.062 ? .14 : 0);
   for(let k=0;k<3;k++)img.data[j+k]=base[k]*lum;
   img.data[j+3]=255;
 }
 ctx.putImageData(img,0,0);
 if(sea){
   for(const x of [6,503]){
     ctx.fillStyle='#82d5d9';ctx.fillRect(x,0,3,1024);
     ctx.fillStyle='#4b909a';ctx.fillRect(x-2,0,2,1024);
   }
   ctx.fillStyle='#829398';
   for(let y=20;y<1024;y+=256)ctx.fillRect(254,y,3,84);
 }
 if(jungle)for(let i=0;i<2200;i++){
   ctx.fillStyle=rnd()>.5?'#332b1f55':'#f0d7a650';
   ctx.beginPath();ctx.ellipse(512*rnd(),1024*rnd(),.5+2*rnd(),.6+1.6*rnd(),6*rnd(),0,Math.PI*2);ctx.fill();
 }
 const map=new T.CanvasTexture(canvas);map.wrapT=map.wrapS=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return installExpeditionSurface(T,new T.MeshStandardMaterial({map,envMapIntensity:sea ? .09 : .52,roughness:.88,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}),id,'road');
}

export function groundRibbon(T,sample,id,coralBerm=false,groundFoot){
 const coords=[],idx=[],colors=[],bermWeights=[],color=new T.Color(),bermColor=new T.Color(),outerColor=new T.Color(),sea=id==='coral-passage',snow=id==='fjord-frost';
 const across=sea?[-6,-3.6,3.6,6]:[-52,-46,-40,-32,-24,-16,-10,-6,-4,4,6,10,16,24,32,40,46,52];
 for(let i=0;i<=2500;i++){
   const m=4*i,p=sample(m);
   for(const [k,d] of across.entries()){
     const j=coords.length/3,outer=Math.abs(d);
     const x=p.x-d*p.tz,z=p.z+d*p.tx,y=p.y+expeditionGroundOffset(d,m,id);
     const u=Math.max(0,Math.min(1,(outer-40)/12));
     coords.push(x,snow?fjordRimY(y,x,z,groundFoot,u*u*(3-2*u)):y,z);
     color.setHex(snow?0xe7f1ff:sea?0x45535b:0x405e25);
     if(sea&&coralBerm){const style=coralBermStyle(d,m);bermColor.setHex(style.innerColor).lerp(outerColor.setHex(style.outerColor),style.outer);color.lerp(bermColor,style.weight);bermWeights.push(style.weight);}
     color.multiplyScalar(.92+.06*Math.sin(m*.13+k)+.07*Math.sin(m*.042));
     colors.push(color.r,color.g,color.b);
     if(i&&k)idx.push(j-across.length-1,j-1,j,j-across.length-1,j,j-across.length);
   }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();
 const mat=installExpeditionSurface(T,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:1}),id,'ground');
 if(sea&&coralBerm){geo.setAttribute('aCoralBermWeight',new T.Float32BufferAttribute(bermWeights,1));installCoralBermTexture(T,mat);}
 const mesh=new T.Mesh(geo,mat);
 mesh.receiveShadow=true;return mesh;
}

// Sample the exact rendered ribbon triangles, not the road elevation. Forest
// roots cannot assume the outer sloping/ending ribbon is level with the road.
export function expeditionRibbonGround(geometry,cell=24){
 const p=geometry.attributes.position.array,ix=geometry.index.array,bins=new Map(),key=(x,z)=>x+':'+z;
 for(let t=0;t<ix.length;t+=3){const a=ix[t]*3,b=ix[t+1]*3,c=ix[t+2]*3;
  const x0=Math.floor(Math.min(p[a],p[b],p[c])/cell),x1=Math.floor(Math.max(p[a],p[b],p[c])/cell),z0=Math.floor(Math.min(p[a+2],p[b+2],p[c+2])/cell),z1=Math.floor(Math.max(p[a+2],p[b+2],p[c+2])/cell);
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const k=key(x,z);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(t);}
 }
 return (x,z)=>{let y;for(const t of bins.get(key(Math.floor(x/cell),Math.floor(z/cell)))??[]){const a=ix[t]*3,b=ix[t+1]*3,c=ix[t+2]*3,dx=x-p[a],dz=z-p[a+2],ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vz=p[c+2]-p[a+2],det=ux*vz-uz*vx;if(Math.abs(det)<1e-8)continue;const u=(dx*vz-dz*vx)/det,v=(ux*dz-uz*dx)/det;if(u<0||v<0||u+v>1)continue;const h=p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]);if(Number.isFinite(h))y=y===undefined?h:Math.max(y,h);}return y;};
}

export function mountExpedition(T,scene,id,surface,renderer,{coralBerm=false,coralBathymetry=null,groundFoot}={}){
 const root=new T.Group();root.name=id;scene.add(root);
 const sample=s=>surface.sample({id,ratio:((s%10000+10000)%10000)/10000,direction:1},0,{});
 const ownedGround=groundRibbon(T,sample,id,coralBerm,groundFoot);root.add(ownedGround);
 const groundAt=id==='emerald-canopy'?expeditionRibbonGround(ownedGround.geometry):undefined;
 const accessSample=ratio=>surface.sample({id:id+'-access',ratio,direction:1},0,{});
 const layer=factories[id](T,root,sample,renderer,accessSample,groundAt,id==='fjord-frost'?groundFoot:id==='coral-passage'?coralBathymetry:undefined);
 const floor=id==='emerald-canopy'?createForestFloor(T,root,sample):null;
 return (ref,time,detail)=>{
   const here=ref?.id===id,m=here?ref.ratio*10000:0;
   layer.update(m,time,detail);floor?.update(m,detail);
   return here&&id==='coral-passage'&&m>=850&&m<=9100;
 };
}
