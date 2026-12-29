// Provincia Autonoma di Bolzano TransportNetwork CC0, exact source link
// 731501 (SS243, LOCATION=-1 ordinary road; source has no tunnel designation).
// Geographic evidence only: do not infer actual road elevation or roadbed.
export const SELLA_OPEN_SOURCE={id:731501,authority:'Provincia Autonoma di Bolzano',source:'p_bz-TransportNetwork:LinksSequences-Rendering',licence:'CC0',date:'2026-12-25',origin:[716527.4756763623,5155429.7860590685],transportSHA256:'63c318d1e8991a5b92619630d982e331e1fbc47e9611e6074d64d88f3599a3a0',tunnelInventorySHA256:'a57a50c81a507eb18f8f5a636250948ba6bac426a5b44ae401dbca1bf11141df',line:[[714687.78,5157902.82],[714703.49,5157919.97],[714719.84,5157934.09],[714748.1,5157950.76],[714804.77,5157973.94],[714816.84,5157978.39],[714869.07,5157988.39],[714880.52,5157993.32],[714893.99,5158006.78],[714908.43,5158028.73],[714926.73,5158056.36],[714935.74,5158065.54],[714949.7,5158073.07],[714964.68,5158082.06],[714966.674,5158083.548]]};
const segments=[];let total=0;for(let i=1;i<SELLA_OPEN_SOURCE.line.length;i++){const a=SELLA_OPEN_SOURCE.line[i-1],b=SELLA_OPEN_SOURCE.line[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);segments.push({a,dx,dz,length,start:total});total+=length;}
export function matchSellaOpenRoad(origin,x,z){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every((n,i)=>Number.isFinite(n)&&Math.abs(n-SELLA_OPEN_SOURCE.origin[i])<.001)||![x,z].every(Number.isFinite))return null;
 const xx=origin[0]+x,zz=origin[1]-z;if(xx<714685||xx>714969||zz<5157900||zz>5158086)return null;
 let best=null;for(const {a,dx,dz,length,start} of segments){const t=Math.max(0,Math.min(1,((xx-a[0])*dx+(zz-a[1])*dz)/(length*length))),d=Math.hypot(xx-a[0]-t*dx,zz-a[1]-t*dz);if(!best||d<best.distance)best={distance:d,station:start+t*length};}
 return best&&best.distance<=2&&best.station>=5&&best.station<=total-5?best:null;
}
export function planSellaOpenRoadRoofGuard(id,origin,points){
 if(!['sim-sellaronda-forward','sim-sellaronda-reverse'].includes(id)||!Array.isArray(points)||points.length<2||!Array.isArray(origin)||origin.length!==2||!origin.every((n,i)=>Number.isFinite(n)&&Math.abs(n-SELLA_OPEN_SOURCE.origin[i])<.001))return null;
 const rows=new Uint8Array(points.length-1);let sourceSpans=0,maxDistanceM=0;
 for(let i=0;i<rows.length;i++){
  const a=points[i],b=points[i+1];if(!a||!b)continue;
  // Sub-metre spacing also guards interior of each short rendered road chord.
  const length=Math.hypot(b.x-a.x,b.z-a.z);if(!(length>0&&length<=12))continue;
  if(!matchSellaOpenRoad(origin,a.x,a.z)||!matchSellaOpenRoad(origin,b.x,b.z))continue;
  const count=Math.max(2,2*Math.ceil(length/.5)),matches=[];let ok=true;
  for(let j=0;j<=count;j++){
   const t=j/count,m=matchSellaOpenRoad(origin,a.x+t*(b.x-a.x),a.z+t*(b.z-a.z));
   // 0.125 m covering radius of the sampled chord gives a strict <=2m bound.
   if(!m||m.distance>1.875||m.station<5.125||m.station>total-5.125){ok=false;break;}
   matches.push(m);
  }
  // At a source polyline corner the nearest projected chainage can jump
  // even when XY distance is continuous. Require longitudinal travel across
  // the whole span (not a perpendicular crossing), not a false pointwise
  // chainage-Lipschitz constraint. The sampled distance bound remains exact.
  const progress=ok?Math.abs(matches.at(-1).station-matches[0].station):0;
  if(ok&&progress>=length*.5&&progress<=length+4){rows[i]=1;sourceSpans++;maxDistanceM=Math.max(maxDistanceM,...matches.map(m=>m.distance+.125));}
 }
 return {isOpenSpan:i=>rows[i]===1,stats:{sourceSpans,maxDistanceM,sourceId:SELLA_OPEN_SOURCE.id,sourceRoadSupport:false,visualOnly:true}};
}

