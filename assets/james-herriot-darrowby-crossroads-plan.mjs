import {HERRIOT_EDGES} from './james-herriot-world.mjs';
// One connected village centre. All coordinates are authored vRide metres.
// The square is terrain material; only the listed library assets are mounted.
const square=Object.freeze({x:-14982.45455,z:-13223.50964,yaw:.37547,y:221.6,
  width:20,depth:10,margin:2.55,feather:4,roundBlend:true,group:'darrowby-crossroads',role:'surface',
  anchor:'darrowby-crossroads-green',
  access:{x:-14976.12212,z:-13207.73342,y:221.55867},accessInner:5.7,accessOuter:8.1,accessTail:1.5});

// Houses and wall on the Askrigg arm are fixed relative to the Darrowby junction.
const askriggRoadLength=HERRIOT_EDGES.find(e=>e.id==='herriot-askrigg-road').lengthMeters;
const plazaRoad={segment:'herriot-market-road',station:935.6502};
const shared=(asset,anchor,x,z,variant,dimensions,route,extra={})=>({
  ...route,anchor:'darrowby-crossroads-'+anchor,asset,variant,role:'building',habitat:'village',
  group:'darrowby-crossroads',x,z,yaw:.37547,y:221.6,
  width:dimensions[0],depth:dimensions[1],margin:1.5,feather:4,roundBlend:true,...extra});
const home=(anchor,asset,variant,segment,station,side,x,z,y,yaw,ax,az,ay,extra={})=>({
  anchor:'darrowby-crossroads-'+anchor,asset,variant,segment:'herriot-'+segment,station,side,
  role:'building',habitat:'village',group:'darrowby-crossroads',x,z,y,yaw,
  width:asset==='corner'?8.84:asset==='terrace'?7.612:8.51,
  depth:asset==='corner'?9.819:asset==='terrace'?9.916:9.593,
  margin:1.5,feather:4,roundBlend:true,access:{x:ax,z:az,y:ay+.15},
  accessInner:1.8,accessOuter:4.5,accessTail:1.5,...extra});
const scene=(asset,anchor,x,z,yaw,width,depth)=>({...plazaRoad,
  anchor:'darrowby-crossroads-'+anchor,asset,role:'decor',habitat:'market',
  group:'darrowby-crossroads',x,z,y:221.6,yaw,width,depth,margin:.2,feather:1,roundBlend:true});

export const DARROWBY_CROSSROADS_SURFACE=square;
const frontages=Object.freeze([
  shared('baker','baker',-14993.56433,-13229.87932,1,[6.94,9.653],plazaRoad),
  shared('grocer','grocer',-14986.48836,-13233.74333,2,[7.44,9.053],plazaRoad),
  shared('corner','corner',-14977.12,-13239.41,0,[8.84,9.819],plazaRoad),
  home('dales-west','cottage',1,'dales-road',36,-1,-15031.30276,-13179.76734,223.58,-2.83004,
    -15034.36809,-13189.28594,223.80438),
  home('dales-east','terrace',2,'dales-road',55,1,-15055.56521,-13192.88832,225.01,.31881,
    -15052.43083,-13183.39223,224.69202),
  home('askrigg-west','corner',2,'askrigg-road',askriggRoadLength-43,1,-15023.85214,-13235.72537,222.81,2.04072,
    -15014.93612,-13240.25357,222.459),
  home('askrigg-east','cottage',0,'askrigg-road',askriggRoadLength-54,-1,-15011.75758,-13255.06425,222,-1.02306,
    -15020.29466,-13249.85673,222.44852),
  home('market-north','cottage',2,'market-road',911.75627,-1,-14949.10989,-13211.92618,220.35,-2.44711,
    -14955.50976,-13219.61003,220.77571),
  home('market-south','terrace',0,'market-road',903.75627,1,-14957.00363,-13231.93621,220.67,.81852,
    -14949.70229,-13225.10318,220.5334),
  home('access-cottage','cottage',3,'access',2121.77613,1,-14971.68970,-13170.19227,220.97,-.68702,
    -14979.30056,-13160.91462,222.65605,{accessOuter:8,accessTail:5}),
  scene('conversation','neighbours',-14974.437,-13229.894,.37547,2.852,1.931),
  scene('produce','produce',-14990.36240,-13220.39261,.37547,4.754,3.321)
]);

// Short field walls sit behind the houses, leaving all doors and the junction
// sight triangle open. Their actual ground contact is checked by safeWall.
export const DARROWBY_CROSSROADS_WALLS=Object.freeze([
  ['dales-road',36,-20,9,'dales-wall'],['dales-road',55,20,9,'dales-garden'],
  ['askrigg-road',askriggRoadLength-43,20,9,'askrigg-wall'],['market-road',903.75627,20,9,'market-wall']
]);

