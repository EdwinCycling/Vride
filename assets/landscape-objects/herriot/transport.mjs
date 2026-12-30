import {pi,iron,ivory,brass,wood} from './workshop.mjs';
export const motors=['seven','eight','van','tractor','cart','roadster','carrier'];
export function transport(b,id,i){
 const {box,ball,rod,hoop,pivot,label,far}=b;
 const bike=id==='roadster'||id==='carrier',cart=id==='cart',tractor=id==='tractor',small=id==='seven',van=id==='van';
 const c=[0x213f35,0x55272a,0x223447,0x57534a][i],tyre=0x1e1e1c,metal=0xa9a59b;
 function wheel(x,z,r,thin=false){
   pivot('wheel:'+r+':'+x+':'+z,x,r,z,({rod,hoop})=>{
     const side=x<0?-1:1,thick=thin?.021:cart?.043:r*.215;
     hoop(cart?wood:tyre,0,0,0,r-thick,thick,'x');
     hoop(cart?iron:metal,0,0,0,cart?r-.013:r-1.82*thick,thin?.008:.015,'x');
     const hub=thin?.021:cart?.081:.118;
     rod(tractor?0xbe602a:metal,[-thick,0,0],[thick,0,0],hub,'metal',12);
     if(!thin&&!cart&&!far){
       rod(tractor?0x914726:0xd5ccae,[side*thick,0,0],[side*(thick+.028),0,0],.089,'metal',14,.072);
       for(let k=0;k<6;k++){
         const y=.091*Math.sin(k*pi/3),z=.091*Math.cos(k*pi/3);
         rod(iron,[side*thick,y,z],[side*(thick+.012),y,z],.011,'metal',6);
       }
     }
     if(!far)for(let j=0;j<(thin?24:12);j++){
       const a=j*pi/(thin?12:6);
       rod(cart?wood:metal,[side*thick*.6,0,0],[0,(r-thick*1.52)*Math.sin(a),(r-thick*1.52)*Math.cos(a)],thin?.002:cart?.019:.014,'metal',5);
     }
   });
 }
 if(bike){
   const f=id==='carrier'?.74:.563;
   for(const z of [-.54,f])wheel(0,z,.354,true);
   const p=[[-.54,.354],[-.186,.852],[0,.301],[f-.178,.843],[f-.144,.675],[f,.354]];
   for(const [a,d] of [[0,1],[0,2],[1,2],[1,3],[2,4],[3,4],[4,5]])rod(iron,[0,p[a][1],p[a][0]],[0,p[d][1],p[d][0]],a===0?.011:.019,'metal');
   rod(iron,[0,.82,-.18],[0,1.012,-.24],.015);ball(0x563526,0,1.026,-.213,.094,.035,.141);
   rod(metal,[0,.79,f-.16],[0,1.07,f-.136],.016);
   rod(metal,[-.27,1.07,f-.136],[.27,1.07,f-.136],.014);
   hoop(iron,.04,.301,0,.108,.009,'x');
   for(const s of [-1,1]){
     rod(iron,[.04,.354,-.54],[.04,.301+s*.105,0],.006);
     box(iron,s*.095,.301+s*.153,0,.102,.018,.065);
     rod(metal,[s*.04,.301,0],[s*.04,.301+s*.153,0],.009);
     rod(wood,[s*.25,1.07,f-.136],[s*.25,1.048,f-.244],.022);
   }
   if(id==='carrier'){
     box(wood,0,.782,f+.046,.525,.043,.402);
     for(const s of [-1,1]){
       rod(iron,[s*.064,.35,f],[s*.19,.77,f+.14],.01);
       for(const y of [.84,.945]){
         box(wood,.254*s,y,f+.046,.021,.082,.402,'grain');
         box(wood,0,y,f+.239*s+.046,.51,.082,.021,'grain');
       }
     }
   }return;
 }
 if(cart){
   for(const s of [-1,1]){
     wheel(s*.777,-.49,.568);
     rod(wood,[s*.612,.713,.364],[s*.512,.924,2.93],.044);
     for(let j=0;j<4;j++)box(wood,s*.634,.78+j*.111,-.42,.067,.095,1.91,'grain');
     for(const z of [-1.25,.39])box(wood,s*.664,.966,z,.066,.562,.064);
   }
   rod(iron,[-.81,.567,-.49],[.81,.567,-.49],.059);
   box(wood,0,.679,-.42,1.39,.116,1.99,'grain');box(wood,0,.954,-1.34,1.22,.526,.058,'grain');return;
 }
 const axle=small?.954:1.174,t=small?.589:.71,R=small?.333:.376;
 for(const s of [-1,1]){
   for(const j of [-1,1]){
     const radius=tractor?(j<0?.69:.375):R;
     wheel(s*t,j*axle,radius);
     if(!tractor||j<0){
       for(let k=0;k<14;k++){
         const a=(k+.5)*pi/14;
         box(iron,s*t,radius+(radius+.058)*Math.sin(a),j*axle+(radius+.058)*Math.cos(a),tractor?.362:.262,.054,(radius+.078)*.254,'metal',a-pi/2);
       }
     }
   }
   if(!tractor)box(iron,s*t,.331,0,.293,.051,1.48,'metal');
 }
 if(tractor){
   box(0x526040,0,.751,.41,.742,.613,1.722,'metal');
   for(let j=0;j<8;j++)box(iron,0,.644+j*.045,1.276,.612,.018,.034);
   box(iron,0,.647,-.315,1.14,.186,1.69);ball(iron,0,1.038,-.935,.256,.068,.246);
   for(const s of [-1,1])rod(iron,[-.76,s<0?.69:.375,s*axle],[.76,s<0?.69:.375,s*axle],.093);
   rod(iron,[.22,1,.688],[.22,1.94,.688],.05,'metal');
   rod(iron,[0,.918,-.356],[0,1.287,-.584],.027);hoop(iron,0,1.287,-.584,.192,.019,'y');
   return;
 }
 const W=t*1.77,h=small?1.54:1.73,zRear=small?-1.446:-1.791;
 box(iron,0,.412,0,2*t-.07,.182,2*axle+.77);
 box(c,0,.746,zRear*.42,W,.605,-zRear+.257,'metal');
 box(c,0,.763,axle-.08,W*.673,.55,axle+.28,'metal');
 ball(c,0,1.022,axle-.08,W*.339,.095,axle*.61,'metal');
 const front=1.5*axle+.06;
 box(metal,0,.765,front,W*.595,.609,.085,'metal');
 for(let j=-7;j<=7;j++)box(iron,j*W*.034,.777,front+.048,.022,.538,.014);
 rod(metal,[0,1.069,front],[0,1.16,front],.025);
 box(0x374850,0,(h+1)/2,.253,W*.958,h-1,.035,'glass',-.139);
 box(iron,0,(h+1)/2,.29,.031,h-1,.04,'metal',-.139);
 const len=.27-zRear;
 box(iron,0,h,(.27+zRear)/2,W+.071,.091,len+.052,'metal');
 ball(iron,0,h+.033,(.27+zRear)/2,W*.54,.094,len*.519);
 box(c,0,(h+1)/2,zRear,W,h-1,.094,'metal');box(0x364755,0,h-.28,zRear-.051,W*.65,.271,.021,'glass');
 for(const s of [-1,1]){
   box(0x3c535e,s*W*.484,(h+1)/2,(.27+zRear)/2,.045,h-1,len,'glass');
   for(const z of [.245,-.608,zRear])box(c,s*W*.49,(h+1)/2,z,.074,h-1,.094,'metal');
   box(metal,s*W*.519,.972,-.445,.029,.041,.14,'metal');
   ball(iron,s*t*.79,.885,front-.115,.142,.144,.171);
   rod(metal,[s*t*.79,.885,front-.031],[s*t*.79,.885,front+.069],.133,'metal',18);
   ball(ivory,s*t*.79,.885,front+.078,.114,.114,.037,'glass');
   for(let k=0;k<9;k++)box(iron,s*W*.338,.827,.733+k*.052,.025,.253,.023);
   box(0x8e190e,s*t*.709,.615,zRear-.078,.127,.072,.054,'glass');
 }
 box(metal,0,.389,front+.168,2*t+.214,.094,.078,'metal');
 box(iron,0,.485,front+.098,.545,.156,.036);
 if(!far){
   // Pair the bonnet and running-board trim with the upright radiator shell.
   box(metal,0,1.112,axle-.08,.018,.018,axle*1.12,'metal');
   box(metal,0,.776,front+.064,.019,.545,.015,'metal');
   ball(brass,0,1.137,front,.042,.022,.042,'metal');
   label(['YK 374','NW 681','WR 903','UG 561'][i],0,.485,front+.119,.524,.131,0x151515,ivory);
   for(const side of [-1,1]){
     const x=side*W*.505;
     box(metal,x,1.021,-.156,.027,.022,.81,'metal');
     box(metal,x,h-.056,-.156,.029,.019,.81,'metal');
     box(iron,x,.729,-.57,.013,.554,.014);
     box(metal,x,.49,-.151,.027,.026,.851,'metal');
     box(metal,side*(t+.14),.342,0,.02,.036,1.47,'metal');
     box(metal,side*W*.334,.978,axle-.018,.019,.026,axle*.91,'metal');
     rod(metal,[x,1.064,.202],[side*t*1.115,1.224,.28],.012,'metal');
     rod(metal,[side*t*1.115,1.224,.28],[side*t*1.115,1.224,.309],.061,'metal',12);
     rod(iron,[side*.19,1.054,.277],[side*.31,h-.13,.242],.011);
     rod(metal,[side*t*.79,.885,front-.16],[side*t,.61,front-.184],.021,'metal');
     box(metal,side*t*.66,.405,front+.163,.063,.224,.082,'metal');
     if(!van){
       box(metal,x,1.021,(zRear-.62)/2,.027,.025,-zRear-.62,'metal');
       box(metal,x,.973,-.743,.037,.034,.128,'metal');
     }
   }
 }
 if(van){
   box(c,0,1.205,-1.24,1.473,1.546,1.29,'metal');
   if(!far){
     box(iron,0,1.205,-1.89,.018,1.497,.016);
     for(const side of [-1,1]){
       for(const y of [.647,1.716])box(metal,side*.653,y,-1.897,.132,.052,.022,'metal');
       box(metal,side*.059,1.106,-1.9,.026,.163,.028,'metal');
       box(iron,side*.692,.555,-1.908,.078,.152,.036);
       ball(0x9d251b,side*.692,.563,-1.927,.033,.048,.014,'glass');
     }
   }
   for(const s of [-1,1])label(i%2?'VETERINARY|SURGERY':'DALES|BAKERY',s*.741,1.536,-1.245,1.1,.54,c,ivory,s*pi/2);
 }else{
   hoop(tyre,0,.947,zRear-.15,.283,.071);
   rod(iron,[0,.947,zRear],[0,.947,zRear-.204],.134,'metal');
 }
}
