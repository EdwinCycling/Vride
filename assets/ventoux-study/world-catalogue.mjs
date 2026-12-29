import {createVentouxStageTrials} from '../ventoux-route-stages.mjs';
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
    const geographicSource=route.id==='ventoux-world-connection'?'ign-osm-with-connection':'ign-osm';
    const landscapeSections=VENTOUX_LANDSCAPES,source='IGN LiDAR HD / OpenStreetMap';
    if(route.catalogueKind==='loop'){
      const {mountainRoute,catalogueKind,...rest}=route;
      circuits.push({...rest,category:'big',region:'Provence',countryCodes:['FR'],geographicSource,landscapeSections,source,climbEvents:climbEvents(route.edges),
        description:'Mont Ventoux in de Provence, met verbonden op- en afritten.'});
    }else{
      const first=route.edges[0],last=route.edges.at(-1);
      const edgeId=token=>token.replace(/^-/,'');
      const end=edges.get(edgeId(last));
      const finish=last.startsWith('-')?end.from:end.to;
      trials.push({id:'tt-'+route.id,name:route.catalogueKind==='descent'?'Mont Ventoux – '+route.name:route.name,
        region:'Provence',countryCodes:['FR'],geographicSource,landscapeSections,source,description:'Mont Ventoux in Frankrijk, met wegverloop uit OpenStreetMap en hoogte uit IGN LiDAR HD.',
        category:'mountain',mountainRoute:true,
        catalogueKind:route.catalogueKind,terrainType:'alpine-climb',start:route.start,
        startLabel:nodes.get(route.start)?.name,finishLabel:nodes.get(finish)?.name,
        edges:route.edges,climbCategory:route.climbCategory,climbCategoryStatus:route.climbCategoryStatus});
    }
  }
  trials.push(...createVentouxStageTrials(routes,graph,VENTOUX_LANDSCAPES));
  return {circuits,trials};
}

// BEGIN GENERATED VENTOUX LANDSCAPES
const VENTOUX_LANDSCAPES={"ventoux-road-1":[[167.069,42],[334.138,35],[167.069,59],[167.069,41]],"ventoux-road-2":[[178.938,42],[178.938,43],[178.938,35],[1073.626,43]],"ventoux-road-3":[[273.577,42]],"ventoux-road-4":[[9.44,39]],"ventoux-road-5":[[31.205,37]],"ventoux-road-6":[[777.435,35],[194.359,38],[194.359,6],[194.359,7],[388.717,39],[777.435,7],[3304.097,6],[194.359,38],[194.357,36]],"ventoux-road-7":[[76.458,33]],"ventoux-road-8":[[89.509,33]],"ventoux-road-9":[[197.744,1],[5734.567,3],[197.744,35],[3361.643,3],[197.744,1],[197.744,3],[197.744,51],[1977.437,3],[197.744,11],[197.744,3],[197.744,15],[197.744,47],[197.744,3],[197.744,11],[197.744,43],[197.744,41],[395.487,59],[395.487,35],[197.744,43],[197.741,42]],"ventoux-road-10":[[195.907,35],[195.907,33],[195.907,35],[2350.884,3],[587.721,7],[979.535,3],[391.814,7],[195.907,38],[195.907,6],[195.907,54],[391.814,39],[195.906,38]],"ventoux-road-11":[[397.434,43],[198.717,11],[397.434,43],[198.717,41],[198.717,42],[794.867,40],[596.151,42],[397.434,10],[397.434,43],[993.584,11],[596.151,10],[397.434,11],[198.717,3],[596.151,11],[198.717,3],[1192.301,11],[397.434,59],[397.434,43],[397.434,3],[397.434,11],[198.717,43],[198.717,11],[2384.602,3],[397.434,1],[794.867,3],[596.151,1],[596.151,3],[397.434,1],[198.717,35],[596.151,3],[198.717,1],[794.867,3],[1987.168,1],[596.144,33]],"ventoux-road-12":[[151.694,43],[303.387,47],[151.694,46]],"ventoux-road-13":[[571.331,41],[190.443,43],[190.444,42],[190.443,43]],"ventoux-road-14":[[8.248,34]],"ventoux-road-15":[[10.405,32]],"ventoux-road-16":[[16.23,34]],"ventoux-road-17":[[21.024,34]],"ventoux-road-18":[[13.712,34]],"ventoux-road-19":[[22.73,34]],"ventoux-road-20":[[597.483,40],[199.161,59],[398.322,40],[1394.127,42],[199.161,43],[398.322,11],[398.322,43],[199.161,42],[199.161,58],[398.322,43],[199.161,11],[199.161,43],[199.161,42],[199.161,43],[199.161,41],[597.483,43],[1991.61,3],[199.161,35],[398.322,3],[199.161,35],[1194.966,3],[398.322,35],[1394.127,3],[398.322,35],[1792.449,3],[1194.969,35]],"ventoux-road-21":[[591.576,42],[197.192,8],[197.192,40],[197.192,10],[197.192,9],[394.384,11],[197.192,10],[197.192,42],[197.192,11],[197.192,9],[591.576,42],[197.192,40],[394.384,42],[197.192,43],[197.192,11],[394.384,43],[197.192,33],[197.192,34],[197.192,40],[197.192,33],[197.192,35],[197.192,33],[197.192,51],[197.192,49],[197.19,48]],"ventoux-road-22":[[87.531,58]],"ventoux-road-23":[[136.978,50]],"ventoux-road-24":[[372.531,42]],"ventoux-road-25":[[18.293,39]],"ventoux-road-26":[[18.215,47]],"ventoux-road-27":[[199.309,47],[398.619,40],[996.547,41],[199.309,9],[199.309,8],[199.309,40],[199.309,8],[398.619,41],[199.309,43],[199.309,42],[398.619,11],[597.928,10],[597.928,2],[199.309,34],[199.309,3],[996.547,2],[199.309,11],[199.309,10],[398.619,43],[597.928,11],[398.619,9],[199.309,1],[199.309,9],[199.309,1],[199.309,9],[199.309,3],[199.309,1],[597.928,11],[199.309,1],[199.309,3],[199.309,11],[199.309,3],[199.309,11],[199.309,43],[199.309,57],[199.309,35],[1195.857,3],[199.309,35],[199.309,3],[199.309,1],[199.309,11],[199.309,9],[199.309,1],[199.309,9],[597.928,1],[1793.785,3],[199.309,1],[5580.664,3],[199.309,11],[199.309,3],[199.309,11],[199.309,43],[199.326,51]],"ventoux-road-28":[[44.015,45]],"ventoux-road-29":[[89.251,41]],"ventoux-road-30":[[94.53,41]],"ventoux-road-31":[[129.862,34]],"ventoux-road-32":[[66.31,50]],"ventoux-road-33":[[53.166,50]],"ventoux-road-34":[[198.45,43],[198.45,42],[198.45,43],[198.45,41],[198.45,43],[595.349,41],[198.45,43],[198.45,41],[198.45,11],[396.899,59],[198.45,3],[396.899,35],[396.899,3],[198.45,41],[198.45,9],[198.45,41],[396.899,1],[198.45,41],[198.45,43],[198.45,11],[396.899,1],[396.899,3],[198.45,1],[992.248,3],[198.45,11],[595.349,43],[198.45,40],[198.44,41]],"ventoux-road-35":[[71.827,34]],"ventoux-road-36":[[73.509,34]],"ventoux-road-37":[[204.646,50]]};
// END GENERATED VENTOUX LANDSCAPES
