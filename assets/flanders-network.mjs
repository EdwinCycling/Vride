import {smoothRoutePolyline,routePolylineLength} from './world-route-geometry.js';

// The network is an authored virtual interpretation of the named Flemish hills.
// Coordinates and heights are designed world metres. They are not surveyed GPX.
export const FLANDERS_NETWORK_REVISION='flanders-network-v1';
const O=[5031.25-881.14*20,-464.39-214.82*20];
const atlas=([x,z])=>[(x-O[0])/20,(z-O[1])/20];
const nodes=[
 ['s0',5600,2750,72],['t0',6070,2750,104],
 ['s1',6400,2770,72],['t1',6930,2780,110],
 ['s2',7060,3010,67],['t2',7370,3460,137],
 ['s3',7380,3710,74],['t3',7390,4520,140],
 ['s4',7180,4800,77],['t4',6640,4790,120],
 ['s5',6310,4800,70],['t5',5650,4780,108],
 ['s6',5360,4680,70],['t6',5220,3910,127],
 ['s7',5240,3610,66],['t7',5260,2880,123],
 ['k-base',5700,3630,70],['k-top',6910,4080,128],
 ['farm-a',5790,3090,82],['farm-b',6070,4480,78],['farm-c',6910,4550,83]
];
const hills=[
 ['molenberg','Molenberg',4.4,0.84,1],
 ['taaienberg','Taaienberg',4.0,0.08,0.92],
 ['koppenberg','Koppenberg',3.3,0.02,0.98],
 ['berendries','Berendries',5.3,0.15,0.68],
 ['valkenberg','Valkenberg',5.0,0.12,0.78],
 ['steenbeekdries','Steenbeekdries',4.1,0.20,0.93],
 ['berg-ten-houte','Berg Ten Houte',4.8,0.12,0.70],
 ['kanarieberg','Kanarieberg',5.0,0.18,0.65]
];
// Interior controls keep each road physically distinct. Connections terminate
// at real graph junctions, including the three short private farm lanes.
const roads=[
 ['molenberg','s0','t0',[[5750,2715],[5920,2730]]],
 ['link-0','t0','s1',[[6210,2790]]],
 ['taaienberg','s1','t1',[[6540,2720],[6750,2710],[6850,2760]]],
 ['link-1','t1','s2',[[7040,2810],[7110,2890]]],
 ['koppenberg','s2','t2',[[7190,3110],[7300,3280]]],
 ['link-2','t2','s3',[[7220,3500],[7160,3580],[7250,3660]]],
 ['berendries','s3','t3',[[7310,3910],[7310,4180],[7380,4370]]],
 ['link-3','t3','s4',[[7380,4640],[7320,4740]]],
 ['valkenberg','s4','t4',[[7020,4840],[6810,4840]]],
 ['link-4','t4','s5',[[6540,4740],[6410,4740]]],
 ['steenbeekdries','s5','t5',[[6140,4840],[5890,4820]]],
 ['link-5','t5','s6',[[5500,4780]]],
 ['berg-ten-houte','s6','t6',[[5420,4490],[5350,4280],[5250,4110]]],
 ['link-6','t6','s7',[[5390,3860],[5410,3730],[5330,3650]]],
 ['kanarieberg','s7','t7',[[5160,3450],[5170,3240],[5240,3060]]],
 ['link-7','t7','s0',[[5390,2770],[5490,2720]]],
 ['kruisberg','k-base','k-top',[[5880,3870],[6130,4060],[6420,4170],[6660,4200],[6850,4170]]],
 ['cross-west','s7','k-base',[[5400,3560],[5570,3580]]],
 ['cross-south','k-top','s4',[[7010,4340],[7100,4590]]],
 ['cross-north','k-top','t1',[[6790,3810],[6780,3480],[6870,3140]]],
 ['farm-a-lane','s0','farm-a',[[5630,2900],[5720,3050]]],
 ['farm-b-lane','s5','farm-b',[[6230,4640],[6140,4530]]],
 ['farm-c-lane','s4','farm-c',[[7080,4730],[6980,4600]]]
];
const hillById=new Map(hills.map((h,i)=>[h[0],{name:h[1],width:h[2],stoneFrom:h[3],stoneTo:h[4],index:i}]));
hillById.set('kruisberg',{name:'Kruisberg / Hotond',width:5.4,stoneFrom:.12,stoneTo:.30,index:8});
const linkNames=['Dorpsweg Molenberg','Landweg Taaienberg','Holweg Koppenberg','Holle weg Berendries',
 'Kamweg Valkenberg','Veldweg Steenbeekdries','Boerenweg Kanarieberg','Dorpsstraat noord'];
