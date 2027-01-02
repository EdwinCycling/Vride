import {buildBridgeMasonryPixels,bridgeMasonryTile} from './bridge-masonry.mjs';
import {createSharedDryStoneMaterial,isDryStoneScanKey} from '../dry-stone-material.mjs';
import * as T from '../../vendor/three/0.160.0/build/three.module.js';
export {T};
export const V=(...a)=>new T.Vector3(...a),pi=Math.PI,iron=0x302e29,ash=0xc4b59b,roof=0x605e58,wood=0x866446,ivory=0xffefcb,brass=0xc7a158;
export function random(key){
 let h=2166136261;
 for(const c of String(key))h=Math.imul(h^c.charCodeAt(0),16777619);
 return ()=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return h/4294967296};
}
// A single 512px tile per finish, created locally once. Physical UVs in metres.
function tile(kind){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const ctx=canvas.getContext('2d'),r=random(kind);
 const fill=(x,y,w,h,t)=>{ctx.fillStyle='rgb('+t+','+t+','+t+')';ctx.fillRect(x,y,w,h)};
 fill(0,0,512,512,kind==='stone'?119:91);
 if(kind==='grit'){
   fill(0,0,512,512,219);
   for(let j=0;j<28000;j++)fill(r()*512,r()*512,1+r()*5,1+r()*3,137+r()*118);
 }else if(kind==='grain'){
   fill(0,0,512,512,207);
   for(let j=0;j<620;j++){
     const x=r()*512,y=r()*512;
     ctx.strokeStyle='rgba(62,43,26,'+(.03+r()*.24)+')';
     ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+7*r()-3,y+42,x,y+130*r());ctx.stroke();
   }
   for(let x=0;x<512;x+=64){fill(x,0,2,512,80);fill(x+2,0,1,512,239)}
 }else{
   // Join the last block of each course to its wrapped end at x=0.
   const slate=kind==='slate',pave=kind==='setts';
   const courses=slate?[44,41,38,35,33,32,31,30,30,30,29,29,28,28,27,27]:pave?Array(16).fill(32):
     [32,43,28,34,27,46,29,31,37,29,42,30,38,39,27];
   let y=0;
   for(const h of courses){
     const count=slate?9:pave?10:6+Math.floor(r()*3),start=-Math.floor(r()*61);
     let x=start;
     for(let j=1;j<=count;j++){
       const end=start+Math.round(512*j/count+(j===count?0:(r()-.5)*36)),w=end-x;
       const t=slate?149+r()*83:146+r()*98;
       const cut=slate?1:2+r()*5,skew=(r()-.5)*3;
       for(const left of x<0?[x,x+512]:[x]){
         ctx.save();ctx.translate(left,y);
         ctx.beginPath();ctx.moveTo(1,cut);ctx.lineTo(cut,1);ctx.lineTo(w*.65,1.3+skew);
         ctx.lineTo(w-2,1);ctx.lineTo(w-1,h-cut);ctx.lineTo(w-cut,h-1);
         ctx.lineTo(w*.38,h-1+skew);ctx.lineTo(1,h-2);ctx.closePath();
         const grad=ctx.createLinearGradient(0,0,0,h);
         for(const [p,v] of [[0,t-52],[.15,t-17],[.8,t],[.91,t+24],[1,t-45]])grad.addColorStop(p,'rgb('+v+','+v+','+v+')');
         ctx.fillStyle=grad;ctx.fill();ctx.restore();
       }
       x=end;
     }
     y+=h;
   }
 }
 const pixels=ctx.getImageData(0,0,512,512),d=pixels.data;
 for(let j=0;j<d.length;j+=4){
   const x=j/4%512,y=Math.floor(j/2048);
   const tau=2*pi/512;
   const stain=Math.sin(tau*(3*x+2*y))+Math.cos(tau*(5*y-x))+Math.sin(tau*(11*x-6*y));
   const fleck=Math.sin(tau*(21*x+13*y)+stain*3);
   const v=d[j]+(r()-.5)*43+stain*9+fleck*8;
   const moss=Math.max(0,stain+fleck-1.6);
   d[j]=v-moss*18;d[j+1]=v-moss*5;d[j+2]=v-moss*29;
 }
 ctx.putImageData(pixels,0,0);
 const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;return map;
}
export function workshop({dryStoneMaps=null}={}){
 const mats=new Map(),assets=new Set(),labels=new Map(),shapes=new Map();
 function material(k){
   if(!mats.has(k)){
     const m=isDryStoneScanKey(k)?createSharedDryStoneMaterial(T,dryStoneMaps,k==='dry-stone-scan-shade'?'shade-v1':'standard'):new T.MeshStandardMaterial({vertexColors:true,roughness:k==='glass'?.21:k==='metal'?.44:.92,metalness:k==='metal'?.52:.02});
     if(k==='bridge-masonry'){
       const configure=(t,colorSpace)=>{t.colorSpace=colorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;return t};
       if(typeof document!=='undefined'){
         // The offline bake avoids ~0.6s synchronous procedural work on route entry.
         m.color.setHex(0x8c8375);
         const loader=new T.TextureLoader();
         m.map=configure(loader.load(new URL('./bridge-masonry-color.webp',import.meta.url).href,()=>m.color.setHex(0xffffff)),T.SRGBColorSpace);
         m.bumpMap=configure(loader.load(new URL('./bridge-masonry-relief.webp',import.meta.url).href),T.NoColorSpace);
       }else{
         const {color,relief,size}=buildBridgeMasonryPixels();
         const texture=(bytes,colorSpace)=>{const t=configure(new T.DataTexture(bytes,size,size),colorSpace);t.needsUpdate=true;return t};
         m.map=texture(color,T.SRGBColorSpace);m.bumpMap=texture(relief,T.NoColorSpace);
       }
       m.bumpScale=.021;
     }
     if(typeof document!=='undefined'&&['stone','slate','grain','setts','grit'].includes(k)){
       m.map=tile(k);m.bumpMap=m.map;m.bumpScale=k==='grain'?.003:.028;
     }
     if(k==='leaf'&&typeof document!=='undefined'){
       m.map=new T.TextureLoader().load(new URL('../../near-tree-broadleaf-spray.png',import.meta.url).href);
       m.map.colorSpace=T.SRGBColorSpace;m.alphaTest=.42;m.side=T.DoubleSide;
     }
     mats.set(k,m);
   }
   return mats.get(k);
 }
 function shape(key,create){if(!shapes.has(key))shapes.set(key,create());return shapes.get(key)}
 const cube=shape('cube',()=>new T.BoxGeometry()),up=V(0,1,0);
 function build(root,r,far){
   const groups=new Map();
   function put(g,c,p,s,q,k='plain'){
     if(far&&k!=='bridge-masonry'&&!isDryStoneScanKey(k))k='plain';
     if(!groups.has(k))groups.set(k,{xyz:[],rgb:[],norm:[],uv:[],idx:[]});
     const {xyz,rgb,norm,uv,idx}=groups.get(k),start=xyz.length/3,mat=new T.Matrix4().compose(V(...p),q||new T.Quaternion(),V(...s)),nm=new T.Matrix3().getNormalMatrix(mat);
     const v=V(),n=V(),col=new T.Color(c),a=g.attributes;
     for(let j=0;j<a.position.count;j++){
       v.fromBufferAttribute(a.position,j).applyMatrix4(mat).toArray(xyz,xyz.length);
       n.fromBufferAttribute(a.normal,j).applyNormalMatrix(nm).toArray(norm,norm.length);
       // Darken only the foot of the wall and the lower portion of each pane.
       const fade=k==='stone'&&p[1]>1&&s[1]>2&&s[0]>2 ? (a.position.getY(j)<0?.69:1.04)
         :k==='glass' ? (a.position.getY(j)<0?.55:1.27):1;
       if(a.color)rgb.push(col.r*a.color.getX(j),col.g*a.color.getY(j),col.b*a.color.getZ(j));
       else rgb.push(col.r*fade,col.g*fade,col.b*fade);
       const side=Math.abs(n.x)>.7,top=Math.abs(n.y)>.68;
       const u=side?v.z:v.x,w=top?v.z:v.y,scale=k==='grain'||k==='grit'?1:k==='setts'?2.2:k==='bridge-masonry'?bridgeMasonryTile.metres:3.2;
       if(k==='leaf'||isDryStoneScanKey(k))uv.push(a.uv.getX(j),a.uv.getY(j));else if(k==='grain'&&s[0]>s[1])uv.push(w,u);else uv.push(u/scale,(k==='slate'?Math.abs(v.z):w)/scale);
     }
     for(let j=0;j<(g.index?.count??a.position.count);j++)idx.push(start+(g.index?g.index.getX(j):j));
   }
   const rot=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'));
   const box=(c,x,y,z,w,h,d,k,a=0,b=0,t=0)=>put(cube,c,[x,y,z],[w,h,d],rot(a,b,t),k);
   const ball=(c,x,y,z,w,h=w,d=w,k='plain',a=0,b=0,t=0)=>put(shape(far?'lo':Math.max(w,h,d)<.055?'small':'ball',
     ()=>far?new T.IcosahedronGeometry(1):Math.max(w,h,d)<.055?new T.SphereGeometry(1,7,5):new T.SphereGeometry(1,10,7)),c,[x,y,z],[w,h,d],rot(a,b,t),k);
   const rock=(c,x,y,z,w,h,d,b=0)=>put(shape('rock',()=>new T.DodecahedronGeometry(1)),c,[x,y,z],[w,h,d],rot(0,b));
   function rod(c,a,b,radius,k='plain',n=8,end=radius){
     if(far)n=Math.min(6,n);
     const p=V(...a),v=V(...b).sub(p),len=v.length(),ratio=end/radius;
     if(!len)return;
     put(shape('rod'+n+'/'+ratio,()=>new T.CylinderGeometry(ratio,1,1,n)),c,p.addScaledVector(v,.5).toArray(),[radius,len,radius],new T.Quaternion().setFromUnitVectors(up,v.normalize()),k);
   }
   function hoop(c,x,y,z,radius,thick,axis='z',arc=2*pi){
     put(shape('ring'+far+'/'+arc+'/'+thick/radius,()=>new T.TorusGeometry(1,thick/radius,far?4:6,far?12:24,arc)),c,[x,y,z],[radius,radius,radius],rot(axis==='y'?pi/2:0,axis==='x'?pi/2:0,0),'metal');
   }
   function label(text,x,y,z,w,h,bg,fg=ivory,yaw=0){
     if(far)return;
     const key=[text,w,h,bg,fg].join('|');
     if(!labels.has(key)){
       let map=null;
       if(typeof document!=='undefined'){
         const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=Math.round(Math.min(1024,1024*h/w));
         const ctx=canvas.getContext('2d'),H=canvas.height;
         ctx.fillStyle=new T.Color(bg).getStyle();ctx.fillRect(0,0,1024,H);
         ctx.strokeStyle=ctx.fillStyle=new T.Color(fg).getStyle();ctx.lineWidth=3;ctx.strokeRect(10,7,1004,H-14);
         ctx.textAlign='center';ctx.textBaseline='middle';
         const rows=text.split('|');
         rows.forEach((s,j)=>{ctx.font='bold '+Math.floor(H*.74/rows.length)+'px Georgia, serif';ctx.fillText(s,512,H*(j+.53)/rows.length,951)});
         map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
       }
       const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,color:map?0xffffff:bg}));
       labels.set(key,mesh);
     }
     const mesh=labels.get(key).clone();mesh.position.set(x,y,z);mesh.rotation.y=yaw;root.add(mesh);
   }
   function finish(){
     for(const [k,b] of groups){
       const g=new T.BufferGeometry();
       for(const [name,arr,size] of [['position',b.xyz,3],['normal',b.norm,3],['color',b.rgb,3],['uv',b.uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(arr,size));
       g.setIndex(b.idx);assets.add(g);
       const mesh=new T.Mesh(g,material(k));mesh.name=k;mesh.castShadow=!far;mesh.receiveShadow=true;mesh.userData.sharedGeometry=true;root.add(mesh);
     }
     groups.clear();return root;
   }
   function pivot(name,x,y,z,draw){
     const g=new T.Group();g.name=name;g.position.set(x,y,z);root.add(g);const part=build(g,r,far);draw(part);part.finish();return g;
   }
   return {T,box,ball,rock,rod,hoop,label,put,rot,pivot,finish,far,r};
 }
 return {build,surfaceGrain:()=>material('grit').map,release(g){if(assets.delete(g))g.dispose()},dispose(){
   for(const g of [...assets,...shapes.values()])g.dispose();
   for(const [k,m] of mats){if(!isDryStoneScanKey(k)){m.map?.dispose();if(m.bumpMap&&m.bumpMap!==m.map)m.bumpMap.dispose();}m.dispose()}dryStoneMaps?.dispose();
   for(const o of labels.values()){o.geometry.dispose();o.material.map?.dispose();o.material.dispose()}
   assets.clear();labels.clear();mats.clear();shapes.clear();
 }};
}
