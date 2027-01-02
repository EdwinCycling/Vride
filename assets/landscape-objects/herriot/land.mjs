import {T,V,iron,ivory,brass,ash,roof,wood,pi} from './workshop.mjs';
import {dryStonePhase,dryStoneSurfaceAt} from '../dry-stone-material.mjs';
const palette=[0x938a76,0xb0a792,0x897f6b,0xb6b29f,0x807d70,0xa19886];
export function wallPath(b,points,high=false,{dryStone=false,dryStoneProfile="standard",seed=0}={}){
 const {r,put,box,rock,far}=b,scan=far&&dryStone,phase=scan?dryStonePhase(seed):null;
 if(points.length<2||points.some(p=>p.length!==3||!p.every(Number.isFinite)))throw Error('Wall samples');
 const path=points.map(p=>V(...p)),dist=[0],sides=[];
 for(let j=1;j<path.length;j++){
   const d=path[j].clone().sub(path[j-1]),l=Math.hypot(d.x,d.z);
   if(l<.05||Math.abs(d.y)/l>.6)throw RangeError('Resample wall');
   dist.push(dist.at(-1)+l);sides.push(V(-d.z/l,0,d.x/l));
 }
 const joins=path.map((_,j)=>{
   if(!j)return sides[0];if(j===path.length-1)return sides.at(-1);
   const v=sides[j].clone().add(sides[j-1]).normalize(),dot=v.dot(sides[j]);
   if(dot<.7)throw Error('Split wall at corner post');return v.divideScalar(dot);
 });
 let segment=0;
 function sample(s){
   while(segment>0&&dist[segment]>s)segment--;
   while(segment<dist.length-2&&dist[segment+1]<s)segment++;
   const t=(s-dist[segment])/(dist[segment+1]-dist[segment]);
   return [path[segment].clone().lerp(path[segment+1],t),joins[segment].clone().lerp(joins[segment+1],t)];
 }
 const length=dist.at(-1),height=high?1.34:.86;
 const cube=new T.BoxGeometry(),src=cube.attributes.position.array.slice(),a=cube.attributes.position,sourceNormals=scan?cube.attributes.normal.array.slice():null;
 if(scan)cube.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(a.count*3),3));
 function course(y,h,depth,min,span,cap=false,core=false){
   let s=0;
   while(s<length-.0001){
     let end=Math.min(length,s+min+r()*span);
     if(length-end<min*.55)end=length;
     const [lo,ln]=sample(s),[hi,hn]=sample(end),d=depth*(.93+.13*r()),rise=cap?h*(.76+r()*.47):h;
     if(!far&&!core){
       const face=[],corners=[],w=end-s,clip=Math.min(.076,w*.21);
       const slope=(r()-.5)*.043, edge=(r()-.5)*(cap?.083:.034);
       const poly=[[0,clip],[clip*.65,0],[w-clip,0],[w,clip*.51],[w,rise-clip],[w-clip*.6,rise],[clip,rise],[0,rise-clip*.59]];
       for(const side of [-1,1])for(const [x,dy] of poly){
         const t=x/w,p=lo.clone().lerp(hi,t),n=ln.clone().lerp(hn,t);
         p.addScaledVector(n,side*(d*.5+r()*.041-.019));
         p.y+=Math.max(0,y+dy+slope*(t-.5)+edge*(dy/rise)+(r()-.5)*.024);
         corners.push(p);
       }
       function tri(a,b,c){for(const k of [a,b,c])face.push(...corners[k].toArray())}
       for(let j=0;j<8;j++){
         const k=(j+1)%8;tri(j,k,k+8);tri(j,k+8,j+8);
         if(j>0&&j<7){tri(0,k,j);tri(8,j+8,k+8)}
       }
       const g=new T.BufferGeometry();
       g.setAttribute('position',new T.Float32BufferAttribute(face,3));g.computeVertexNormals();
       put(g,palette[Math.floor(r()*6)],[0,0,0],[1,1,1],undefined,'grit');g.dispose();
       s=end;continue;
     }
     for(let j=0;j<a.count;j++){
       const right=src[j*3]>0,side=src[j*3+2],top=src[j*3+1]>0;
       const v=(right?hi:lo).clone().addScaledVector(right?hn:ln,side*d*(top?.948:1));
       a.setXYZ(j,v.x,v.y+y+(top?rise:0),v.z);
       if(scan){const face=Math.abs(sourceNormals[j*3+1])>.8?'top':Math.abs(sourceNormals[j*3])>.8?'end':'side',q=dryStoneSurfaceAt(right?end:s,side*d*(top?.948:1),y+(top?rise:0),face,phase);cube.attributes.uv.setXY(j,...q.uv);cube.attributes.color.setXYZ(j,q.tone,q.tone,q.tone);}
     }
     cube.computeVertexNormals();
     const originalColor=core?0x4c4941:palette[Math.floor(r()*6)];
     put(cube,scan?0xffffff:originalColor,[0,0,0],[1,1,1],undefined,scan?(dryStoneProfile==='shade-v1'?'dry-stone-scan-shade':'dry-stone-scan'):'plain');
     if(!far&&core&&r()<.38){
       const p=lo.clone().lerp(hi,.47).addScaledVector(ln,d*.54);
       rock(r()<.5?0x74713c:0x9e9c69,p.x,p.y+y+.08,p.z,.103,.057,.086);
     }
     s=end;
   }
 }
 if(!far)course(0,height,.39,.39,.36,false,true);
 const n=far?1:high?7:5;
 for(let j=0;j<n;j++)course(j*height/n,height/n,.56-j/n*.19,far?1:.169,far?.22:.309);
 course(height,.25,.41,far?.77:.091,far?.32:.124,true);cube.dispose();
}
export function landscape(b,id,i){
 const {T,box,rod,rock,put,rot,r,far}=b;
 if(id.startsWith('wall')){
   const curve=id==='wallCurve';
   wallPath(b,curve?Array.from({length:9},(_,j)=>[j-4,0,1.3*Math.cos((j-4)*.39)]):[[-4,0,0],[4,0,0]],id==='wallHigh');
   if(id==='wallT')wallPath(b,[[0,0,.2],[0,0,4]]);
 }else if(id==='gate'||id==='gardenGate'||id==='estateGate'){
   const estate=id==='estateGate',w=estate?5:id==='gate'?3.74:1.55,h=estate?2.36:1.22;
   for(const s of [-1,1]){
     box(ash,s*w/2,h*.57,0,.366,h*1.14,.42,'stone');
     box(ash,s*w/2,h*1.14,0,.48,.123,.52);
     if(estate)rock(ash,s*w/2,h*1.14+.24,0,.207,.207,.207);
     box(estate?iron:wood,s*(w/2-.286),h*.551,0,.113,h*.943,.106,'grain');
     if(!estate)box(wood,0,h*.53,0,w-.53,.084,.085,'grain',0,0,s*Math.atan(.75*h/(w-.53)));
   }
   for(let j=0;j<(estate?2:5);j++)box(estate?iron:wood,0,h*(.18+(estate?.69:.188)*j),.08,w-.42,.087,.07,'grain');
   if(estate)for(let j=-13;j<=13;j++)rod(iron,[j*.16,.16,0],[j*.16,2.25+.28*Math.cos(j*.116),0],.024,'metal');
 }else if(id.startsWith('bridge')){
   const n=id==='bridgeRiver'?3:1,R=n===3?3:2.1,d=n===3?5.65:3.74,pitch=2*R+.94,L=pitch*n,H=R+1.16;
   // The deck is y=0. End faces are x=±L/2. Keep the existing road skin above this surface.
   const sh=new T.Shape();sh.moveTo(-L/2,0);sh.lineTo(-L/2,-H);
   for(let j=0;j<n;j++){
     const x=-L/2+pitch*(j+.5);
     sh.lineTo(x-R,-H);sh.lineTo(x-R,-H+.59);
     sh.absarc(x,-H+.59,R,pi,0,true);sh.lineTo(x+R,-H);
     if(!far)for(const s of [-1,1])for(let t=0;t<21;t++){
       const a=(t+.5)*pi/21;
       box(palette[t%6],x+Math.cos(a)*(R+.181),-H+.59+Math.sin(a)*(R+.181),s*d*.5,.373,(R+.18)*pi/21,.132,'plain',0,0,a);
     }
   }
   sh.lineTo(L/2,-H);sh.lineTo(L/2,0);sh.closePath();
   const g=new T.ExtrudeGeometry(sh,{depth:d,bevelEnabled:false,curveSegments:far?6:20});
   put(g,0xffffff,[0,0,-d/2],[1,1,1],rot(),'bridge-masonry');g.dispose();
   for(const s of [-1,1]){
     const centre=s*(d/2-.21);
     box(0xffffff,0,.412,centre,L,.824,.42,'bridge-masonry');
     // Slab coping, subtly chipped joints and bevels, entirely WITHIN the
     // existing .136 m by .48 m coping envelope and original road clearance.
     const section=[[-.24,.818],[-.24,.896],[-.182,.94],[0,.954],[.182,.94],[.24,.896],[.24,.818]];
     const slabs=far?Math.ceil(L/1.65):Math.ceil(L/.67);
     let a=-L/2;
     for(let j=0;j<slabs;j++){
       const z=j===slabs-1?L/2:-L/2+L*(j+1)/slabs+(r()-.5)*(far?.25:.23);
       const b0=a+(j===0?0:.0035),b1=z-(j===slabs-1?0:.0035),verts=[];
       for(const x of [b0,b1])for(const [v,y] of section)verts.push(x,y,centre+v);
       const idx=[],m=section.length;
       for(let k=0;k<m;k++){const next=(k+1)%m;idx.push(k,next,next+m,k,next+m,k+m);}
       for(let k=1;k<m-1;k++)idx.push(0,k+1,k,m,m+k,m+k+1);
       const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();
       put(g,palette[Math.floor(r()*palette.length)],[0,0,0],[1,1,1],rot(),'grit');g.dispose();a=z;
     }
   }
 }else if(id==='setts'||id==='drive'){
   box(id==='drive'?0xaa9980:0xa29883,0,-.061,0,id==='drive'?4:6,.122,6,'setts');
 }else if(id==='waterfall'){
   for(let j=0;j<12;j++)rock(palette[j%6],(r()-.5)*3,.7+r()*.26,-.48,.9,1.13,.61,j);
   for(let j=0;j<8;j++){
     const x=(j-3.5)*.216;
     rod(j%2?0xbad0c8:0xe1eae0,[x,1.89,.03],[x,.097,.58+r()*.32],.136,'glass');
   }
 }else{
   const cliff=id==='cliff',pave=id==='pavement',bank=id==='bank';
   const n=cliff?17:pave?24:bank?17:1;
   for(let j=0;j<n;j++){
     const w=cliff?1.2:bank?.34:.69,h=cliff?1.4+r()*2:bank?.16+r()*.33:.24+r()*.224;
     const x=cliff?(j%9-4)*1.12:pave?(j%6-2.5)*1.18:bank?(j-8)*.375:0;
     const z=pave?(Math.floor(j/6)-1.5)*.99:cliff?-Math.floor(j/9)*.81:(r()-.5)*.46;
     const c=palette[Math.floor(r()*6)];
     if(pave)box(c,x,h/2,z,1.072+r()*.071,h,.89+r()*.05,'stone',0,(r()-.5)*.068);
     else rock(c,x,h*.75,z,w,h,cliff?1.35:w,j*.37);
   }
 }
}
