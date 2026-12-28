import {planSimulatedCoastCity,mountSimulatedCoastCity} from './simulated-coast-city.mjs?v=4';
import {COAST_KEEPER_HOMES_SOURCE as source} from './simulated-coast-keeper-homes-source.mjs?v=1';
export function planKeeperHomes(args){
 const p=planSimulatedCoastCity({...args,sourceData:source});
 if(p?.buildings.length!==4)return null; // Historical pair ensemble; never leave an isolated unsafe half.
 // Municipal register describes later white painted façades, one-storey pairs with tiled gable roofs.
 // Existing traditional coastal plaster variant 1, applied consistently across the four actual masses.
 // Connected pairs share their surveyed relative base offset. Raise only the lower
 // visual body and top of its existing foundation skirt, never the ground or road.
 const buildings=[];
 for(let pair=0;pair<2;pair++){
  const members=p.buildings.map(b=>({b,m:source.models.find(m=>m.id===b.id)})).filter(({m})=>m.pair===pair);
  if(members.length!==2)return null;const datum=Math.max(...members.map(({b,m})=>b.lift-m.relativePairBaseM));
  for(const {b,m} of members){const lift=datum+m.relativePairBaseM,delta=lift-b.lift,maxFoundationM=b.maxFoundationM+delta;if(delta<-.00001||maxFoundationM>3.65)return null;
   const foundation=b.foundation.map((v,i)=>i%3===1&&v>=b.lift-.001?v+delta:v),supports=b.supports.map(([x,z,y,top])=>[x,z,y,top+delta]);
   buildings.push({...b,lift,foundation,supports,maxFoundationM,seed:1,pair});
  }
 }
 return {...p,buildings,stats:{...p.stats,maxFoundationM:Math.max(...buildings.map(b=>b.maxFoundationM))},source};
}
export function mountKeeperHomes(T,scene,p,doc){
 const mounted=mountSimulatedCoastCity(T,scene,p,doc,{name:'Scheveningen lightkeepers homes source ensemble'});
 let enabled=true,last=p.center;const update=(x,z)=>{last=[x,z];mounted.update(x,z);if(!enabled)mounted.group.visible=false;};
 return {...mounted,update,setEnabled(v){enabled=!!v;update(...last);return enabled;}};
}
