/** Project the checked Ventoux routes onto Vride's existing catalogue types. */
export function ventouxCatalogue(routes,graph){
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  const circuits=[],trials=[];
  for(const route of routes){
    if(route.catalogueKind==='loop'){
      const {mountainRoute,catalogueKind,...rest}=route;
      circuits.push({...rest,category:'big',description:'Verbonden route door de Provence.'});
    }else{
      const first=route.edges[0],last=route.edges.at(-1);
      const edgeId=token=>token.replace(/^-/,''),edges=new Map(graph.segments.map(e=>[e.id,e]));
      const end=edges.get(edgeId(last));
      const finish=last.startsWith('-')?end.from:end.to;
      trials.push({id:'tt-'+route.id,name:route.name,category:'mountain',mountainRoute:true,
        catalogueKind:route.catalogueKind,terrainType:'alpine-climb',start:route.start,
        startLabel:nodes.get(route.start)?.name,finishLabel:nodes.get(finish)?.name,
        edges:route.edges,climbCategory:route.climbCategory});
    }
  }
  return {circuits,trials};
}