const nodeLabels=Object.fromEntries(hills.map((h,i)=>['s'+i,'Begin '+h[1]]));
for(let i=0;i<hills.length;i++)nodeLabels['t'+i]='Top '+hills[i][1];
Object.assign(nodeLabels,{'k-base':'Begin Kruisberg','k-top':'Top Kruisberg',
 'farm-a':'Hof noord','farm-b':'Hof zuidwest','farm-c':'Hof zuidoost'});
const id=s=>'flanders-net-'+s;
const pointById=new Map(nodes.map(([name,x,z,y])=>[name,[x,z,y]]));
pointById.set('access',[9408.45,5039.21,72.6]);
const accessControls=[[9458,4689],[9408,4514],[9283,4389],[8958,4214],[8208,4089],[7458,3739]];
function makeRoad(name,from,to,via){
 const a=pointById.get(from),b=pointById.get(to),controls=[[a[0],a[1]],...via,[b[0],b[1]]];
 const points=smoothRoutePolyline(controls,{maxPointSpacingMeters:4}),length=routePolylineLength(points);
 const hill=hillById.get(name),base=hill?0:Math.min(5,length/80);
 const count=Math.max(3,Math.ceil(length/25));
 const profile=Array.from({length:count+1},(_,i)=>{
  const t=i/count,curve=hill?.8*t+.2*(t*t*(3-2*t)):t;
  const wave=hill?0:Math.sin(Math.PI*t)*base;
  return [t*length,a[2]+(b[2]-a[2])*curve+wave];
 });
 const origin=controls[0];
 return {id:id(name),name:hill?.name??(name.startsWith('link-')?linkNames[Number(name.slice(5))]:({'cross-west':'Westelijke veldweg','cross-south':'Zuidelijke kamweg','cross-north':'Noordelijke kamweg','access':'Verbindingsweg Vlaanderen'}[name]??name)),from:from==='access'?'tuesday-flanders-start':id(from),to:id(to),
  kind:hill?'designed-climb':'connector',lengthMeters:length,geometryNativeExact:true,
  geometryPoints:points.map(([x,z])=>[x-origin[0],z-origin[1]]),mapPoints:controls.map(atlas),
  elevationProfile:profile,landscape:'Flanders Vlaanderen',geographicSource:'designed',
  flandersNetwork:true,roadWidthMeters:name.startsWith('farm-')?3.2:hill?.width??5.8,
  ...(!hill?{roadFinish:'weathered-asphalt'}:{}),
  ...(hill?{climb:{id:name,name:hill.name,startMeters:0,summitMeters:length},
   flandersRoad:{width:hill.width,stoneFrom:hill.stoneFrom,stoneTo:hill.stoneTo}}:{})};
}
export function addFlandersNetworkGraph(graph){
 for(const [name,x,z,y] of nodes){const [ax,ay]=atlas([x,z]);graph.nodes.push({
  id:id(name),name:nodeLabels[name]??name,kind:name.startsWith('farm')?'end':'junction',
  x:ax,y:ay,elevationMeters:y,worldPosition:[x,z]});}
 graph.segments.push(...roads.map(([name,from,to,via])=>makeRoad(name,from,to,via)));
 graph.segments.push(makeRoad('access','access','s3',accessControls));
 // The free-ride navigator uses the same physical junctions as the curated loops.
 // Keep the existing source node out of the authored geometry junction list.
 // Register its free-ride choice in the runtime after source geometry is built.
 for(const node of nodes.map(n=>id(n[0]))){
  if(graph.junctions.some(j=>j.id===node))continue;
  graph.junctions.push({id:node,flandersNetworkJunction:true});
 }
}
const ring=Array.from({length:8},(_,i)=>[id(hills[i][0]),id('link-'+i)]).flat();
const invert=t=>t.startsWith('-')?t.slice(1):'-'+t;
const reverse=edges=>[...edges].reverse().map(invert);
const rotate=(edges,start)=>{const i=edges.indexOf(start);return [...edges.slice(i),...edges.slice(0,i)];};
const north=[id('kanarieberg'),id('link-7'),id('molenberg'),id('link-0'),id('taaienberg'),
 '-'+id('cross-north'),'-'+id('kruisberg'),'-'+id('cross-west')];
