// One connected village centre. All coordinates are authored vRide metres.
// The square is terrain material; only the listed library assets are mounted.
const square=Object.freeze({x:-14982.45455,z:-13223.50964,yaw:.37547,y:221.6,
  width:20,depth:10,margin:0,feather:2,roundBlend:true,group:'darrowby-crossroads',role:'surface',
  anchor:'darrowby-crossroads-green',
  access:{x:-14976.12212,z:-13207.73342,y:221.55867},accessInner:2.2,accessOuter:3.2,accessTail:1.5});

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
export const DARROWBY_CROSSROADS_SITES=Object.freeze([
  shared('baker','baker',-14993.56433,-13229.87932,1,[6.94,9.653],plazaRoad),
  shared('grocer','grocer',-14986.48836,-13233.74333,2,[7.44,9.053],plazaRoad),
  shared('corner','corner',-14978.11534,-13237.04372,0,[8.84,9.819],plazaRoad),
  home('dales-west','cottage',1,'dales-road',36,-1,-15031.30276,-13179.76734,223.58,-2.83004,
    -15034.36809,-13189.28594,223.80438),
  home('dales-east','terrace',2,'dales-road',55,1,-15055.56521,-13192.88832,225.23,.31881,
    -15052.43083,-13183.39223,224.69202),
  home('askrigg-west','corner',2,'askrigg-road',1956.87143,1,-15023.85214,-13235.72537,222.81,2.04072,
    -15014.93612,-13240.25357,222.459),
  home('askrigg-east','cottage',0,'askrigg-road',1945.87143,-1,-15011.75758,-13255.06425,222,-1.02306,
    -15020.29466,-13249.85673,222.44852),
  home('market-north','cottage',2,'market-road',911.75627,-1,-14949.10989,-13211.92618,220.35,-2.44711,
    -14955.50976,-13219.61003,220.77571),
  home('market-south','terrace',0,'market-road',903.75627,1,-14957.00363,-13231.93621,220.67,.81852,
    -14949.70229,-13225.10318,220.5334),
  home('access-cottage','cottage',3,'access',2121.77613,1,-14971.68970,-13170.19227,220.97,-.68702,
    -14979.30056,-13160.91462,222.65605,{accessOuter:8,accessTail:5}),
  scene('conversation','neighbours',-14976.11200,-13229.23432,.37547,2.852,1.931),
  scene('produce','produce',-14990.36240,-13220.39261,.37547,4.754,3.321)
]);

// Short field walls sit behind the houses, leaving all doors and the junction
// sight triangle open. Their actual ground contact is checked by safeWall.
export const DARROWBY_CROSSROADS_WALLS=Object.freeze([
  ['dales-road',36,-20,9,'dales-wall'],['dales-road',55,20,9,'dales-garden'],
  ['askrigg-road',1956.87143,20,9,'askrigg-wall'],['market-road',903.75627,20,9,'market-wall']
]);
