import {ALBULA_NETWORK as source} from './network.mjs';
import {ALBULA_RAIL_SECTIONS} from './rail-network.mjs';
import {makeRailStations,railPoseAt} from './railway.mjs';

const nodeId=k=>'albula-node-'+k;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function nativeRoad(points,profile,length){
  const stations=points.map(([x,z],i)=>[profile[i][0],x,profile[i][1],z]);
  function pose(d){
    const s=clamp(d,0,length);let lo=0,hi=stations.length-1;
    while(hi-lo>1){const m=(lo+hi)>>1;if(stations[m][0]<=s)lo=m;else hi=m;}
    const [a,x,y,z]=stations[lo],[b,xx,yy,zz]=stations[hi],t=(s-a)/(b-a||1),l=Math.hypot(xx-x,zz-z)||1;
    return {x:x+(xx-x)*t,y:y+(yy-y)*t,z:z+(zz-z)*t,tx:(xx-x)/l,tz:(zz-z)/l};
  }
  function grade(d){
    const a=clamp(d-5,0,length),b=clamp(d+5,0,length);
    return 100*(pose(b).y-pose(a).y)/(b-a||1);
  }
  return {nativeStationSamples:stations,nativePoseAt:pose,nativeGradeAt:grade};
}

export function installAlbulaWorld(world,{includeHeldConnector=false,includeHeldRail=false}={}){
  const gateway=world.nodes.find(n=>n.id==='stelvio-gate');
  if(!gateway?.worldPosition)throw Error('Stelvio-verbinding voor Albula ontbreekt');
  const graph={...world,nodes:[...world.nodes],segments:[...world.segments],
    junctions:[...world.junctions],startSegments:{...world.startSegments}};
  const start=source.anchors.surava.point;
  // Place this new native landscape away from existing road corridors. Only the
  // designed link moves; source road/spoor geometry remains unchanged.
  const linkBearing=315*Math.PI/180,linkDirectMeters=8500;
  const target=[gateway.worldPosition[0]+linkDirectMeters*Math.cos(linkBearing),gateway.worldPosition[1]+linkDirectMeters*Math.sin(linkBearing)];
  const offset=[target[0]-start[0],target[1]-start[1]],scale=220;
  const atlas=[gateway.x+(target[0]-gateway.worldPosition[0])/scale,gateway.y+(target[1]-gateway.worldPosition[1])/scale];
  const toWorld=([x,z])=>[x+offset[0],z+offset[1]];
  const toMap=([x,z])=>[atlas[0]+(x-start[0])/scale,atlas[1]+(z-start[1])/scale];
  const heights=new Map();
  for(const e of source.edges){
    for(const [id,p] of [[e.from,e.elevationProfile[0]],[e.to,e.elevationProfile.at(-1)]]){
      if(heights.has(id)&&Math.abs(heights.get(id)-p[1])>.1)throw Error('Hoogtesprong op Albula-knooppunt');
      heights.set(id,p[1]);
    }
  }
  for(const [id,a] of Object.entries(source.anchors)){
    const [x,y]=toMap(a.point);
    graph.nodes.push({id:nodeId(id),name:a.name,kind:id==='pass'?'summit':'junction',x,y,
      worldPosition:toWorld(a.point),elevationMeters:heights.get(id)});
    graph.junctions.push({id:nodeId(id),scenicDynamicJunction:true});
  }
  for(const e of source.edges){
    const first=e.points[0];
    graph.segments.push({id:e.id,name:'Albulapas',kind:'gpx-route',from:nodeId(e.from),to:nodeId(e.to),
      lengthMeters:e.lengthMeters,geometryNativeExact:true,geometryExtension:true,
      junctionFlowStart:false,junctionFlowEnd:false,geometryPointSpacingMeters:5,
      geometryPoints:e.points.map(([x,z])=>[x-first[0],z-first[1]]),
      mapPoints:e.points.filter((_,i)=>i%20===0||i===e.points.length-1).map(toMap),
      elevationProfile:e.elevationProfile,profileBaseMeters:e.elevationProfile[0][1],
      ...nativeRoad(e.points.map(toWorld),e.elevationProfile,e.lengthMeters),
      allowedDirections:e.allowedDirections,osmWayIds:e.osmWayIds,
      source:'OpenStreetMap / swissALTI3D',landscape:'Albulapas, Graubünden',mountainCatalogueManaged:true});
  }
  // Full railway source coverage is required before exposing either cabin direction.
  const railNode=k=>'albula-rail-'+k;
  if(includeHeldRail){
  const rail=makeRailStations(ALBULA_RAIL_SECTIONS),railLength=rail.at(-1).d;
  const railAt=d=>{
    const p=railPoseAt(rail,d),[x,z]=toWorld([p.x,p.z]);
    return {...p,x,z,tx:p.dx,tz:p.dz};
  };
  const railGrade=d=>{
    const a=clamp(d-15,0,railLength),b=clamp(d+15,0,railLength);
    return 100*(railAt(b).y-railAt(a).y)/(b-a||1);
  };
  for(const [id,d,name] of [['surava',0,'Surava · station'],['la-punt',railLength,'La Punt Chamues-ch · spoor']]){
    const p=railPoseAt(rail,d),[x,y]=toMap([p.x,p.z]);
    graph.nodes.push({id:railNode(id),name,kind:'rail',x,y,
      worldPosition:toWorld([p.x,p.z]),elevationMeters:p.y});
  }
  const railProfile=[];
  for(let d=0;d<railLength;d+=50)railProfile.push([d,railPoseAt(rail,d).y]);
  railProfile.push([railLength,rail.at(-1).y]);
  graph.segments.push({id:'albula-rail',name:'Albulaspoorlijn',kind:'rail-route',
    from:railNode('surava'),to:railNode('la-punt'),lengthMeters:railLength,
    geometryNativeExact:true,geometryExtension:true,mountainCatalogueManaged:true,
    geometryPointSpacingMeters:5,geometryPoints:rail.map(p=>[p.x-rail[0].x,p.z-rail[0].z]),
    mapPoints:rail.filter((_,i)=>i%20===0||i===rail.length-1).map(p=>toMap([p.x,p.z])),
    elevationProfile:railProfile,profileBaseMeters:railProfile[0][1],
    nativePoseAt:railAt,nativeGradeAt:railGrade,allowedDirections:{forward:true,reverse:true},
    source:'OpenStreetMap / swissALTI3D',landscape:'Albulaspoorlijn, Graubünden'});
  }
  const connector='albula-world-approach';
  // The authored connector is physically proven but its full visual region
  // handoff is not. Standalone source routes omit this edge and branch. Only
  // isolated CPU/QA callers may explicitly reconstruct the held A design.
  if(includeHeldConnector){
  const a=gateway.worldPosition,b=target,points=[],profile=[];
  // A searched open corridor around the existing world roads. These control
  // points are offsets from the Stelvio gateway, not geographic Swiss data.
  const first=source.edges[0],p0=first.points[0],p1=first.points[1];
  const norm=Math.hypot(p1[0]-p0[0],p1[1]-p0[1]);
  const tangent=[(p1[0]-p0[0])/norm,(p1[1]-p0[1])/norm];
  const controls=[a,...[[0,-400],[-60,-700],[-60,-1700],[0,-1800],[100,-1900],[160,-2000],[180,-2100],[580,-2500],[680,-2540],[780,-2600],[880,-2700],[980,-2760],[1680,-2760],[1780,-2820]].map(([x,z])=>[a[0]+x,a[1]+z]),[b[0]-900*tangent[0],b[1]-900*tangent[1]],b];
  const mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
  const distance=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1]);
  function lineTo(q){const p=points.at(-1),n=Math.max(1,Math.ceil(distance(p,q)/5));for(let i=1;i<=n;i++)points.push(mix(p,q,i/n));}
  points.push(a);
  for(let i=1;i<controls.length-1;i++){
    const p=controls[i-1],q=controls[i],r=controls[i+1];
    const trim=Math.min(60,distance(p,q)*.22,distance(q,r)*.22);
    const entry=mix(q,p,trim/distance(p,q)),exit=mix(q,r,trim/distance(q,r));
    lineTo(entry);
    const n=Math.max(3,Math.ceil((distance(entry,q)+distance(q,exit))/3));
    for(let k=1;k<=n;k++){const t=k/n;points.push(mix(mix(entry,q,t),mix(q,exit,t),t));}
  }
  lineTo(b);
  const stations=[0];let length=0;
  for(let i=1;i<points.length;i++){length+=distance(points[i-1],points[i]);stations.push(length);}
  // Smooth 700 m transitions; central grade remains under 10%. Match the
  // initial surveyed slope at Surava instead of ending in an artificial kink.
  const startHeight=gateway.elevationMeters,endHeight=heights.get('surava'),ramp=700;
  const startGrade=0,endGrade=nativeRoad(first.points,first.elevationProfile,first.lengthMeters).nativeGradeAt(0)/100;
  const cruise=(endHeight-startHeight-(startGrade+endGrade)*ramp/2)/(length-ramp);
  const integrated=u=>u*u*u-u*u*u*u/2;
  const rampGain=(s,lo,hi)=>lo*s+(hi-lo)*ramp*integrated(clamp(s/ramp,0,1));
  const firstGain=rampGain(ramp,startGrade,cruise),middle=length-2*ramp;
  const at=s=>s<=ramp?startHeight+rampGain(s,startGrade,cruise):s<=length-ramp?startHeight+firstGain+cruise*(s-ramp):startHeight+firstGain+cruise*middle+rampGain(s-(length-ramp),cruise,endGrade);
  for(const m of stations)profile.push([m,at(m)]);profile[profile.length-1][1]=endHeight;
  graph.segments.push({id:connector,name:'Stelvio – Albula · ontworpen verbinding',kind:'gpx-connector',
    from:gateway.id,to:nodeId('surava'),lengthMeters:length,geometryNativeExact:true,geometryExtension:true,
    albulaCatalogueManaged:true,allowedDirections:{forward:true,reverse:true},
    junctionFlowStart:false,junctionFlowEnd:false,geometryPointSpacingMeters:5,geometryPoints:points.map(p=>[p[0]-a[0],p[1]-a[1]]),
    mapPoints:points.filter((_,i)=>i%20===0||i===points.length-1).map(p=>[gateway.x+(p[0]-a[0])/scale,gateway.y+(p[1]-a[1])/scale]),
    elevationProfile:profile,profileBaseMeters:gateway.elevationMeters,source:'Ontworpen wereldverbinding',
    ...nativeRoad(points,profile,length)});
  // Preserve the existing left/right and cadence defaults. This extra explicit
  // choice is offered in both travel directions, without changing old routes.
  const approach={edge:connector,side:'straight',choiceId:'albula-world-approach:forward',label:'Albulapas · via Surava',default:false};
  const gatewayJunction=graph.junctions.findIndex(j=>j.id===gateway.id);
  if(gatewayJunction<0)throw Error('Stelvio junction missing');
  const old=graph.junctions[gatewayJunction];
  graph.junctions[gatewayJunction]={...old,branches:[...(old.branches??[]),approach],reverseBranches:[...(old.reverseBranches??[]),approach]};
  }
  for(const [id,edge] of [['surava','albula-road-1'],['filisur','albula-road-2'],['bergun','albula-road-3'],
                        ['preda','albula-road-4'],['pass','albula-road-5'],['la-punt','albula-road-5']])
    graph.startSegments[nodeId(id)]=edge;
  const forward=source.edges.map(e=>e.id),back=[...forward].reverse().map(e=>'-'+e);
  const common={category:'big',region:'Graubünden',countryCodes:['CH'],
    geographicSource:'osm-swisstopo',source:'OpenStreetMap / swissALTI3D'};
  const circuits=[
    {...common,id:'albula-surava-la-punt-return',name:'Albulapas · Surava – La Punt – retour',
      description:'Over de Albulapas en langs Lai da Palpuogna, terug naar Surava. De rode RhB-geïnspireerde trein rijdt door het landschap.',
      start:nodeId('surava'),edges:[...forward,...back]},
    {...common,id:'albula-la-punt-surava-return',name:'Albulapas · La Punt – Surava – retour',
      description:'Heen en terug met La Punt als startpunt.',
      start:nodeId('la-punt'),edges:[...back,...forward]},
    {...common,id:'albula-long-side-return',name:'Albulapas · lange kant – retour',
      description:'Van Surava naar de pas en via dezelfde lange kant terug.',
      start:nodeId('surava'),edges:[...forward.slice(0,4),...back.slice(1)]},
    {...common,id:'albula-short-side-return',name:'Albulapas · korte kant – retour',
      description:'Van La Punt naar de pas en terug.',
      start:nodeId('la-punt'),edges:['-albula-road-5','albula-road-5']},
    ...(includeHeldConnector?[{...common,id:'albula-world-connection',name:'Wereldroute · Albulapas',
      description:'Via de ontworpen verbinding bij de Stelvio naar de Albulapas en terug.',
      geographicSource:'osm-swisstopo-with-connection',start:gateway.id,
      edges:[connector,...forward,...back,'-'+connector]}]:[])
  ];
  for(const circuit of circuits)circuit.defaultRoundGoal=1;
  const reverse=edges=>[...edges].reverse().map(e=>'-'+e);
  const make=(id,name,start,finishLabel,edges,catalogueKind,extra={})=>({
    ...common,id:'tt-albula-'+id,name:'Albulapas · '+name,start,
    startLabel:graph.nodes.find(n=>n.id===start).name,finishLabel,edges,
    category:'mountain',catalogueKind,terrainType:'alpine-climb',mountainRoute:true,...extra
  });
  const long=forward.slice(0,4),short=forward.slice(4);
  const trials=[
    make('surava-pass','Surava omhoog',nodeId('surava'),'Albulapas',long,'climb'),
    make('la-punt-pass','La Punt omhoog',nodeId('la-punt'),'Albulapas',reverse(short),'climb'),
    make('pass-surava','Lange kant omlaag',nodeId('pass'),'Surava',reverse(long),'descent'),
    make('pass-la-punt','Korte kant omlaag',nodeId('pass'),'La Punt-Chamues-ch',short,'descent'),
    make('surava-la-punt','Surava – La Punt',nodeId('surava'),'La Punt-Chamues-ch',forward,'combination'),
    make('la-punt-surava','La Punt – Surava',nodeId('la-punt'),'Surava',back,'combination'),
    make('surava-filisur','Deel 1 · Surava – Filisur',nodeId('surava'),'Filisur',[forward[0]],'climb'),
    make('filisur-bergun','Deel 2 · Filisur – Bergün',nodeId('filisur'),'Bergün',[forward[1]],'climb'),
    make('bergun-pass','Deel 3 · Bergün – Albulapas',nodeId('bergun'),'Albulapas',forward.slice(2,4),'climb'),
    make('filisur-surava','Deel 1 · Filisur – Surava',nodeId('filisur'),'Surava',reverse([forward[0]]),'descent'),
    make('bergun-filisur','Deel 2 · Bergün – Filisur',nodeId('bergun'),'Filisur',reverse([forward[1]]),'descent'),
    make('pass-bergun','Deel 3 · Albulapas – Bergün',nodeId('pass'),'Bergün',reverse(forward.slice(2,4)),'descent'),
    ...(includeHeldRail?[make('trein-heen','Treincabine · Surava – La Punt',railNode('surava'),'La Punt-Chamues-ch',['albula-rail'],'combination',
      {viewMode:'train',timeTrialEligible:false,description:'Trap met je eigen fietssnelheid en kijk vanuit de cabine over het spoor, inclusief tunnels.'}),
    make('trein-terug','Treincabine · La Punt – Surava',railNode('la-punt'),'Surava',['-albula-rail'],'combination',
      {viewMode:'train',timeTrialEligible:false,description:'De terugweg vanuit de cabine, met fietssnelheid en de helling van het spoor.'})]:[])
  ];
  const starts=Object.entries(source.anchors).map(([id,a])=>{
    const node=graph.nodes.find(n=>n.id===nodeId(id));
    return {id:node.id,label:a.name,x:node.x,y:node.y,note:'Albulapas · Zwitserland'};
  });
  return {graph,circuits,trials,starts,offset};
}
