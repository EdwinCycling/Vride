// Each leg refers to an existing virtual road. Opposite directions use the
// separately generated source where available. No connection between regions
// is inferred. All joins are checked against the actual road coordinates.
const pairs=[
 ['coast-hoeken-noordwijk','coast-noordwijk-hoeken'],
 ['coast-hoeken-scheveningen','coast-scheveningen-hoeken'],
 ['coast-scheveningen-noordwijk','coast-noordwijk-scheveningen'],
 ['sellaronda-forward','sellaronda-reverse'],
 ['sella-gardena-sella-forward','sella-sella-gardena-reverse'],
 ['sella-sella-pordoi-forward','sella-pordoi-sella-reverse'],
 ['sella-pordoi-campolongo-forward','sella-campolongo-pordoi-reverse'],
 ['sella-campolongo-gardena-forward','sella-gardena-campolongo-reverse'],
 ...['glandon-north','croix-east','galibier-north','telegraphe-north','huez-classic-rifnel','summit-connector']
  .map(id=>[id+'-forward',id+'-reverse'])
];
const opposite=new Map(pairs.flatMap(([a,b])=>[['sim-'+a,'sim-'+b],['sim-'+b,'sim-'+a]]));
export function reverseSimulatedLegs(legs){
 return [...legs].reverse().map(leg=>leg.startsWith('-')?leg.slice(1):opposite.get(leg)??'-'+leg);
}
const sellaNames=['Gardena','Sella','Pordoi','Campolongo'];
const sellaLegs=['sella-gardena-sella-forward','sella-sella-pordoi-forward','sella-pordoi-campolongo-forward','sella-campolongo-gardena-forward'];
const extras=[];
function addPair(id,region,names,legs,description){
 const name=names.join(' → '),reverseName=[...names].reverse().join(' → ');
 extras.push({id:'sim-combo-'+id,region,name,legs,description},
  {id:'sim-combo-'+id+'-return',region,name:reverseName,legs:reverseSimulatedLegs(legs),description});
}
for(const length of [2,3,4])for(let start=0;start<4;start++){
 // The complete Gardena-started round already has its own source route.
 if(length===4&&start===0)continue;
 const names=Array.from({length:length+1},(_,i)=>sellaNames[(start+i)%4]);
 const legs=Array.from({length},(_,i)=>'sim-'+sellaLegs[(start+i)%4]);
 const slug=names.map(n=>n.toLowerCase()).join('-');
 addPair('sella-'+slug,'sellaronda',names,legs,'Combinatie van aansluitende passen in de Dolomieten.');
}
addPair('telegraphe-galibier','france',['Télégraphe','Galibier'],
 ['sim-telegraphe-north-forward','sim-galibier-north-forward'],'Van de noordzijde van Télégraphe door naar Galibier.');
addPair('glandon-croix','france',['Glandon','Croix de Fer'],
 ['sim-glandon-north-forward','sim-summit-connector-forward','sim-croix-east-reverse'],'Via de verbinding tussen Glandon en Croix de Fer.');
for(const [id,label] of [['glandon','Glandon'],['croix','Croix de Fer']]){
 addPair('marmotte-'+id+'-huez','france',['Bourg via '+label,'voet Alpe d’Huez'],
  ['sim-marmotte-'+id,'sim-huez-classic-rifnel-reverse'],'La Marmotte-variant met de afdaling van Alpe d’Huez als vervolg.');
 extras.push({id:'sim-reverse-marmotte-'+id,region:'france',name:'Alpe d’Huez → Bourg via '+label,
  legs:['-sim-marmotte-'+id],description:'Virtuele terugrichting van de volledige Marmotte-variant.'});
}
export const SIMULATED_EXTRA_ROUTES=Object.freeze(extras.map(r=>Object.freeze({...r,legs:Object.freeze(r.legs)})));
export function simulatedExtraRoute(id){return SIMULATED_EXTRA_ROUTES.find(r=>r.id===id)??null;}
// Long, named ascents can also be ridden as three consecutive parts.
const longAscents=['glandon-north','croix-east','galibier-north','telegraphe-north','huez-classic-rifnel'];
export const SIMULATED_CLIMB_PARTS=Object.freeze(longAscents.flatMap(name=>
 [0,1,2].map(index=>Object.freeze({id:'sim-'+name+'-forward-part-'+(index+1),
  parentId:'sim-'+name+'-forward',index,from:index/3,to:(index+1)/3}))));
// Offer halves as well as the existing thirds, in both directions.
export const SIMULATED_HALF_CLIMBS=Object.freeze(longAscents.flatMap(name=>
 ['forward','reverse'].flatMap(direction=>[0,1].map(index=>Object.freeze({
  id:`sim-${name}-${direction}-half-${index+1}`,parentId:`sim-${name}-${direction}`,
  index,from:index/2,to:(index+1)/2,label:`${index+1}e helft`
 })))));
const sellaSummits=[
 ['gardena-sella-forward','Sella'],['sella-pordoi-forward','Pordoi'],
 ['pordoi-campolongo-forward','Campolongo'],['campolongo-gardena-forward','Gardena'],
 ['campolongo-pordoi-reverse','Pordoi'],['pordoi-sella-reverse','Sella'],
 ['sella-gardena-reverse','Gardena'],['gardena-campolongo-reverse','Campolongo']
];
// A pass-to-pass road contains a descent followed by the climb to the next
// pass. The lowest point of its own profile defines the start of that climb.
export function simulatedClimbParts(index){
 const summitParts=sellaSummits.flatMap(([leg,name])=>{
  const parent=index.routes.find(r=>r.id==='sim-sella-'+leg);if(!parent)return [];
  const raw=atob(parent.displayProfile),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  const view=new DataView(bytes.buffer),heights=Array.from({length:bytes.length/2},(_,i)=>view.getInt16(i*2,true)/10);
  if(heights.length<3)return [];
  let low=0;for(let i=1;i<heights.length-1;i++)if(heights[i]<heights[low])low=i;
  if(heights.at(-1)-heights[low]<100||low===0)return [];
  return [{id:'sim-sella-pass-'+leg,parentId:parent.id,index:0,from:low/(heights.length-1),to:1,
   name:'Passo '+name+' · klim · '+(leg.endsWith('reverse')?'tegenrichting':'heenrichting')}];
 });
 return [...SIMULATED_CLIMB_PARTS,...SIMULATED_HALF_CLIMBS,...summitParts];
}
export function simulatedClimbPart(id,index){return simulatedClimbParts(index).find(p=>p.id===id)??null;}
