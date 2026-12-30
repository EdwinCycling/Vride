import {T,iron,ivory,brass,wood,pi,V} from './workshop.mjs';
export const roles=['vet','farmer','farmwife','resident','shopkeeper','visitor'];
export const breeds={swaledale:['sheep',.9],sheep:['sheep',.88],lamb:['sheep',.51],friesian:['cow',1],shorthorn:['cow',.97],horse:['horse',1],pony:['horse',.76]};
export const birds=['curlew','lapwing','skylark','grouse'];
export async function livestock(id,load,tools,r,far){
 const [animal,scale]=breeds[id];
 const root=new T.Group(),model=(await load(animal)).clone();
 root.add(model);model.scale.setScalar(scale);
 const head=model.getObjectByName('Head');
 const finishes=new Map();
 model.traverse(o=>{
   if(!o.isMesh)return;
   o.castShadow=!far;o.receiveShadow=true;
   const m=o.material;
   if(!finishes.has(m)){
     const copy=m.clone();
     if(m.name==='Fur_Black'&&['sheep','lamb'].includes(id)){
       copy.color.setHex(0xdfc9a6);copy.map=null;
     }
     if(id==='shorthorn'&&['Cowhide','Fur_Black','Fur_White'].includes(m.name)){
       copy.color.setHex(m.name==='Fur_White'?0xf2e5cf:0x984528);copy.map=null;
     }
     if(m.name==='Wool')copy.color.multiplyScalar(.84+.15*r());
     if(id==='pony'&&m.name==='Fur_Chestnut')copy.color.setHex(0x584232);
     finishes.set(m,copy);
   }
   o.material=finishes.get(m);
 });
 if(id==='swaledale'){
   const b=tools.build(head,r,far);
   for(const s of [-1,1]){
     for(let k=0;k<11;k++){
       const p=t=>[s*(.074+.014*t),.091+.092*Math.cos(t*.436),.018-.088*Math.sin(t*.436)];
       b.rod(0xc9b58e,p(k),p(k+1),.033-k*.0024,'plain',7,.031-k*.0024);
     }
     b.ball(ivory,s*.059,.076,.097,.03,.011,.022);
   }
   b.ball(0xe1d6c3,0,-.099,.213,.057,.032,.042);b.finish();
 }
 if(animal!=='horse'&&!far){
   // A telescoping neck joins the shoulder and the rigid head during grazing.
   const neck=new T.Group();neck.name='browseNeck';head.parent.add(neck);
   const nb=tools.build(neck,r,far),sheep=animal==='sheep',rad=sheep?.127:.213;
   nb.rod(id==='shorthorn'?0x904321:sheep?0xd4cbb4:0xd9d3c7,[0,0,0],[0,1,0],rad,'plain',12,rad*.76);nb.finish();
   neck.visible=false;head.userData.browse=sheep?'sheep':'cow';
 }
 model.position.y=-new T.Box3().setFromObject(model,true).min.y;
 return root;
}
export function resident(b,id,i){
 const {box,ball,rod,rock,pivot,far}=b;
 const female=['farmwife','resident'].includes(id),tweed=0x6a6149;
 const color=[tweed,0x514b35,0x555f63,0x653937,0x535f55,0x424746][roles.indexOf(id)]||0x62402e;
 const coat=new T.Color(color).multiplyScalar([.84,1,1.14,.91][i]);
 const skin=[0xc99472,0xd7a17c,0xbd8561,0xd3a17f][i],hair=[0x382a1e,0x554539,0x827264,0x502e20][i];
 for(const s of [-1,1]){
   const x=s*.112;
   ball(0x352921,x,.069,.055,.077,.069,.143);
   rod(iron,[x,.098,0],[s*.093,.93,0],.075,'grain',10,.105);
   rod(coat,[s*.206,1.346,0],[s*.281,1.068,.022],.092,'grain',10,.071);
   const reach=['shopkeeper','farmer'].includes(id)?.29:id==='vet'?.074:.137;
   rod(coat,[s*.28,1.08,.022],[s*.235,.87,reach],.077,'grain',10,.055);
   ball(skin,s*.235,.834,reach,.053,.079,.049);
 }
 if(female)rod(coat,[0,.396,0],[0,.99,0],.278,'grain',12,.181);
 rod(coat,[0,.786,0],[0,1.354,0],.219,'grain',12,.236);
 ball(coat,0,1.346,0,.261,.112,.187);
 rod(skin,[0,1.38,0],[0,1.573,0],.075);
 box(ivory,0,1.325,.22,.111,.169,.029);
 box(id==='vet'?0x6a2421:iron,0,1.312,.239,.038,.16,.022);
 for(const s of [-1,1])box(coat,s*.076,1.295,.215,.081,.288,.038,'grain',0,0,s*-.34);
 if(id==='shopkeeper'||id==='farmwife')box(0xd0c3a7,0,.962,.235,.355,.78,.032,'grain');
 else for(let j=0;j<4;j++)ball(0x30271c,0,.932+j*.09,.235,.013);
 if(id==='vet'){
   box(0x4c3021,.244,.572,.08,.19,.298,.42,'grain');
   box(brass,.344,.66,.08,.023,.042,.065);
   rod(iron,[.244,.72,.08],[.244,.83,.08],.023);
 }
 pivot('Head',0,1.567,0,({ball,box})=>{
   ball(skin,0,.023,0,.116,.153,.123);ball(hair,0,.089,-.026,.125,.116,.129);
   ball(skin,0,.017,.114,.019,.032,.029);
   for(const s of [-1,1]){
     ball(skin,s*.112,.018,0,.024,.038,.024);
     if(!far){
       ball(iron,s*.043,.048,.114,.009,.006,.005);
       box(hair,s*.044,.068,.11,.041,.008,.007);
     }
   }
   box(0x834f41,0,-.026,.115,.041,.006,.008);
   if(female)ball(hair,0,.016,-.132,.084,.085,.076);
   else if(id!=='shopkeeper'){
     ball(coat,0,.139,.009,.146,.075,.161);
     ball(coat,0,.111,.076,.139,.015,id==='vet'?.187:.136);
     if(id==='vet')ball(coat,0,.114,0,.184,.018,.193);
   }
 });
}
export function fauna(b,id,i){
 const {ball,rod,rock,pivot}=b;
 if(birds.includes(id)){
   const size={curlew:.172,lapwing:.125,skylark:.075,grouse:.193}[id],h=size*(id==='curlew'?1.65:1.04);
   const feather=id==='lapwing'?0x223631:0x795133;
   for(const s of [-1,1])rod(iron,[s*size*.24,0,.02],[s*size*.24,h,0],.006);
   ball(feather,0,h,0,size*.58,size*.61,size);ball(ivory,0,h*.86,.019,size*.5,size*.48,size*.77);
   pivot('Head',0,h+size*.62,size*.759,({ball,rod})=>{
     ball(feather,0,0,0,size*.397);
     for(const s of [-1,1])ball(iron,s*size*.323,0,size*.178,size*.047);
     const l=size*(id==='curlew'?1.24:.56);
     rod(iron,[0,0,0],[0,0,l*.72],size*.095,'plain',6,.009);
     rod(iron,[0,0,l*.72],[0,-l*.166,l],.009,'plain',6,.002);
     if(id==='lapwing')rod(iron,[0,.035,0],[0,.118,-.056],.006);
   });
   return;
 }
 const dog=id==='collie',fur=dog?0x27221e:0x9a4422;
 const h=dog?.447:.111,w=dog?.145:.056,L=dog?.378:.104;
 ball(fur,0,h,0,w,w*1.17,L);
 ball(ivory,0,h,L*.67,w*1.01,w*1.19,L*.33);
 for(const s of [-1,1])for(const q of [-1,1]){
   const x=s*w*.57,z=q*L*.59;
   pivot('Leg_'+(q>0?'F':'H')+(s>0?'L':'R'),x,h,z,({rod,ball})=>{
     rod(fur,[0,0,0],[0,-h*.64,0],w*.37);
     rod(ivory,[0,-h*.62,0],[0,-h+.024,0],w*.226);
     ball(ivory,0,-h+.025,.02,w*.33,.025,w*.49);
   });
 }
 pivot('Head',0,h+w*.889,L*.9,({ball,pivot})=>{
   ball(fur,0,0,0,w*.854,w*.91,w*.87);
   ball(ivory,0,0,w*.606,w*.172,w*.769,w*.33);
   ball(ivory,0,-w*.255,w*.81,w*.511,w*.362,w*.731);
   ball(iron,0,-w*.196,w*1.48,w*.226);
   for(const s of [-1,1]){
     ball(0x140e0b,s*w*.362,w*.121,w*.791,w*.099);
     pivot('ear'+s,s*w*.52,w*.52,0,({rod})=>rod(fur,[0,0,0],[s*w*.257,w*.748,0],w*.366,'plain',6,.003));
   }
 });
 pivot('Tail',0,h,-L*.71,({rod,ball})=>{
   rod(fur,[0,0,0],[0,dog?-.184:.226,dog?-.33:-.123],w*.362,'plain',8,w*.47);
   ball(dog?ivory:fur,0,dog?-.189:.201,dog?-.346:-.12,w*.39,w*.56,w*.58);
 });
}
