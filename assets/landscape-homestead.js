/** A small farmstead, one textured geometry / material per batch. A gabled house,
 * attached timber byre, brick chimney and a short post-and-rail yard fence.
 * The footprint stays within the 9.1m planning radius including the eaves. */
export function farmsteadModel(THREE,canvas2d){
 const [canvas,c]=canvas2d(512,512);const fill=(col,x,y,w,h)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
 const random=(x,y)=>{const a=Math.sin(x*12.442+y*78.3)*43758.54;return a-Math.floor(a);};
 for(const [x,y,base] of [[0,0,'#a56550'],[256,0,'#a56b53']]){
  fill('#baa493',x,y,256,256);
  for(let j=0;j<57;j++)for(let i=-1;i<23;i++){
   const k=random(i,j), r=137+Math.round(k*32), g=76+Math.round(k*25), b=57+Math.round(k*22);
   fill('rgb('+r+','+g+','+b+')',x+i*13+(j%2)*6,y+j*4.5,12,3.8);
  }
  fill('#9c9782',x,226,256,30);fill('#c0af91',x,224,256,2);
 }
 function windowAt(x,y,w,h){
  fill('#766155',x-3,y-3,w+6,h+8);fill('#dbcea9',x-2,y-2,w+4,h+4);fill('#354950',x,y,w,h);
  fill('#72817b',x+2,y+2,w-4,h*.36);fill('#696b5b',x+2,y+h*.70,w-4,h*.27);
  fill('#d2c49f',x+w*.48,y,2,h);fill('#d2c49f',x,y+h*.48,w,2);fill('#b7ab8f',x-4,y+h+1,w+8,4);
 }
 windowAt(22,99,36,65);windowAt(91,99,36,65);windowAt(194,99,36,65);
 fill('#d1bd94',145,97,32,132);fill('#34483f',148,101,26,125);fill('#698075',151,106,20,20);fill('#b29869',168,160,1.8,4);
 windowAt(295,135,39,62);windowAt(411,135,39,62);windowAt(359,47,37,48);
 fill('#976c53',0,256,256,256);
 for(let j=0;j<21;j++)for(let i=-1;i<23;i++){
  const k=random(i+19,j);const x=i*13+(j%2)*5,y=256+j*13;
  fill('rgb('+Math.round(128+k*47)+','+Math.round(73+k*32)+','+Math.round(52+k*24)+')',x,y,13,12);
  fill('#705342',x,y+10,13,2);fill('#ad7e5d',x+2,y,2,10);
 }
 fill('#625b49',256,256,256,256);
 for(let i=0;i<32;i++){const k=random(i,19);fill('rgb('+Math.round(74+k*25)+','+Math.round(73+k*19)+','+Math.round(59+k*14)+')',256+i*8,256,7,256);}
 fill('#454439',317,337,134,175);fill('#75715c',321,342,126,167);
 for(let i=0;i<14;i++)fill('#555242',323+i*9,342,1,166);
 c.lineWidth=7;c.strokeStyle='#a39a78';c.beginPath();c.moveTo(326,347);c.lineTo(382,498);c.moveTo(444,347);c.lineTo(390,498);c.stroke();
 fill('#9a9174',317,333,135,8);
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
 const pos=[],uv=[],inds=[];
 // UV rectangles in top-down atlas coordinates with an inset against mip bleed.
 const tiles={front:[3,3,253,253],gable:[259,3,509,253],roof:[3,259,253,509],shed:[259,259,509,509],brick:[4,4,50,59],end:[427,259,456,321],timber:[264,263,280,333]};
 const face=(pts,tile,texcoords)=>{
  const t=tiles[tile],o=pos.length/3,uvw=texcoords??[[0,0],[1,0],[1,1],[0,1]];
  for(let n=0;n<pts.length;n++){pos.push(...pts[n]);const [u,v]=uvw[n];uv.push((t[0]+u*(t[2]-t[0]))/512,1-(t[3]-v*(t[3]-t[1]))/512);}
  for(let i=1;i<pts.length-1;i++)inds.push(o,o+i,o+i+1);
 };
 function building(x,z,w,d,eave,ridge,house){
  const l=x-w*.5,r=x+w*.5,n=z-d*.5,s=z+d*.5,edge=.18,tag=house?'front':'shed';
  face([[l,0,s],[r,0,s],[r,eave,s],[l,eave,s]],tag);face([[r,0,n],[l,0,n],[l,eave,n],[r,eave,n]],tag);
  for(const [v,sgn] of [[r,1],[l,-1]]){
   const f=sgn===1?s:n, back=sgn===1?n:s;
   face([[v,0,f],[v,0,back],[v,eave,back],[v,eave,f]],house?'gable':'end',[[0,0],[1,0],[1,.65],[0,.65]]);
   face([[v,eave,f],[v,eave,back],[v,ridge,z]],house?'gable':'end',[[0,.65],[1,.65],[.5,1]]);
  }
  face([[l-edge,eave,s+edge],[r+edge,eave,s+edge],[r+edge,ridge,z],[l-edge,ridge,z]],'roof');
  face([[r+edge,eave,n-edge],[l-edge,eave,n-edge],[l-edge,ridge,z],[r+edge,ridge,z]],'roof');
 }
 function block(x,y,z,w,h,d,t){
  const l=x-w/2,r=x+w/2,n=z-d/2,s=z+d/2,a=y,b=y+h;
  face([[l,a,s],[r,a,s],[r,b,s],[l,b,s]],t);face([[r,a,n],[l,a,n],[l,b,n],[r,b,n]],t);
  face([[r,a,s],[r,a,n],[r,b,n],[r,b,s]],t);face([[l,a,n],[l,a,s],[l,b,s],[l,b,n]],t);face([[l,b,s],[r,b,s],[r,b,n],[l,b,n]],t);
 }
 building(-.7,.1,9.3,5.6,3.6,5.75,true);building(4.65,-1.4,3.5,5.0,2.4,3.95,false);
 block(-3.2,4.52,-.65,.63,2.02,.66,'brick');block(-3.2,6.45,-.65,.78,.2,.77,'brick');
 for(const x of [-5.7,-3.15,-.6,1.95])block(x,-.06,5.05,.16,1.18,.16,'timber');
 for(const h of [.46,.91])block(-1.88,h,5.05,7.85,.115,.1,'timber');
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(inds);g.computeVertexNormals();g.computeBoundingSphere();
 return [g,new THREE.MeshStandardMaterial({map:tex,roughness:.93,side:THREE.DoubleSide})];
}