// Veneto DBP10K Elemento stradale, feature 131813 / OBJECTID 265116.
// SEDE=1 propria, FLG_ST=0 no underpass, TIPO_ELE=1 ordinary road.
// IODL 2.0. Only exact source vertices around two visually verified hairpins;
// no OSM coordinates or imagery reproduced. Source metadata and technical
// specification are retained below for audit and attribution.
export const CAMPOLONGO_OPEN_SOURCE={
 id:265116,feature:'c01070240012_elementostradale.131813',road:'SP244 Passo Campolongo',sede:1,flgSt:0,
 authority:'Regione del Veneto – L.R. n. 28/76 – Formazione della Carta Tecnica Regionale',
 licence:'IODL 2.0',source:'rv:c01070240012_elementostradale',
 metadata:'https://idt2.regione.veneto.it/geoportal/catalog/search/resource/details.page?uuid=r_veneto:c01070240012_ElementoStradale',
 specification:'https://municipium-images-production.s3-eu-west-1.amazonaws.com/s3/4544/allegati/c01070240023_giunzionestrad.pdf#page=6',
 sourceSHA256:'2a5a9058c4b2c7b37fd576d9a245fc0ae21cfdac6f52f1b40ef2bfc6baba0600',
 origin:[716527.4756763623,5155429.7860590685],
 windows:[
 {box:[4180,4222,932,987],sourceVertices:[45,56],line:[[720757.09145137,5154431.15546795],[720742.74010793,5154461.40469488],[720729.51167048,5154486.56433317],[720724.18191397,5154491.53664937],[720719.00015384,5154491.80646875],[720714.78153083,5154490.65386853],[720711.96127261,5154487.86482133],[720710.88090415,5154483.45468947],[720711.05091835,5154478.63493754],[720712.74065014,5154471.85769535],[720723.66033074,5154448.33859657],[720743.11155603,5154406.39817498]]},
 {box:[4125,4148,820,864],sourceVertices:[7,17],line:[[720681.90085423,5154630.40147075],[720674.19175333,5154619.23351983],[720666.36180873,5154609.10499239],[720661.27224913,5154600.86280027],[720659.30147132,5154593.16337433],[720660.20216175,5154586.57404447],[720662.40135889,5154581.26531075],[720670.54165651,5154576.27354887],[720681.67067708,5154572.51579518],[720697.91027948,5154569.93368678],[720705.30095525,5154566.8246617]]}
 ]
};
export const CAMPOLONGO_OPEN_ROUTES=Object.freeze(['sim-sellaronda-forward','sim-sellaronda-reverse','sim-sella-pordoi-campolongo-forward','sim-sella-campolongo-pordoi-reverse',
 'sim-combo-sella-sella-pordoi-campolongo',
 'sim-combo-sella-sella-pordoi-campolongo-return',
 'sim-combo-sella-pordoi-campolongo-gardena',
 'sim-combo-sella-pordoi-campolongo-gardena-return',
 'sim-combo-sella-gardena-sella-pordoi-campolongo',
 'sim-combo-sella-gardena-sella-pordoi-campolongo-return',
 'sim-combo-sella-sella-pordoi-campolongo-gardena',
 'sim-combo-sella-sella-pordoi-campolongo-gardena-return',
 'sim-combo-sella-pordoi-campolongo-gardena-sella',
 'sim-combo-sella-pordoi-campolongo-gardena-sella-return',
 'sim-combo-sella-sella-pordoi-campolongo-gardena-sella',
 'sim-combo-sella-sella-pordoi-campolongo-gardena-sella-return',
 'sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi',
 'sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi-return',
 'sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo',
 'sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo-return',
 'sim-sella-pass-pordoi-campolongo-forward'
]);
const campolongoWindows=CAMPOLONGO_OPEN_SOURCE.windows.map(({box,line})=>{
 let total=0;const segments=line.slice(1).map((b,i)=>{const a=line[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),s={a,dx,dz,length,start:total};total+=length;return s;});
 return {box,segments,total};
});
const campolongoOrigin=origin=>Array.isArray(origin)&&origin.length===2&&origin.every((n,i)=>Number.isFinite(n)&&Math.abs(n-CAMPOLONGO_OPEN_SOURCE.origin[i])<.001);
function campolongoMatch(origin,window,x,z){
 const xx=origin[0]+x,zz=origin[1]-z;
 let best=null;for(const {a,dx,dz,length,start} of window.segments){const t=Math.max(0,Math.min(1,((xx-a[0])*dx+(zz-a[1])*dz)/(length*length))),d=Math.hypot(xx-a[0]-t*dx,zz-a[1]-t*dz);if(!best||d<best.distance)best={distance:d,station:start+t*length};}
 return best;
}
export function planCampolongoOpenRoadRoofGuard(id,origin,points){
 if(!CAMPOLONGO_OPEN_ROUTES.includes(id)||!campolongoOrigin(origin)||!Array.isArray(points)||points.length<2)return null;
 const rows=new Uint8Array(points.length-1);let sourceSpans=0,maxDistanceM=0;
 const inside=(p,b)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&p.x>=b[0]&&p.x<=b[1]&&p.z>=b[2]&&p.z<=b[3];
 for(let i=0;i<rows.length;i++){
  const a=points[i],b=points[i+1],window=campolongoWindows.find(w=>inside(a,w.box)&&inside(b,w.box));if(!window)continue;
  const length=Math.hypot(b.x-a.x,b.z-a.z);if(!(length>0&&length<=12))continue;
  const count=Math.max(2,2*Math.ceil(length/.5)),matches=[];let ok=true;
  for(let j=0;j<=count;j++){const t=j/count,m=campolongoMatch(origin,window,a.x+t*(b.x-a.x),a.z+t*(b.z-a.z));
   // 0.125 m covering radius of the chord samples: entire span within 4.5 m
   // of the official (1:10,000) centerline, not a roadbed/elevation claim.
   if(!m||m.distance>4.375||m.station<5.125||m.station>window.total-5.125){ok=false;break;}matches.push(m);
  }
  const progress=ok?Math.abs(matches.at(-1).station-matches[0].station):0;
  if(ok&&progress>=length*.5&&progress<=length+4.5){rows[i]=1;sourceSpans++;maxDistanceM=Math.max(maxDistanceM,...matches.map(m=>m.distance+.125));}
 }
 return {isOpenSpan:i=>rows[i]===1,stats:{sourceSpans,maxDistanceM,sourceId:CAMPOLONGO_OPEN_SOURCE.id,sourceRoadSupport:false,visualOnly:true}};
}
// Preserve the independent historical BZ guard unchanged. The new Veneto
// scope is intentionally opt-out only in the synthetic native QA path.
export function planSellaVerifiedOpenRoofGuard(id,origin,points,{campolongo=true,gardena=true}={}){
 const bz=planSellaOpenRoadRoofGuard(id,origin,points),ve=campolongo?planCampolongoOpenRoadRoofGuard(id,origin,points):null;
 const ga=gardena?planGardenaOpenRoadRoofGuard(id,origin,points):null;
 if(!bz&&!ve&&!ga)return null;
 return {isOpenSpan:i=>!!(bz?.isOpenSpan(i)||ve?.isOpenSpan(i)||ga?.isOpenSpan(i)),stats:{...bz?.stats,campolongo:ve?.stats??null,gardena:ga?.stats??null}};
}
// The next two SS243 open-road clusters, and the original source link in
// matching sector/combination routes. All authoritative links are connected:
// 731501 ordinary -> 786165 bridge -> 663299 ordinary -> 657559 bridge
// -> 723686 ordinary. The two verified bridge decks are not overhead roofs.
// None of this changes a bridge mask, deck, road surface, support or terrain.
export const GARDENA_OPEN_SOURCE={
 authority:'Provincia Autonoma di Bolzano',source:'p_bz-TransportNetwork:LinksSequences-Rendering',licence:'CC0',
 date:'2026-12-25',origin:SELLA_OPEN_SOURCE.origin,transportSHA256:SELLA_OPEN_SOURCE.transportSHA256,
 bridgeInventorySHA256:'e81d5316d8f62c9ec693eccf966086238c9f5c6d1c550ffa209affcb74c9207f',
 tunnelInventorySHA256:SELLA_OPEN_SOURCE.tunnelInventorySHA256,
 transportLinks:[{id:731501,location:-1},{id:786165,location:1,bridgeInventoryId:4048664},{id:663299,location:-1},{id:657559,location:1,bridgeInventoryId:4048785},{id:723686,location:-1}],
 windows:[
  {box:[-1380,-1340,-3005,-2955],links:[723686],line:[[715129.9,5158367.32],[715156.88,5158394.79],[715175.4,5158421.25],[715182.39,5158437.39]]},
  {box:[-1590,-1508,-2740,-2630],links:[731501,786165,663299,657559,723686],line:[[714926.73,5158056.36],[714935.74,5158065.54],[714949.7,5158073.07],[714964.68,5158082.06],[714966.674,5158083.548],[714969.714,5158085.788],[714976.7,5158090.94],[715003.37,5158121.42],[715010.52,5158135.07],[715011.53,5158142.261],[715012.251,5158147.269],[715012.9,5158151.9],[715011.94,5158160.63],[715007.97,5158174.76],[715004.96,5158181.59]]},
  {box:[-1845,-1550,-2665,-2470],links:[731501],line:SELLA_OPEN_SOURCE.line}
 ]
};
export const GARDENA_OPEN_ROUTES=Object.freeze(['sim-sellaronda-forward','sim-sellaronda-reverse','sim-sella-gardena-sella-forward','sim-sella-sella-gardena-reverse','sim-combo-sella-gardena-sella-pordoi','sim-combo-sella-gardena-sella-pordoi-return','sim-combo-sella-campolongo-gardena-sella','sim-combo-sella-campolongo-gardena-sella-return','sim-combo-sella-gardena-sella-pordoi-campolongo','sim-combo-sella-gardena-sella-pordoi-campolongo-return','sim-combo-sella-pordoi-campolongo-gardena-sella','sim-combo-sella-pordoi-campolongo-gardena-sella-return','sim-combo-sella-campolongo-gardena-sella-pordoi','sim-combo-sella-campolongo-gardena-sella-pordoi-return','sim-combo-sella-sella-pordoi-campolongo-gardena-sella','sim-combo-sella-sella-pordoi-campolongo-gardena-sella-return','sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi','sim-combo-sella-pordoi-campolongo-gardena-sella-pordoi-return','sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo','sim-combo-sella-campolongo-gardena-sella-pordoi-campolongo-return','sim-sella-pass-sella-gardena-reverse']);
const gardenaWindows=GARDENA_OPEN_SOURCE.windows.map(({box,line})=>{
 let total=0;const segments=line.slice(1).map((b,i)=>{const a=line[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),s={a,dx,dz,length,start:total};total+=length;return s;});return {box,segments,total};
});
export function planGardenaOpenRoadRoofGuard(id,origin,points){
 if(!GARDENA_OPEN_ROUTES.includes(id)||!campolongoOrigin(origin)||!Array.isArray(points)||points.length<2)return null;
 const rows=new Uint8Array(points.length-1);let sourceSpans=0,maxDistanceM=0;
 const inside=(p,b)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&p.x>=b[0]&&p.x<=b[1]&&p.z>=b[2]&&p.z<=b[3];
 for(let i=0;i<rows.length;i++){
  const a=points[i],b=points[i+1];let match=null;
  for(const window of gardenaWindows){
   if(!inside(a,window.box)||!inside(b,window.box))continue;
   const length=Math.hypot(b.x-a.x,b.z-a.z);if(!(length>0&&length<=12))continue;
   const count=Math.max(2,2*Math.ceil(length/.5)),matches=[];let ok=true;
   for(let j=0;j<=count;j++){const t=j/count,m=campolongoMatch(origin,window,a.x+t*(b.x-a.x),a.z+t*(b.z-a.z));
    if(!m||m.distance>1.875||m.station<5.125||m.station>window.total-5.125){ok=false;break;}matches.push(m);
   }
   const progress=ok?Math.abs(matches.at(-1).station-matches[0].station):0;
   if(ok&&progress>=length*.5&&progress<=length+4){match=Math.max(...matches.map(m=>m.distance+.125));break;}
  }
  if(match!==null){rows[i]=1;sourceSpans++;maxDistanceM=Math.max(maxDistanceM,match);}
 }
 return {isOpenSpan:i=>rows[i]===1,stats:{sourceSpans,maxDistanceM,sourceIds:GARDENA_OPEN_SOURCE.transportLinks.map(x=>x.id),sourceRoadSupport:false,visualOnly:true}};
}