import {profileHeight,routeLegs,routeStats,VENTOUX_ROUTES,validateCompiled} from './study-model.mjs';

function nativeRoad(points,profile,length){
  const stations=[0];
  for(let i=1;i<points.length;i++)stations.push(stations.at(-1)+Math.hypot(
    points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const total=stations.at(-1);
  if(!(total>0))throw Error('Lege Ventoux-geometrie');
  const nativeStationSamples=points.map(([x,z],i)=>{
    const m=stations[i]/total*length;return [m,x,profileHeight(profile,m),z];
  });
  const nativePoseAt=d=>{
    const m=Math.max(0,Math.min(length,d));
    let lo=0,hi=nativeStationSamples.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(nativeStationSamples[mid][0]<m)lo=mid;else hi=mid;}
    const [a,x,y,z]=nativeStationSamples[lo],[b,xx,yy,zz]=nativeStationSamples[hi];
    const t=(m-a)/(b-a||1),l=Math.hypot(xx-x,zz-z)||1;
    return {x:x+(xx-x)*t,y:y+(yy-y)*t,z:z+(zz-z)*t,tx:(xx-x)/l,tz:(zz-z)/l};
  };
  const nativeGradeAt=d=>{
    const a=Math.max(0,d-5),b=Math.min(length,d+5);
    return (nativePoseAt(b).y-nativePoseAt(a).y)/(b-a||1)*100;
  };
  return {nativeStationSamples,nativePoseAt,nativeGradeAt};
}

/** Project a validated LiDAR network onto a copy of the world graph.
 * The connector is an authored world road. Geographic roads keep their
 * original lengths and coordinates.
 */
export function addVentouxWorldCandidate(world,source,options={}){
  validateCompiled(source,options);
  const graph={...world,nodes:[...world.nodes],segments:[...world.segments],
    junctions:[...world.junctions],startSegments:{...world.startSegments}};
  const gateway=world.nodes.find(n=>n.id==='border-pienza-south-junction');
  if(!gateway?.worldPosition)throw Error('Wereldverbinding ontbreekt');
  const bedoin=source.anchors.bedoin, origin=[gateway.worldPosition[0]-1600,gateway.worldPosition[1]-600], scale=220;
  const bedoinPoint=source.nodes[bedoin].point;
  const atlas=[gateway.x-1600/scale,gateway.y-600/scale];
  const worldPoint=p=>[origin[0]+p[0]-bedoinPoint[0],origin[1]+p[1]-bedoinPoint[1]];
  const mapPoint=p=>[atlas[0]+(p[0]-bedoinPoint[0])/scale,atlas[1]+(p[1]-bedoinPoint[1])/scale];
  const id=n=>'ventoux-node-'+n;
  const heightByNode=new Map();
  for(const e of source.edges){
    const p=e.elevationProfile;
    for(const [n,h] of [[e.from,p[0][1]],[e.to,p.at(-1)[1]]]){
      if(heightByNode.has(n)&&Math.abs(heightByNode.get(n)-h)>.1)throw Error('Hoogtesprong op knooppunt '+n);
      heightByNode.set(n,h);
    }
  }
  for(const [n,node] of Object.entries(source.nodes).filter(([n])=>heightByNode.has(n))){
    graph.nodes.push({id:id(n),name:node.name??'Ventoux kruising',kind:n===bedoin?'start':'junction',
      x:mapPoint(node.point)[0],y:mapPoint(node.point)[1],worldPosition:worldPoint(node.point),
      elevationMeters:heightByNode.get(n)});
  }
  for(const e of source.edges){
    const first=e.points[0];
    graph.segments.push({id:e.id,name:'Mont Ventoux',kind:'gpx-route',from:id(e.from),to:id(e.to),
      lengthMeters:e.lengthMeters,geometryNativeExact:true,geometryExtension:true,
      junctionFlowStart:false,junctionFlowEnd:false,geometryPointSpacingMeters:5,
      geometryPoints:e.points.map(p=>[p[0]-first[0],p[1]-first[1]]),
      mapPoints:e.points.filter((_,i)=>i%20===0||i===e.points.length-1).map(mapPoint),
      elevationProfile:e.elevationProfile,sourceElevationProfile:e.sourceElevationProfile,
      ...nativeRoad(e.points.map(worldPoint),e.elevationProfile,e.lengthMeters),
      profileBaseMeters:e.elevationProfile[0][1],source:'OpenStreetMap roads; IGN LiDAR HD MNT',
      allowedDirections:e.allowedDirections,osmWayIds:e.osmWayIds,landscape:'Mont Ventoux, Provence',
      mountainCatalogueManaged:true});
  }
  const b=worldPoint(bedoinPoint),a=gateway.worldPosition,base=gateway.elevationMeters,
    end=heightByNode.get(bedoin);
  const points=[],profile=[],n=100;
  let length=0;
  for(let i=0;i<=n;i++){
    const t=i/n,curve=Math.sin(Math.PI*t)**2;
    const p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+420*curve];
    if(i)length+=Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1]);
    points.push(p);profile.push([length,base+(end-base)*(t*t*(3-2*t))]);
  }
  const connector='ventoux-world-approach';
  graph.segments.push({id:connector,name:'Provence – Mont Ventoux',kind:'gpx-connector',
    from:gateway.id,to:id(bedoin),lengthMeters:length,geometryNativeExact:true,geometryExtension:true,
    junctionFlowStart:false,junctionFlowEnd:false,geometryPoints:points.map(p=>[p[0]-a[0],p[1]-a[1]]),
    mapPoints:points.map((_,i)=>[gateway.x+(atlas[0]-gateway.x)*i/n,gateway.y+(atlas[1]-gateway.y)*i/n]),
    elevationProfile:profile,profileBaseMeters:base,source:'Authored world connection',
    ...nativeRoad(points,profile,length)});
  const labels={bedoin:'Bédoin',malaucene:'Malaucène',sault:'Sault',summit:'Mont Ventoux · top'};
  const starts=Object.entries(labels).map(([key,label])=>{
    const nodeId=id(source.anchors[key]),node=graph.nodes.find(n=>n.id===nodeId);
    const preferred=source.edges.find(e=>e.from===source.anchors[key]&&e.allowedDirections.forward)||
      source.edges.find(e=>e.to===source.anchors[key]&&e.allowedDirections.reverse);
    if(!node||!preferred)throw Error('Geen geldige start voor '+key);
    node.name=label;graph.startSegments[nodeId]=preferred.id;
    return {id:nodeId,label,x:node.x,y:node.y,note:'Mont Ventoux · Frankrijk'};
  });
  graph.startSegments[id(bedoin)]=source.itineraries['bedoin-reynard'][0].replace(/^-/,'');
  const ventouxNodeIds=new Set(source.edges.flatMap(e=>[id(e.from),id(e.to)]));
  for(const nodeId of [...ventouxNodeIds,gateway.id]){
    const existing=graph.junctions.find(j=>j.id===nodeId);
    if(existing){
      const index=graph.junctions.indexOf(existing);
      graph.junctions[index]={...existing,scenicDynamicJunction:true};
    }else graph.junctions.push({id:nodeId,scenicDynamicJunction:true});
  }
  const routes=VENTOUX_ROUTES.map(def=>{
    const route=routeLegs(source,def);
    const edges=route.legs.map(l=>(l.reverse?'-':'')+l.edge.id);
    const {category:climbCategory,...stats}=routeStats(route);
    return {id:'ventoux-'+def.id,name:def.name,category:'mountain',catalogueKind:def.kind,
      mountainRoute:def.kind!=='loop',start:id(route.legs[0].from),edges,
      lengthMeters:route.lengthMeters,...stats,climbCategory,
      ...(climbCategory?{climbCategoryStatus:'source-derived'}:{})};
  });
  const first=routes.find(r=>r.id==='ventoux-bedoin-up');
  routes.push({id:'ventoux-world-connection',name:'Wereldroute – Mont Ventoux',category:'mountain',
    catalogueKind:'loop',start:gateway.id,edges:[connector,...first.edges,
      ...source.itineraries['reynard-summit-back'],...source.itineraries['bedoin-reynard-back'],'-'+connector]});
  return {graph,routes,starts,worldConnector:connector,
    worldOffset:[origin[0]-bedoinPoint[0],origin[1]-bedoinPoint[1]]};
}