const south=[id('cross-west'),id('kruisberg'),id('cross-south'),...ring.slice(8,14)];
const central=[id('cross-west'),id('kruisberg'),id('cross-north'),...ring.slice(3,14)];
const original=['tuesday-flanders-route','tuesday-flanders-close'];
const grand=['-'+id('access'),...original,id('access'),...rotate(ring,id('berendries'))];
const raceLink=['-'+id('access'),...original,id('access')];
const dwars=['-link-2','-koppenberg','-link-1','-taaienberg','-link-0','-molenberg','-link-7','-kanarieberg']
 .map(s=>'-'+id(s.slice(1))).concat([id('cross-west'),id('kruisberg'),id('cross-south'),'-'+id('link-3'),'-'+id('berendries')]);
export const FLANDERS_NETWORK_CIRCUITS=Object.freeze([
 ...[
  ['north','Noordlus','Kanarieberg, Molenberg en Taaienberg, met de Kruisberg in afdaling.',id('s7'),north],
  ['south','Zuidlus','Kruisberg/Hotond, Valkenberg, Steenbeekdries en Berg Ten Houte.',id('s7'),south],
  ['central','Heuvellus','Kruisberg/Hotond, Koppenberg, Berendries en de zuidelijke hellingen.',id('s7'),central],
  ['classics','Noord & zuid','Twee verbonden lussen over Kanarieberg, Molenberg, Taaienberg en de zuidelijke heuvels.',id('s7'),[...north,...south]],
  ['double','Kernronde × 2','Twee volledige ronden over de acht hellingen en hun verbindingswegen.',id('s3'),[...rotate(ring,id('berendries')),...rotate(ring,id('berendries'))]],
  ['all','Kernronde · 8 hellingen','De ontworpen kernronde met acht Vlaamse hellingen.',id('s3'),rotate(ring,id('berendries'))],
  ['grand','Ronde van Vlaanderen · heuvelnetwerk','Geïnspireerd op de Ronde. De bestaande Kwaremont- en Paterbergronde plus de acht ontworpen hellingen via een verbindingsweg.',id('s3'),grand],
  ['e3','E3 Classic · kasseienlus','Geïnspireerd op de E3. Oude Kwaremont en Paterberg worden verbonden met Kruisberg, Koppenberg en Berendries.',id('s3'),[...raceLink,...rotate(central,id('berendries'))]],
  ['dwars','Dwars door Vlaanderen · heuvelrit','Geïnspireerd op Dwars door Vlaanderen. Via de bestaande Vlaamse ronde naar Taaienberg, Molenberg, Kanarieberg en Kruisberg.',id('s3'),[...raceLink,...dwars]]
 ].flatMap(([key,name,description,start,edges])=>[
  {id:'flanders-network-'+key,name:'Vlaanderen · '+name,category:'hills',region:'Vlaanderen',countryCodes:['BE'],
   geographicSource:'designed',start,description:description+' Virtueel ontworpen wegdelen.',edges},
  {id:'flanders-network-'+key+'-reverse',name:'Vlaanderen · '+name+' · terug',category:'hills',region:'Vlaanderen',countryCodes:['BE'],
   geographicSource:'designed',start,description:'Dezelfde omloop in tegengestelde richting. '+description,edges:reverse(edges)}
 ])
]);
