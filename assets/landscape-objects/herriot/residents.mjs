import {COLLIE_UPPER,COLLIE_LOWER} from './collie-gait.mjs';
import {RESIDENT_HIP,RESIDENT_ANKLE,RESIDENT_THIGH,RESIDENT_SHIN} from './resident-gait.mjs';
import {wingRig} from './bird-rig.mjs';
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
     if(['Wool','Cowhide','Fur_Chestnut','Fur_White'].includes(m.name)){
       // Use the shared microrelief map, keeping the original animal UVs and joints.
       copy.bumpMap=tools.surfaceGrain();
       copy.bumpScale=m.name==='Wool'?.037:.006;
       copy.roughness=m.name==='Wool'?.96:.77;
       copy.color.multiplyScalar(.85+.15*r());
     }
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
     b.ball(0x302118,s*.069,.067,.112,.014,.013,.012);
     b.ball(ivory,s*.073,.071,.122,.003);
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
// Four authored, muted utility wardrobes per role. No event sponsors or modern sportswear.
const outfits={
 vet:[['tweed',0x776b50,'flat'],['suit',0x555b59,'fedora'],['coat',0x625746,'flat'],['tweed',0x827a63,'fedora']],
 farmer:[['wool',0x76634b,'flat'],['work',0x494e39,'flat'],['wool',0x7f7a63,'bare'],['work',0x615744,'flat']],
 farmwife:[['apron',0x786052,'scarf'],['dress',0x674944,'scarf'],['apron',0x626955,'bare'],['dress',0x635b6b,'hat']],
 resident:[['coat',0x62586a,'hat'],['cardigan',0x6f5842,'bare'],['dress',0x536663,'scarf'],['cardigan',0x7a5549,'hat']],
 shopkeeper:[['waistcoat',0x51483e,'bare'],['apron',0x6a6b55,'bare'],['waistcoat',0x5d6868,'flat'],['apron',0x716751,'bare']],
 visitor:[['coat',0x4c5c61,'fedora'],['wool',0x786f51,'flat'],['suit',0x493f3b,'fedora'],['wool',0x6b5750,'bare']]
};
export function resident(b,id,i,season,articulated=false){
 const {box,ball,rod,pivot,far}=b;
 const [style,color,headwear]=outfits[id][i],female=['farmwife','resident'].includes(id),coat=new T.Color(color),dark=coat.clone().multiplyScalar(.72),light=coat.clone().multiplyScalar(1.16);
 const skin=[0xc99472,0xd7a17c,0xbd8561,0xd3a17f][i],hair=[0x382a1e,0x554539,0x827264,0x502e20][i],boot=id==='farmer'||id==='farmwife'&&i%2===0;
 const skirt=female?(style==='coat'?.47:style==='dress'?.43:.52):null;
 for(const sign of [-1,1]){
   const x=sign*.11;
   if(articulated){
     const key=sign>0?'L':'R',pants=female?0x73604b:style==='wool'?dark:0x47473e;
     pivot('ResidentHip_'+key,x,RESIDENT_HIP,0,({rod,pivot})=>{
       rod(pants,[0,0,0],[0,-RESIDENT_THIGH,0],female?.058:.095,'grain',8,female?.047:.068);
       pivot('ResidentKnee_'+key,0,-RESIDENT_THIGH,0,({rod,pivot,ball})=>{
         ball(pants,0,0,0,female?.048:.069,female?.053:.071,female?.049:.072,'grain');
         rod(pants,[0,0,0],[0,-RESIDENT_SHIN,0],female?.050:.065,'grain',8,.061);
         if(boot){rod(0x40392d,[0,-RESIDENT_SHIN,0],[0,-.139,0],.066,'grain',8,.068);if(!far)rod(0x312d25,[0,-.164,0],[0,-.126,0],.069,'grain',10,.069);}
         else if(female)rod(0x625b53,[0,-RESIDENT_SHIN,0],[0,-.18,0],.064,'grain',8,.062);
         pivot('ResidentAnkle_'+key,0,-RESIDENT_SHIN,0,({ball,box})=>{
           ball(boot?0x35312a:0x49392d,0,0,.045,.071,.068,.133);
           box(0x302a23,0,.007-RESIDENT_ANKLE,.045,.126,.014,.235);
         });
       });
     });
   }else{
     ball(boot?0x35312a:0x49392d,x,.068,.045,.071,.068,.133);box(0x302a23,x,.007,.045,.126,.014,.235);
     rod(boot?0x40392d:0x625b53,[x,.10,0],[x,boot?.35:skirt??.43,0],.065,'grain',8,.061);
     if(female)rod(0x73604b,[x,.28,0],[sign*.087,skirt+.09,0],.053,'grain',8,.067);
     if(!far&&boot)rod(0x312d25,[x,.32,0],[x,.361,0],.069,'grain',10,.069);
     if(!female)rod(style==='wool'?dark:0x47473e,[x,boot?.3:.12,0],[sign*.092,.94,0],.074,'grain',8,.098);
   }
   const sleeve=style==='waistcoat'||style==='apron'&&!female?0xc7b99b:coat;
   const reach=id==='vet'&&sign>0?.065:id==='farmer'||id==='shopkeeper'?.185:.105;
   if(far&&!articulated){ // static sleeve+hand in the shared body batch, no extra far draw calls.
     rod(sleeve,[sign*.205,1.34,0],[sign*.276,1.08,.022],.086,'grain',6,.068);
     rod(sleeve,[sign*.276,1.08,.022],[sign*.236,.86,reach],.069,'grain',6,.052);
     ball(skin,sign*.236,.825,reach,.047,.07,.044);
   }else pivot('ResidentArm_'+(sign>0?'L':'R'),sign*.205,1.34,0,({rod,ball,box})=>{
     if(far){
       rod(sleeve,[0,0,0],[sign*.071,-.26,.022],.086,'grain',6,.068);
       rod(sleeve,[sign*.071,-.26,.022],[sign*.031,-.48,reach],.069,'grain',6,.052);
       ball(skin,sign*.031,-.515,reach,.047,.07,.044);return;
     }
     ball(sleeve,0,0,0,.087,.078,.092,'grain');
     ball(sleeve,sign*.071,-.26,.022,.069,.074,.07,'grain');
     ball(skin,sign*.005,-.51,reach+.036,.019,.041,.018,'grain');
     rod(sleeve,[0,0,0],[sign*.071,-.26,.022],.086,'grain',8,.068);
     rod(sleeve,[sign*.071,-.26,.022],[sign*.031,-.48,reach],.069,'grain',8,.052);
     ball(skin,sign*.031,-.515,reach,.047,.07,.044,'grain');
     box(dark,sign*.032,-.437,reach-.014,.113,.035,.092,'grain');
   });
 }
 if(female){rod(style==='coat'?dark:coat,[0,skirt,0],[0,.99,0],.247,'grain',10,.172);if(!far)for(const sign of [-1,1])box(dark,sign*.08,skirt+.19,.191,.013,.32,.025,'grain');}
 else if(style==='coat')rod(coat,[0,.64,0],[0,1.03,0],.226,'grain',10,.202);
 // Elliptical sections leave the shirt, lapels and buttons clear of the coat.
 const section=(low,high,a,d)=>{const g=new T.CylinderGeometry(d,a,high-low,16);
   b.put(g,coat,[0,(high+low)*.5,0],[1,1,.778],null,'grain');g.dispose()};
 section(.81,1.035,.211,.185);section(1.035,1.34,.185,.227);
 ball(coat,0,1.326,0,.241,.104,.172);
 rod(skin,[0,1.37,0],[0,1.566,0],.069);
 if(['suit','tweed','coat','waistcoat'].includes(style)){
   box(0xe4d8bc,0,1.307,.167,.089,.196,.028);
   box(id==='vet'?0x733c35:dark,0,1.286,.187,.029,.15,.02);
   for(const sign of [-1,1])box(light,sign*.07,1.275,.166,.073,.245,.031,'grain',0,0,sign*-.31);
 }else if(style==='wool'||style==='cardigan'){
   rod(dark,[0,1.349,0],[0,1.384,0],.091,'grain',10,.081);
   if(!far)for(let k=0;k<4;k++)box(light,0,.95+k*.07,.148,.32,.014,.026,'grain');
 }else{box(0xd0c3a7,0,1.33,.198,.16,.055,.023);}
 if(style==='apron'||id==='farmwife'&&style==='dress'&&i===1){
   const hem=female?.56:.69;box(0xcbbd9e,0,(1.19+hem)/2,.219,.324,1.19-hem,.025,'grain');
   box(0xa89b80,0,1.006,.235,.355,.039,.025,'grain');
   if(!far)box(0xb7aa8d,.075,.84,.24,.125,.095,.017,'grain');
 }else if(!far){
   for(let j=0;j<4;j++)ball(0x30271c,0,.933+j*.072,.157,.012);
   if(style!=='wool')for(const sign of [-1,1])box(dark,sign*.106,.972,.14,.102,.056,.021,'grain');
 }
 if(id==='vet'){
   if(!far)for(const z of [-.061,.132]){
     box(0x301f17,.22,.571,z,.198,.28,.024,'grain');
     box(brass,.321,.636,z,.009,.038,.031);
   }
   box(0x4c3021,.22,.57,.035,.19,.272,.329,'grain');box(brass,.318,.64,.035,.018,.036,.055);
   rod(iron,[.22,.70,.035],[.22,.793,.035],.02);
 }
 pivot('Head',0,1.555,0,({ball,box,rod})=>{
   ball(skin,0,.023,0,.111,.149,.118);ball(hair,0,.084,-.026,.117,.111,.12);
   ball(skin,0,.017,.108,.015,.029,.026);
   if(!far){
     ball(skin,0,-.055,.047,.077,.068,.063);
     for(const side of [-1,1]){
       ball(skin,side*.046,-.003,.078,.047,.042,.032);
       ball(hair,side*.097,.058,.021,.014,.046,.039);
       ball(0xeee1c8,side*.04,.043,.114,.013,.006,.005);
       ball(0x322319,side*.04,.044,.119,.006,.006,.004);
       box(hair,side*.041,.061,.11,.033,.005,.008,'plain',0,0,side*-.13);
     }
     if(id==='farmer'&&i!==1)for(const side of [-1,1])
       ball(hair,side*.015,-.017,.115,.021,.006,.01,'plain',0,0,-side*.22);
   }
   for(const sign of [-1,1]){
     ball(skin,sign*.107,.018,0,.023,.034,.022);

   }
   if(!far)ball(0x874c40,0,-.029,.11,.024,.004,.006);
   if(female&&headwear==='bare')ball(hair,0,.02,-.119,.072,.077,.068);
   if(headwear==='flat'){
     ball(dark,0,.137,.005,.137,.057,.146,'grain');ball(dark,0,.111,.082,.128,.012,.123,'grain');
   }else if(headwear==='fedora'||headwear==='hat'){
     ball(dark,0,.123,0,.151,.014,.157,'grain');rod(dark,[0,.125,0],[0,.202,0],.106,'grain',12,.091);rod(light,[0,.132,0],[0,.148,0],.108,'grain',12,.108);
   }else if(headwear==='scarf'){
     ball(coat,0,.079,-.027,.12,.121,.121,'grain');ball(skin,0,.021,.063,.098,.121,.061);box(coat,0,-.073,-.018,.137,.074,.098,'grain');
     if(!far)ball(light,.063,-.063,.014,.034,.033,.039,'grain');
   }
 });
}
export function fauna(b,id,i,season,articulated=false){
 const {ball,rod,rock,pivot}=b;
 if(birds.includes(id)){
   const size={curlew:.172,lapwing:.125,skylark:.075,grouse:.193}[id],h=size*(id==='curlew'?1.65:1.04);
   const feather=id==='lapwing'?0x223631:0x795133;
   if(articulated)b.pivot('BirdLegs',0,h,0,feet=>{for(const s of [-1,1])feet.rod(iron,[s*size*.24,-h,.02],[s*size*.24,0,0],.006)});
   else for(const s of [-1,1])rod(iron,[s*size*.24,0,.02],[s*size*.24,h,0],.006);
   ball(feather,0,h,0,size*.58,size*.61,size);ball(ivory,0,h*.86,.019,size*.5,size*.48,size*.77);
   if(articulated)wingRig(b,id,size,h);
   else if(!b.far)for(const s of [-1,1]){
     ball(feather,s*size*.38,h,size*-.17,size*.18,size*.442,size*.795,'plain',-.19);
     for(let k=0;k<4;k++)ball(k%2?0x503f2c:0x93806a,s*size*.48,h+size*(.17-.09*k),-size*.35,size*.081,size*.061,size*.56,'plain',-.21);
   }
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
 if(dog&&!b.far){
   ball(fur,0,h-.024,-L*.54,w*.96,w*1.11,L*.48);
   ball(ivory,0,h-.036,L*.57,w*.91,w*1.24,L*.433);
   rod(0x763729,[0,h+.042,L*.67],[0,h+.071,L*.721],w*.99,'plain',16,w*.95);
   ball(brass,0,h-.033,L*.988,.023,.024,.009);
 }
 ball(ivory,0,h,L*.67,w*1.01,w*1.19,L*.33);
 for(const s of [-1,1])for(const q of [-1,1]){
   const x=s*w*.57,z=q*L*.59;
   const key=(q>0?'F':'H')+(s>0?'L':'R');
   pivot('Leg_'+key,x,h,z,({rod,ball,pivot})=>{
     if(dog&&articulated){
       if(!b.far)ball(fur,0,-h*.225,0,w*.48,h*.345,w*(q<0?.85:.56));
       rod(fur,[0,0,0],[0,-COLLIE_UPPER,0],w*.37);
       pivot('CollieKnee_'+key,0,-COLLIE_UPPER,0,({rod,pivot})=>{
         rod(fur,[0,0,0],[0,-COLLIE_LOWER*.22,0],w*.29);
         rod(ivory,[0,-COLLIE_LOWER*.2,0],[0,-COLLIE_LOWER,0],w*.226);
         pivot('ColliePaw_'+key,0,-COLLIE_LOWER,0,({ball})=>ball(ivory,0,0,.02,w*.33,.025,w*.49));
       });return;
     }
     if(!b.far&&dog)ball(fur,0,-h*.225,0,w*.48,h*.345,w*(q<0?.85:.56));
     rod(fur,[0,0,0],[0,-h*.64,0],w*.37);
     rod(ivory,[0,-h*.62,0],[0,-h+.024,0],w*.226);
     ball(ivory,0,-h+.025,.02,w*.33,.025,w*.49);
   });
 }
 pivot('Head',0,h+w*.889,L*.9,({ball,pivot})=>{
   ball(fur,0,0,0,w*.854,w*.91,w*.87);
   if(!b.far&&dog)for(const s of [-1,1]){
     ball(0x985e32,s*w*.42,w*.32,w*.712,w*.15,w*.073,w*.075);
     ball(ivory,s*w*.34,w*.152,w*.879,w*.025);
     ball(0x87512a,s*w*.535,-w*.22,w*.614,w*.167,w*.26,w*.126);
   }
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
