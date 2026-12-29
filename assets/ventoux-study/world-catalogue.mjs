/** Project the checked Ventoux routes onto Vride's existing catalogue types. */
export function ventouxCatalogue(routes,graph){
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  const circuits=[],trials=[],edges=new Map(graph.segments.map(e=>[e.id,e]));
  const climbs=routes.filter(r=>r.catalogueKind==='climb');
  function climbEvents(tokens){
    let distance=0;const events=[];
    for(let i=0;i<tokens.length;i++){
      for(const climb of climbs){
        if(climb.climbCategory!=null&&climb.edges.every((edge,j)=>tokens[i+j]===edge)){
          const length=climb.edges.reduce((n,edge)=>n+edges.get(edge.replace(/^-/,'')).lengthMeters,0);
          events.push({name:climb.name,category:climb.climbCategory,categoryStatus:climb.climbCategoryStatus,start:distance,end:distance+length});
        }
      }
      distance+=edges.get(tokens[i].replace(/^-/,'')).lengthMeters;
    }
    return events;
  }
  for(const route of routes){
    if(route.catalogueKind==='loop'){
      const {mountainRoute,catalogueKind,...rest}=route;
      circuits.push({...rest,category:'big',region:'Provence',countryCodes:['FR'],climbEvents:climbEvents(route.edges),
        description:'Mont Ventoux in de Provence, met verbonden op- en afritten.'});
    }else{
      const first=route.edges[0],last=route.edges.at(-1);
      const edgeId=token=>token.replace(/^-/,'');
      const end=edges.get(edgeId(last));
      const finish=last.startsWith('-')?end.from:end.to;
      trials.push({id:'tt-'+route.id,name:route.catalogueKind==='descent'?'Mont Ventoux – '+route.name:route.name,
        region:'Provence',countryCodes:['FR'],description:'Mont Ventoux in Frankrijk, met wegverloop uit OpenStreetMap en hoogte uit IGN LiDAR HD.',
        category:'mountain',mountainRoute:true,
        catalogueKind:route.catalogueKind,terrainType:'alpine-climb',start:route.start,
        startLabel:nodes.get(route.start)?.name,finishLabel:nodes.get(finish)?.name,
        edges:route.edges,climbCategory:route.climbCategory,climbCategoryStatus:route.climbCategoryStatus});
    }
  }
  return {circuits,trials};
}
