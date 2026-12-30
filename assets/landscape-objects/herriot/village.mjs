import {iron,wood,brass,ivory,ash,pi} from './workshop.mjs';
import {paints} from './buildings.mjs';
export const goods=['cheese','bread','greens','eggs','fruit','wool'];
export function village(b,id,i){
 const {box,ball,rod,hoop,rock,label,r,far}=b,c=paints[i];
 if(id==='lamp'){
   rod(iron,[0,0,0],[0,.65,0],.139,'metal',10,.094);rod(iron,[0,.65,0],[0,3.14,0],.072,'metal',8,.046);
   for(const y of [.12,.65,2.77,3.15])rod(iron,[0,y,0],[0,y+.056,0],y<1?.155:.084);
   rod(0xe4c889,[0,3.2,0],[0,3.74,0],.224,'glass',4,.316);
   for(let j=0;j<4;j++)rod(iron,[Math.cos(j*pi/2)*.217,3.19,Math.sin(j*pi/2)*.217],[Math.cos(j*pi/2)*.316,3.76,Math.sin(j*pi/2)*.316],.021);
   rod(iron,[0,3.74,0],[0,3.96,0],.384,'metal',4,.057);ball(iron,0,3.98,0,.063);
 }else if(id==='postbox'){
   rod(0x9b2017,[0,0,0],[0,1.31,0],.269,'metal',24);
   for(const y of [0,1.262])rod(y===0?iron:0x9b2017,[0,y,0],[0,y+.135,0],.314,'metal',24);
   ball(0x9b2017,0,1.391,0,.298,.092,.298);
   box(iron,0,1.145,.257,.324,.069,.047);
   label('G  R',0,.85,.276,.24,.21,0x97291c,brass);
   box(ivory,0,.541,.272,.159,.178,.018);
 }else if(id==='bench'||id==='table'){
   const seat=id==='bench',h=seat?.45:.76,d=seat?.48:.82;
   for(const s of [-1,1]){
     for(const z of [-1,1])box(wood,s*.674,h/2,z*d*.38,.065,h,.075,'grain');
     box(wood,s*.674,h-.06,0,.068,.12,d,'grain');
     if(seat)box(wood,s*.674,.7,-.204,.067,.516,.061,'grain');
   }
   for(let j=0;j<5;j++)box(wood,0,h,(j-2)*d/5,1.68,.041,d*.19,'grain');
   if(seat)for(let j=0;j<3;j++)box(wood,0,.624+j*.137,-.163,1.68,.111,.038,'grain');
   else for(const s of [-1,1]){
     rod(0xa3672b,[s*.412,h+.023,.1],[s*.412,h+.161,.1],.047,'glass');
     ball(ivory,s*.412,h+.166,.1,.049,.015,.049);
   }
 }else if(id==='flowerbox'||id==='pot'){
   const pot=id==='pot',w=pot?.35:1.41;
   if(pot)rod(ash,[0,0,0],[0,.47,0],.19,'stone',12,.343);
   else box(c,0,.167,0,1.52,.334,.38,'grain');
   for(let j=0;j<(far?10:43);j++){
     const x=(r()-.5)*w,z=(r()-.5)*.28,y=(pot?.49:.355)+r()*.115;
     rock(0x3f582b,x,y,z,.139,.161,.141,j);rock([0xb63648,0xe29d3c,0x895790,0xfcf5cc][(j+i)%4],x,y+.129,z,.079,.077,.081);
   }
 }else if(id==='stall'){
   for(const x of [-1.25,1.25])for(const z of [-.68,.68])box(wood,x,1.074,z,.071,2.148,.071,'grain');
   box(wood,0,.93,0,2.67,.083,1.49,'grain');
   for(let j=0;j<17;j++){
     const x=(j-8)*.16;
     box(wood,x,.447,.64,.154,.894,.071,'grain');
     for(const s of [-1,1])box(j%2?ivory:c,x,2.283,s*.458,.161,.041,.991,'plain',s*.357);
     box(j%2?ivory:c,x,2.019,.917,.161,.192,.036);
   }
 }else if(id==='crate'){
   for(const s of [-1,1])for(let j=0;j<3;j++){
     box(wood,0,.046+j*.099,s*.213,.56,.091,.026,'grain');
     box(wood,s*.274,.046+j*.099,0,.029,.091,.422,'grain');
   }
   box(wood,0,.017,0,.555,.034,.42,'grain');
 }else if(goods.includes(id)){
   if(id==='cheese')for(let j=0;j<3;j++)rod(j===1?0xe9a226:0xdfbe65,[0,j*.102,0],[0,j*.102+.101,0],.204-j*.021,'plain',16);
   else for(let j=0;j<12;j++){
     const x=(j%4-1.5)*.121,z=(Math.floor(j/4)-1)*.121;
     if(id==='bread'){if(j<4)ball(0xc78236,x,.079,0,.062,.081,.19)}
     else if(id==='greens')rock(j%2?0x4d7627:0x7d983f,x,.071,z,.081,.093,.079,j);
     else if(id==='wool')rock(ivory,x,.09,z,.122,.142,.118,j);
     else if(id==='eggs')ball(j%3?ivory:0xb98b62,x*.6,.042,z*.61,.032,.042,.032);
     else ball(j%3?0xb3371e:0xd9a542,x,.061,z,.063);
   }
 }else if(id==='basket'||id==='sack'){
   if(id==='sack'){
     ball(0xab865d,0,.31,0,.26,.33,.198);
     rod(0xa4885b,[0,.53,0],[0,.713,0],.082,'grain',10,.113);hoop(wood,0,.62,0,.096,.014,'y');
   }else{
     for(let j=0;j<10;j++)hoop(j%2?wood:0xb48651,0,.017+j*.031,0,.152+.009*j,.018,'y');
     hoop(wood,0,.304,0,.23,.023,'z',pi);
   }
 }else if(id==='churn'){
   rod(0xa09f92,[0,0,0],[0,.576,0],.19,'metal',18,.171);
   rod(0xb6b8ae,[0,.576,0],[0,.694,0],.172,'metal',18,.101);
   rod(0xbab9ad,[0,.69,0],[0,.786,0],.106,'metal',18);
   for(const y of [.032,.55,.788])hoop(0x656969,0,y,0,y>.6?.12:.183,.017,'y');
   for(const s of [-1,1])hoop(iron,s*.185,.529,0,.056,.011);
 }else if(id==='barrow'){
   hoop(iron,.55,.235,0,.217,.022);for(let j=0;j<6;j++)box(wood,.55,.235,0,.425,.026,.026,'grain',0,0,j*pi/6);
   for(const s of [-1,1]){
     rod(wood,[-.98,.701,s*.245],[.56,.235,s*.068],.037);
     rod(iron,[-.35,0,s*.175],[-.35,.49,s*.175],.025);
     box(wood,0,.62,s*.29,1.01,.294,.063,'grain',s*.22);
     box(wood,s*.47,.61,0,.063,.299,.57,'grain');
   }
   box(wood,0,.47,0,1.06,.062,.58);
 }else if(id==='hay'){
   for(let j=0;j<3;j++){
     const x=j===2?0:j-.5,y=j===2?.693:.231;
     box(0xca9f47,x,y,0,.966,.46,.647,'grain');
     for(const s of [-1,1])box(0x816432,x+s*.271,y,0,.019,.466,.651);
   }
 }else if(id==='bag'){
   box(0x502e20,0,.144,0,.45,.288,.202,'grain');
   box(brass,0,.221,.106,.056,.048,.025,'metal');
   hoop(iron,0,.29,0,.093,.018,'z',pi);
 }
}
