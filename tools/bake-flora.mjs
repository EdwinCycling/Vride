import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {floraLibrary} from '../assets/flora-library.mjs';

// Offline browser bake. Serve /understory.bin from the generator's private output.
export async function renderPlants(){
 const load=async path=>(await fetch(path)).arrayBuffer();
 const trees=floraLibrary(T,await load('/assets/flora-trees.bin'));
 const plants=floraLibrary(T,await load('/understory.bin'),14);
 const texture=async file=>{const t=await new T.TextureLoader().loadAsync('/assets/'+file);t.colorSpace=T.SRGBColorSpace;return t};
 const [pine,broad,bark]=await Promise.all(['near-tree-pine-spray.png','near-tree-broadleaf-spray.png','verge-bark.jpg'].map(texture));
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(512,512);
 const canvas=(w,h)=>{const a=document.createElement('canvas');a.width=w;a.height=h;return a.getContext('2d')};
 const sheet=canvas(1500,1500),shrubs=canvas(1536,2048),grass=canvas(1152,768);
 sheet.fillStyle='#e8eee8';sheet.fillRect(0,0,1500,1500);
 const names=['Fijnspar','Grove den','Lariks','Zilverspar','Ceder','Cipres','Eik','Berk','Populier','Wilg','Beuk','Esdoorn','Els','Es','Paardenkastanje','Plataan','Meidoorn','Jeneverbes','Hazelaar','Vlier','Brem','Kornoelje','Sleedoorn','Rododendron','Bergden','Zwenkgras','Raaigras','Helmgras','Ruwe smele','Kropaar'];
 for(let i=0;i<names.length;i++){
   const m=i<16?trees(i):plants(i-16),g=i>=25;
   const scene=new T.Scene(),size=Math.max(m.width,m.height)*1.03;
   const c=new T.OrthographicCamera(-size/2,size/2,size/2,-size/2,.01,100);
   c.position.set(0,size*.485,42);
   if(!g)scene.add(new T.Mesh(m.trunk,new T.MeshStandardMaterial({map:bark,vertexColors:true,side:T.DoubleSide})));
   const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map:g?null:i<6||i===17||i===24?pine:broad,alphaTest:.33});
   if(g)mat.color.setScalar(.38);
   scene.add(new T.Mesh(m.crown,mat));
   const sun=new T.DirectionalLight(0xfff3d9,2.4);sun.position.set(-5,8,4);
   scene.add(sun,new T.HemisphereLight(0xe4f3ff,0xb7ae97,2));
   renderer.render(scene,c);
   const img=renderer.domElement,x=i%6*250,y=Math.floor(i/6)*300;
   sheet.drawImage(img,x+5,y+5,240,240);
   sheet.fillStyle='#163a33';sheet.font='600 19px Segoe UI';sheet.textAlign='center';sheet.fillText(names[i],x+125,y+269);
   if(i>=16&&i<25)shrubs.drawImage(img,(i-16)%3*512,Math.floor((i-16)/3)*512,512,512);
   if(g)grass.drawImage(img,(i-25)%3*384,Math.floor((i-25)/3)*384,384,384);
 }
 for(let i=0;i<3;i++){
   const plant=new Image();plant.src='/assets/verge-'+(i===1?'scrub':'shrub')+'.webp';await plant.decode();
   shrubs.drawImage(plant,i*512,1536,512,512);
 }
 const photo=new Image();photo.src='/assets/verge-grass.webp';await photo.decode();grass.drawImage(photo,0,134,512,378,768,384,384,384);
 return [sheet,shrubs,grass].map(ctx=>ctx.canvas.toDataURL('image/webp',.94).split(',')[1]);
}
