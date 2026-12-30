import {T,wood,pi,V} from './workshop.mjs';
export const trees=['oak','ash','birch','beech'];
export function flora(b,id,i,season){
 const {rock,rod,put,rot,far,r}=b;
 const autumn=season==='autumn',spring=season==='spring',tone=new T.Color(autumn?[0xab5f23,0xb87e2d,0xc3a338,0x985520][i]:spring?0x86a530:0x507330);
 const leaf=f=>tone.clone().multiplyScalar(f);
 if(trees.includes(id)||id==='hedge'||id==='shrub'){
   const tree=trees.includes(id),white=id==='birch',bark=white?0xbfb8a6:0x53402e;
   const h=tree?({oak:11,ash:13,birch:10,beech:12}[id])*(.92+i*.055):id==='hedge'?1.61:1.09;
   const span=tree?h*({oak:.44,ash:.32,birch:.22,beech:.395}[id]):.73;
   const card=new T.PlaneGeometry(1,1);
   if(tree)rod(bark,[0,0,0],[.12,h*.74,0],h*(white?.017:.034),'grain',9,.085);
   const count=tree?26:9;
   for(let j=0;j<count;j++){
     const a=j*2.39+i,v=j/count,dist=span*(.6+r()*.33)*Math.sqrt(1-v*v);
     const x=tree?Math.cos(a)*dist:id==='hedge'?j*.51-2:(r()-.5)*1.48;
     const z=tree?Math.sin(a)*dist:(r()-.5)*.81,y=h*(tree?.4+v*.49:.48+r()*.22);
     const w=tree?span*(.275+r()*.16):.63;
     if(!far||tree)rod(bark,tree?[.08,y*.56,0]:[x,0,z],[x,y,z],tree?.123:.047,'grain',6,.029);
     // Shade the branch interior without covering the translucent leaf outlines.
     const core=far?w:w*(tree?.51:.68);
     rock(leaf(.52+r()*.44),x,Math.max(y,w*.9),z,core,core*(white?1.44:.96),core,a);
     if(tree&&!far){
       for(const side of [-1,1]){
         const tip=[x+side*w*.58,y+w*.42,z+side*w*.38];
         rod(bark,[x*.74,y*.89,z*.74],tip,.054,'grain',5,.014);
       }
     }
     if(!far)for(let k=0;k<(tree?23:14);k++){
       const t=k*2.4,dx=Math.sin(t)*w,dz=Math.cos(t)*w,dy=(r()-.46)*w*1.95;
       put(card,leaf((1.05+r())*(1.55+v*.78+dy*.18)),[x+dx,Math.max(w*.83,y+dy),z+dz],[w*1.57,w*1.4,1],rot(r()-.5,t,r()*2),'leaf');
     }
     if(spring&&id==='hedge'&&!far)for(let k=0;k<8;k++)rock(0xefe9ce,x+r()-.5,y+r()*.47,z+.5,.057,.055,.061);
   }
   card.dispose();return;
 }
 if(id==='lichen'){
   for(let j=0;j<21;j++)rock(j%2?0xa9a052:0x65713c,(r()-.5)*.72,r()*.27,0,.068,.053,.025);
   return;
 }
 if(id==='fern'){
   for(let j=0;j<(far?5:11);j++){
     const a=j*2.4,v=V(Math.sin(a),0,Math.cos(a)),end=v.clone().multiplyScalar(.52);end.y=.34+r()*.31;
     rod(0x678234,[0,0,0],end.toArray(),.011);
     for(let k=1;k<7;k++){
       const p=end.clone().multiplyScalar(k/7);
       rock(leaf(1+.36*r()),p.x,p.y,p.z,.18-.017*k,.023,.042,a);
     }
   }return;
 }
 const heath=id==='heather';
 for(let j=0;j<(far?16:111);j++){
   const x=(r()-.5)*2.6,z=(r()-.5)*1.94,y=.16+r()*(heath?.18:.31);
   const col=autumn?0xad873f:heath?0x57613a:leaf(.66+r()*.83);
   if(heath&&j%3===0)rock(col,x,.106,z,.183,.143,.169,j);
   if(!far)rod(col,[x,0,z],[x+.089,y,z+.03],.012,'plain',3,.002);
   if(far)rock(col,x,y*.48,z,.044,y*.49,.04,j);
   if(!far&&id==='grass')rod(col,[x,0,z],[x-.125,y*.87,z+.064],.019,'plain',3,.001);
   if(id!=='grass'&&(!autumn||heath)&&j%3)rock(heath?(spring?0x735a46:0x9b5284):[0xffcf21,0xfff9d1,0xc089b0,0xe6bf2a][j%4],x+.089,y,z+.03,.026,heath?.056:.023,.022);
 }
}
