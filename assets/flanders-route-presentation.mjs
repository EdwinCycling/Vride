import {FLANDERS_EDGE,FLANDERS_CLIMBS} from './flanders-climbs.mjs';

// Names follow the actual travelled edges. Designed roads retain their provenance.
const graphIndexes=new WeakMap();
const edgeId=token=>token.startsWith('-')?token.slice(1):token;
const isFlanders=edge=>!!edge&&(edge.id===FLANDERS_EDGE||edge.flandersNetwork===true||edge.id.startsWith('flanders-net-'));
const networkTitles={
 north:'Kanarieberg – Molenberg – Taaienberg · Noordlus',
 south:'Kruisberg – Valkenberg – Steenbeekdries · Zuidlus',
 central:'Koppenberg – Berendries · Vlaamse Heuvelrit',
 classics:'Kanarieberg – Kruisberg · Vlaamse Dubbellus',
 double:'Koppenberg & Berendries · Heuvelronde × 2',
 all:'Berendries – Koppenberg · Acht Hellingen',
 grand:'Ronde van Vlaanderen · Kwaremont & Paterberg',
 e3:'E3 Classic · Kwaremont, Paterberg & Koppenberg',
 dwars:'Dwars door Vlaanderen · Taaienberg & Koppenberg'
};
const otherTitles={
 'tuesday-group-ride-flanders':'Oude Kwaremont & Paterberg · Vlaamse Ronde',
 'tuesday-group-ride-flanders-reverse':'Oude Kwaremont & Paterberg · Vlaamse Ronde · omgekeerd',
 'tt-flanders-classic':'Oude Kwaremont & Paterberg · Vlaamse Tijdrit',
 'tt-remco-flanders-borderlands':'Kwaremont – Paterberg – Borderlands · Tijdrit',
 'tt-remco-flanders-pienza':'Kwaremont – Paterberg – Borderlands – Pienza · Tijdrit',
 'lowlands-duo':'Leuven & Vlaamse Ronde · Kwaremont en Paterberg',
 'coast-gpx-grand-tour':'Vlaamse Ronde & Borderlands · Grensrit'
};

function hillPasses(route,index){
 const result=[];
 const add=(name,down)=>{if(name)result.push({name,down});};
 const addEdge=(edge,down,from=0,to=edge?.lengthMeters)=>{
  if(!isFlanders(edge))return;
  if(edge.id===FLANDERS_EDGE){
   const climbs=FLANDERS_CLIMBS.filter(c=>c.startMeters>=from-.01&&c.summitMeters<=to+.01);
   for(const c of down?climbs.slice().reverse():climbs)add(c.name,down);
  }else if(edge.climb&&edge.climb.startMeters>=from-.01&&edge.climb.summitMeters<=to+.01)add(edge.climb.name,down);
 };
 if(route.mountainSlice){
  const slice=route.mountainSlice,edge=index.get(slice.edgeId);
  addEdge(edge,route.edges?.[0]?.startsWith('-')===true,slice.from,slice.to);
 }else{
  for(const token of route.edges??[])addEdge(index.get(edgeId(token)),token.startsWith('-'));
 }
 const unique=[];
 for(const pass of result){
  const previous=unique.find(h=>h.name===pass.name&&h.down===pass.down);
  if(previous)previous.passes++;
  else unique.push({...pass,passes:1});
 }
 return unique;
}

export function describeFlandersHills(hills,{language='nl',kind,regional=true}={}){
 if(!hills?.length)return '';
 const lang=String(language??'nl').split('-')[0].toLowerCase();
 const locale=['nl','en','de'].includes(lang)?lang:'nl';
 const labels=hills.map(h=>h.name+(h.down&&kind!=='descent'?' ('+({nl:'afdaling',en:'descent',de:'Abfahrt'}[locale])+')':'')+(h.passes>1?' ('+h.passes+'×)':''));
 const list=new Intl.ListFormat(locale,{style:'long',type:'conjunction'}).format(labels);
 if(kind==='climb')return {nl:'Beklim '+list+'. Zoek je ritme op de Vlaamse helling.',en:'Climb '+list+'. Find your rhythm on the Flemish slope.',de:'Erklimme '+list+'. Finde deinen Rhythmus am flämischen Anstieg.'}[locale];
 if(kind==='descent')return {nl:'Afdaling van '+list+'. Houd controle in de bochten.',en:'Descend '+list+'. Keep control through the bends.',de:'Fahre '+list+' hinab und behalte in den Kurven die Kontrolle.'}[locale];
 return (regional?{nl:'Een Vlaamse heuvelrit langs ',en:'A Flemish hill ride past ',de:'Eine flämische Hügeltour entlang '}:{nl:'In het Vlaamse deel rijd je langs ',en:'In the Flemish section you pass ',de:'Im flämischen Abschnitt geht es vorbei an '})[locale]+list+'.';
}

export function presentFlandersRoute(route,graph){
 let index=graphIndexes.get(graph);
 if(!index){index=new Map(graph.segments.map(edge=>[edge.id,edge]));graphIndexes.set(graph,index);}
 const hills=hillPasses(route,index);
 if(!hills.length)return route;
 const regional=route.region==='Vlaanderen'||route.id.startsWith('flanders-network-')||route.id==='tt-flanders-classic';
 const network=/^flanders-network-(north|south|central|classics|double|all|grand|e3|dwars)(-reverse)?$/.exec(route.id);
 let name=otherTitles[route.id];
 if(network)name=networkTitles[network[1]]+(network[2]?' · omgekeerd':'');
 if(!name&&regional&&['climb','descent'].includes(route.catalogueKind)){
  name=hills[0].name+' · Vlaamse '+(route.catalogueKind==='descent'?'afdaling':'klim');
 }
 if(!name&&regional&&route.catalogueKind==='combination'){
  name=hills.slice(0,3).map(h=>h.name).join(' – ')+' · Vlaamse combinatie';
 }
 if(!name){
  const names=hills.slice(0,2).map(h=>h.name).join(' & ');
  name=route.name+' · '+names;
 }
 const description=[route.description,describeFlandersHills(hills,{kind:route.catalogueKind,regional})].filter(Boolean).join(' ');
 return {...route,name,description,flandersHills:hills,flandersRegional:regional,
  ...(regional&&route.catalogueKind==='descent'?{timeTrialEligible:false}:{})};
}