// Offsets in metres from the host facade. Positive v faces the street.
// Keep the centre of each front garden open for its entrance path.
const dressing=[
 ['green','post','postbox',-9,3.8,0.4],
 ['green','baker-light','lamp',-6.3,3.7,0],
 ['green','bicycle','roadster',-7.36,-3.7,1.46],
 ['green','hamper','basket',-6.43,2.21,0],
 ['green','baker-pot','pot',-9.86,-3.66,0],
 ['green','flowers','flowerbox',2.51,-4.4,0],
 ['green','parcel','crate',2.86,-2.72,-0.3],
 ['green','gossip-bench','bench',8.4,-0.79,-0.08],
 ['green','east-light','lamp',10.25,4.14,0],
 ['green','delivery','carrier',8.86,1.43,-0.31],
 ['green','clerk','shopkeeper',2.99,1.1,-1.62],
 ['market-north','unload','crate',-9.83,-2.5,0],
 ['market-north','unload-two','sack',-10.95,-1.41,0.2],
 ['market-south','seated','bench',-9,0.74,1.57],
 ['market-south','player','resident',-8.7,2.8,0.8],
 ['access-cottage','grass','grass',2.49,-8.4,0.12,'pasture'],
 ['green','shopping','farmwife',-2.44,1.1,-1.77],
 ['green','buyer','visitor',2.99,-0.48,1.81],
 ['dales-west','west-hedge','hedge',-6.13,1.8,1.57],
 ['market-south','west-rose','pot',-8.5,-1.24,0.2],
 ['dales-east','east-birch','birch',8.89,0.8,0],
 ['askrigg-west','west-milk','milkDelivery',6.3,2.1,0.6,'farm'],
 ['askrigg-west','farm-dog','collie',6.58,-1.62,-1.24,'farm'],
 ['askrigg-west','cart','wagon',9.81,0.4,0.1,'farm'],
 ['askrigg-east','ash-hedge','hedge',6.03,2.63,1.57],
 ['askrigg-east','garden','shrub',-10.04,4.16,0],
 ['market-south','yard-lamp','lamp',-6.1,3.8,0],
 ['market-south','yard-cycle','roadster',-7,1.33,0.21],
 ['market-south','yard-wall','flowerbox',-8.19,-2.62,0],
 ['market-north','bakery-van','van',-6.82,1.43,0.2],
 ['market-north','north-tree','birch',8.58,1.42,0.15],
 ['market-north','north-visitor','visitor',-6.07,4.79,-0.64],
 ['access-cottage','yard-barrow','barrow',4.65,-6.79,0.21,'farm'],
 ['access-cottage','yard-churn','churn',5.38,-8.6,-0.29,'farm'],
 ['access-cottage','yard-farmer','farmer',5.19,5.27,-1.6],
 ['access-cottage','orchard','birch',8.45,0.79,0],
 ['access-cottage','meadow','meadow',-5.89,1.04,0,'pasture'],
 ['access-cottage','sheep','swaledale',-3.3,-7.42,0.42,'pasture'],
 ['access-cottage','lamb','lamb',-0.83,-7.79,-0.64,'pasture'],
 ['access-cottage','pasture-wall','wallLow',0,-10.65,0,'farm']
];
function furnish([host,name,asset,u,v,turn,habitat='village']){
 const p=host==='green'?square:frontages.find(q=>q.anchor==='darrowby-crossroads-'+host);
 const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
 return {...(host==='green'?plazaRoad:{segment:p.segment,station:p.station,side:p.side}),
   anchor:'darrowby-crossroads-'+name,asset,habitat,role:'decor',group:square.group,
   x:p.x+c*u+s*v,z:p.z-s*u+c*v,yaw:p.yaw+turn};
}
export const DARROWBY_CROSSROADS_PADS=frontages;
export const DARROWBY_CROSSROADS_SITES=Object.freeze([...frontages,...dressing.map(furnish)]);

// Small level yards at the sides of houses. Only these areas change the ground.
// Keep loose props out of the terrain patch list.
export const DARROWBY_YARDS=[
 ['market-north',-8.5,0,7.8,9],
 ['askrigg-west',8.9,0,8.2,9],
 ['access-cottage',0,-9,13,7.5],
 ['market-south',-7.5,0,6.6,8]
].map(([host,u,v,width,depth])=>{
 const p=frontages.find(q=>q.anchor==='darrowby-crossroads-'+host),c=Math.cos(p.yaw),s=Math.sin(p.yaw);
 return {group:square.group,anchor:p.anchor+'-yard',role:'yard',x:p.x+c*u+s*v,z:p.z-s*u+c*v,
   y:p.y,yaw:p.yaw,width,depth,margin:.35,feather:3,roundBlend:true};
});
