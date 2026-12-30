import {T,random,iron,ivory,brass,ash,roof,wood,pi} from './workshop.mjs';
export const facades={
 drovers:[13.6,8,6.1,'THE DROVERS ARMS'],skeldale:[10.8,7.8,6.45],skeldaleOpen:[10.8,7.8,6.45],
 cottage:[6.5,6.4,5.25],terrace:[5.6,6,5.7],corner:[8,7,5.9],
 grocer:[6.6,6,5.7,'W. HALL  Ã¢â‚¬Â¢  GREENGROCER'],baker:[6.1,6.6,5.5,'DALES BAKERY'],
 cycles:[7.2,6,5.85,'F. BELL  Ã¢â‚¬Â¢  CYCLES'],store:[6.5,6.1,5.62,'GENERAL STORES'],
 farmhouse:[11.2,6.8,5.4],barn:[10,5.8,4.35],fieldBarn:[6.8,4.8,3.8],byre:[9,5,3.1],fold:[7,4.2,2.7],
 hall:[23,11,9.8],moorInn:[14,7.4,4.92,'THE HIGH MOOR INN'],tower:[5.6,5.6,13]
};
export const paints=[0x183f35,0x65262b,0x385263,0x526040];
export function building(b,id,i){
 const {box,ball,rod,label,put,rot,r,far}=b;
 const pub=id==='drovers',vet=id.startsWith('skeldale'),shop=['grocer','baker','cycles','store'].includes(id);
 const shed=['barn','fieldBarn','byre','fold'].includes(id),hall=id==='hall',inn=id==='moorInn';
 const green=pub?paints[i%2]:vet?0x213f39:paints[i],stone=[0xbab4a8,0xc7b99f,0xaaa99f,0xb5ab94][i];
 const detail=random(id+'-trim-'+i);
 const tint=(c,f)=>new T.Color(c).multiplyScalar(f);
 function frame(x,y,z,w,h,door=false,c=green,open=false){
   const lintel=hall?0xe1cfad:0xbdb6a6;
   box(lintel,x,y+h/2+.11,z,w+.4,.205,.28);
   box(lintel,x,y-h/2+.025,z,w+.31,.11,.35);
   for(const s of [-1,1])box(lintel,x+s*(w/2+.066),y,z,.136,h,.23);
   box(door?0x201e18:0x26343b,x,y,z+.035,w,h,.107,'glass');
   if(far)return;
   for(const s of [-1,1]){
     box(c,x+s*w*.475,y,z+.114,.073,h,.081,'grain');
     box(c,x,y+s*h*.48,z+.115,w,.078,.079,'grain');
   }
   if(door){
     const leaf=(offset,depth,width,angle)=>box(c,offset,y,depth,width,h-.09,.073,'grain',0,angle);
     if(open){leaf(x-w*.32,z+.60,w-.11,1.24);return}
     leaf(x,z+.132,w-.09,0);
     for(const a of [-1,1])for(const d of [-1,1]){
       box(tint(c,.6),x+a*w*.211,y+d*h*.215,z+.178,w*.339,h*.348,.026,'grain');
       box(tint(c,1.16),x+a*w*.211,y+d*h*.215,z+.194,w*.274,h*.30,.02,'grain');
     }
     ball(brass,x+w*.35,y,z+.253,.054);box(brass,x,y+.18,z+.22,.31,.06,.044,'metal');
   }else{
     const cols=w>2?5:3,rows=hall?5:4;
     const pane=new T.PlaneGeometry(),curtains=!shop&&!hall&&detail()<.66;
     const sky=detail()*.31+.85;
     // Keep the glazing behind the timber bars. Reuse the glass batch.
     for(const side of [-1,1])box(tint(c,.6),x,y+side*(h*.5-.092),z+.14,w+.06,.045,.066,'grain');
     for(let j=0;j<cols;j++)for(let k=0;k<rows;k++){
       const edge=curtains&&(j===0||j===cols-1),light=k/(rows-1);
       const color=tint(0x54646b,sky*(.47+light*.85+r()*.16));
       const px=x+w*((j+.5)/cols-.5),py=y+h*((k+.5)/rows-.5);
       put(pane,color,[px,py,z+.098],[w/cols,h/rows,1],null,'glass');
       if(edge){
         const width=w/cols*(.29+Math.abs(light-.38)*.86);
         put(pane,tint(0xb1a794,.65+light*.3),[px+Math.sign(j-1)*(w/cols-width)/2,py,z+.101],[width,h/rows,1],null,'glass');
       }
     }
     pane.dispose();
     for(let j=1;j<cols;j++)box(ivory,x+(j/cols-.5)*w,y,z+.126,.028,h,.045);
     for(let j=1;j<rows;j++)box(ivory,x,y+(j/rows-.5)*h,z+.127,w,j===2?.058:.028,.045);
   }
 }
 function chimney(x,y,z){
   box(stone,x,y,z,.77,2.38,.86,'stone');
   box(ash,x,y+1.16,z,.94,.18,1.02,'stone');
   for(const s of [-1,1]){
     rod(0x85543d,[x+s*.2,y+1.25,z],[x+s*.2,y+1.74,z],.154,'plain',10,.127);
     rod(0x724532,[x+s*.2,y+1.68,z],[x+s*.2,y+1.81,z],.164);
     rod(iron,[x+s*.2,y+1.81,z],[x+s*.2,y+1.815,z],.108);
   }
 }
 function cap(w,d,h,pitch=.32){
   const rise=d*pitch,angle=Math.atan2(rise,d*.5);
   const shape=new T.Shape();shape.moveTo(-d/2,0);shape.lineTo(d/2,0);shape.lineTo(0,rise);shape.closePath();
   const g=new T.ExtrudeGeometry(shape,{depth:w,bevelEnabled:false});
   put(g,stone,[-w/2,h,0],[1,1,1],rot(0,pi/2),'stone');g.dispose();
   for(const s of [-1,1]){
     box(roof,0,h+rise/2,s*d*.25,w+.38,.172,Math.hypot(d*.5,rise)+(pitch<.32?.524:.54),'slate',s*angle);
     rod(iron,[-w*.5-.19,h-.12,s*(d/2+.20)],[w*.5+.19,h-.12,s*(d/2+.20)],.074);
     if(!far)rod(iron,[s*(w*.5-.24),.13,d/2+.174],[s*(w*.5-.24),h-.10,d/2+.174],.047);
   }
   if(!far&&h>1)for(const side of [-1,1]){
     const x=side*(w*.5-.24);
     for(const y of [.42,h*.51,h-.38])box(iron,x,y,d/2+.116,.159,.059,.24,'metal');
     for(const face of [-1,1]){
       box(0x443f38,0,h-.065,face*(d/2+.109),w+.23,.128,.145,'grain');
       box(0x786f60,side*(w*.5+.115),h+rise/2+.017,face*d*.25,.145,.16,Math.hypot(d*.5,rise)+.434,'stone',face*angle);
     }
   }
   rod(roof,[-w*.5-.20,h+rise+.064,0],[w*.5+.20,h+rise+.064,0],.124);
 }
 if(id==='door'||id==='window'){frame(0,id==='door'?1.1:.77,0,1.15,id==='door'?2.2:1.54,id==='door');return}
 if(id==='chimney'){chimney(0,1.19,0);return}
 if(id==='slateRoof'){cap(6,5,.24);return}
 if(id==='pubSign'){
   rod(iron,[-.65,1.22,0],[.65,1.22,0],.045);
   for(const s of [-1,1])rod(iron,[s*.34,.97,0],[s*.34,1.22,0],.022);
   box(green,0,.49,0,1.02,.98,.088,'grain');
   for(const s of [-1,1])label('THE|DROVERS|ARMS',0,.49,.048*s,.98,.944,green,ivory,s<0?pi:0);
   return;
 }
 const [base,d,H,sign]=facades[id],w=base+(id==='cottage'||id==='terrace'?i*.39:0),z=d/2;
 // A real lane contains low cottages, one-and-a-half-storey roof forms and
 // taller terraces, not four identical tall houses with different paint.
 // The largest existing variant retains the declared worst-case envelope.
 const lowCottage=id==='cottage'&&i<2;
 const h=id==='cottage'?[3.20,3.55,4.78,H+i*.14][i]:id==='terrace'?[4.72,5.08,5.42,H+i*.14][i]:H+(id==='corner'?i*.14:0);
 const pitch=id==='cottage'?[.36,.40,.30,.32][i]:id==='terrace'?[.30,.26,.34,.32][i]:.32;
 box(stone,0,h/2,0,w,h,d,'stone');
 box(tint(stone,.78),0,.19,0,w+.12,.38,d+.12,'stone');
 if(!far)for(const s of [-1,1])for(const f of [-1,1])for(let n=0;n<Math.floor(h/.345);n++){
   const l=n%2?.54:.32;
   box(tint(ash,.77+r()*.34),s*(w/2-l/2+.026),n*.345+.17,f*(z-.157),l,.324,.389);
 }
 if(id==='tower'){
   for(const y of [5,9,13])box(ash,0,y,0,w+.39,.26,d+.39,'stone');
   for(const a of [-1,1])for(const f of [-1,1]){
     box(ash,a*2.67,6.94,f*2.67,.67,13.88,.67,'stone');
     rod(ash,[a*2.67,13.88,f*2.67],[a*2.67,14.95,f*2.67],.41,'stone',4,.024);
     frame(a*.82,11.02,f*z,1,2.23);
     if(f<0)box(iron,a*.82,11.02,-z-.06,1,2.25,.12);
     box(iron,f*(z+.05),11.02,a*.82,.12,2.25,1);
   }
   rod(iron,[0,7,z],[0,7,z+.12],1.28,'metal',28);
   for(let j=0;j<12;j++)box(ivory,1.04*Math.sin(j*pi/6),7+1.04*Math.cos(j*pi/6),z+.14,.077,.22,.034,'plain',0,0,-j*pi/6);
   rod(brass,[0,7,z+.16],[.73,7.42,z+.16],.042);rod(brass,[0,7,z+.17],[-.44,7.35,z+.17],.051);
   return;
 }
 cap(w,d,h,pitch);
 if(shed){
   const doorW=w*.305,doorH=Math.min(h*.83,2.9);
   for(const s of [-1,1]){
     const x=s*doorW*.25;
     box(wood,x,doorH/2,z+.083,doorW*.49,doorH,.17,'grain');
     for(const y of [.35,doorH-.35])box(iron,x,y,z+.184,doorW*.41,.084,.04,'metal');
     rod(0x584433,[s*.05,.29,z+.18],[s*(doorW*.5-.09),doorH-.33,z+.18],.064);
     box(iron,s*w*.326,h*.634,z+.03,.17,.63,.089);
     box(iron,s*w*.326,h*.634,-z-.03,.17,.63,.089);
   }
   if(!far){
     for(const side of [-1,1]){
       const x=side*(doorW*.5+.09);
       box(ash,x,doorH*.5,z+.05,.19,doorH,.28,'stone');
       for(const y of [.35,doorH-.35])rod(iron,[x-side*.13,y-.09,z+.198],[x-side*.13,y+.09,z+.198],.043,'plain');
       for(let j=1;j<7;j++)box(0x493a2e,side*doorW*j/14,doorH*.5,z+.17,.014,doorH,.01);
     }
     box(iron,0,1.04,z+.21,.38,.08,.04,'metal');
     for(let n=0;n<10;n++){
       const point=t=>[.075+.084*Math.sin(t),.94+.084*Math.cos(t),z+.25];
       rod(iron,point(n*pi/5),point((n+1)*pi/5),.014,'plain',5);
     }
   }
   box(ash,0,doorH+.094,z,doorW+.58,.23,.49,'stone');
   if(h>3.4)box(wood,0,h-.19,z+.091,.93,1.02,.206,'grain');
   return;
 }
 const bays=hall?9:w>10?5:3;
 for(let j=0;j<bays;j++){
   const x=(j-(bays-1)/2)*(w/(bays+.21)),center=j===(bays-1)/2;
   if(!lowCottage)frame(x,h-1.42,z,1.18,1.58);
   if(hall)frame(x,5.1,z,1.22,1.89);
   if(center)frame(x,1.169,z,hall?1.64:1.18,2.338,true,green,id==='skeldaleOpen');
   else if(!shop)frame(x,1.53,z,1.31,1.72);
   for(const y of lowCottage?[1.52]:[1.52,h-1.4]){
     box(green,x,y,-z-.058,1.19,1.58,.13,'grain');
     box(0x36434a,x,y,-z-.13,1.04,1.44,.023);
     if(!far){box(ivory,x,y,-z-.15,.035,1.45,.04);box(ivory,x,y,-z-.15,1.04,.04,.04)}
   }
 }
 for(const s of [-1,1]){
   chimney(s*(w/2-.62),h+d*pitch-.09,0);
   if(hall)chimney(s*4.3,h+d*.32-.09,0);
   if(id!=='terrace')for(const y of lowCottage?[1.6]:[1.6,h-1.41])for(const k of [-1,1]){
     box(green,s*(w/2+.063),y,k*d*.21,.156,1.61,1.24);
     box(0x41525b,s*(w/2+.15),y,k*d*.21,.045,1.45,1.1);
     box(ivory,s*(w/2+.18),y,k*d*.21,.04,.046,1.1);
   }
 }
 if(lowCottage&&i===1){
   // Modest attic opening under the steep stone gable, not a second floor.
   for(const side of [-1,1]){box(0x334047,side*(w/2+.065),h+.66,0,.13,.68,.72,'glass');box(ash,side*(w/2+.08),h+.25,0,.24,.13,.91,'stone');}
 }
 if(shop){
   box(green,0,1.42,z+.13,w-.56,2.84,.177,'grain');
   for(const s of [-1,1])frame(s*w*.289,1.47,z+.235,w*.322,1.87,false,green);
   frame(0,1.178,z+.235,1.18,2.356,true,green);
 }
 if(sign){
   const length=shop?w-.34:pub?7.5:5.72,y=shop?2.945:inn?2.74:3.14;
   box(green,0,y,z+.274,length,.664,.291,'grain');
   box(iron,0,y+.367,z+.264,length+.16,.094,.395);
   label(sign,0,y,z+.423,length-.094,.57,green,ivory);
 }
 if(vet){
   box(brass,1.12,1.55,z+.068,.77,.48,.14,'metal');
   label('SKELDALE HOUSE|Veterinary Surgery',1.12,1.55,z+.144,.74,.45,brass,iron);
   box(ash,0,2.58,z+.16,2.04,.16,.72,'stone');
   label('SKELDALE HOUSE',0,2.59,z+.533,1.928,.21,0x354334,ivory);
   for(const s of [-1,1])box(ivory,s*.83,1.259,z+.19,.16,2.518,.26);
 }
 if(hall){
   for(const x of [-3.1,-1.47,1.47,3.1]){
     rod(ash,[x,0,z+1.51],[x,6.86,z+1.51],.282,'stone',14,.226);
     for(const y of [.17,6.72])box(ivory,x,y,z+1.51,.7,.34,.7);
   }
   box(ash,0,7,z+.97,7.34,.4,2.4,'stone');
   box(ash,0,7.31,z+.97,7.61,.22,2.61);
   for(let j=0;j<3;j++)box(ash,0,.09+j*.18,z+1-j*.25,7.86,.18,4-j*.51,'stone');
 }
 if(!far&&(pub||inn||vet)){
   for(const side of [-1,1]){
     const x=side*(vet?1.54:1.04),y=2.04;
     box(iron,x,y,z+.13,.066,.09,.26,'metal');
     rod(0xe4c189,[x,y-.16,z+.25],[x,y+.16,z+.25],.105,'plain',4,.158);
     rod(iron,[x,y+.16,z+.25],[x,y+.28,z+.25],.205,'metal',4,.035);
     rod(iron,[x,y-.21,z+.25],[x,y-.16,z+.25],.064,'metal',4,.135);
     for(const [a,d] of [[1,0],[-1,0],[0,1],[0,-1]])
       rod(iron,[x+a*.105,y-.16,z+.25+d*.105],[x+a*.158,y+.16,z+.25+d*.158],.014,'metal',4);
   }
 }
 if(pub){
   for(const x of [-2.61,2.61])for(const y of [.704,3.876]){
     if(!far){
       box(green,x,y+.137,z+.235,1.62,.201,.382,'grain');
       box(tint(green,1.5),x,y+.226,z+.235,1.69,.062,.409,'grain');
       // Faceted foliage and blooms share the existing plain material.
       const cluster=new T.IcosahedronGeometry(1);
       for(let j=0;j<20;j++){
         const px=x-.745+j*.078,py=y+.25+detail()*.13,pz=z+.252+detail()*.074;
         put(cluster,tint(0x547130,.47+detail()),[px,py,pz],[.141,.135,.117],rot(detail(),j));
         put(cluster,j%4?0x9f2833:0xeee2be,[px,py+.107,pz+.035],[.068,.064,.071],rot(j,j));
       }
       cluster.dispose();
     }
     box(iron,x,y,z+.21,1.78,.106,.54);
     for(const s of [-1,1])rod(iron,[x+s*.73,y-.47,z+.21],[x+s*.73,y,z+.43],.04);
   }
 }
}
