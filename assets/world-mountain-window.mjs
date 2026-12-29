// Finite windows reuse the original road and elevation without adding parallel
// roads to the free-ride graph. Slices exist only for the selected itinerary.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function height(edge,d){
  if(edge.nativePoseAt)return edge.nativePoseAt(d).y;
  const p=edge.elevationProfile;
  if(!p?.length)throw Error('Hoogteprofiel ontbreekt voor '+edge.id);
  let lo=0,hi=p.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(p[m][0]<d)lo=m;else hi=m;}
  const [a,y]=p[lo],[b,z]=p[hi];
  return y+(z-y)*clamp((d-a)/(b-a||1),0,1);
}
function windowPoints(points,from,to,length){
  if(!points||points.length<2)throw Error('Weggeometrie ontbreekt');
  const stations=[0];
  for(let i=1;i<points.length;i++)stations.push(stations.at(-1)+Math.hypot(
    points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const total=stations.at(-1)||1;
  const at=d=>{
    const s=d/length*total;
    let i=1;while(i<stations.length-1&&stations[i]<s)i++;
    const t=clamp((s-stations[i-1])/(stations[i]-stations[i-1]||1),0,1);
    return points[i-1].map((v,j)=>v+(points[i][j]-v)*t);
  };
  return [at(from),...points.filter((_,i)=>stations[i]>from/length*total&&stations[i]<to/length*total),at(to)];
}
export function createWorldMountainWindow(graph,route,from,to,prefix){
  const edges=new Map(graph.segments.map(e=>[e.id,e]));
  const path=route.edges.map(token=>({reverse:token.startsWith('-'),edge:edges.get(token.replace(/^-/,'') )}));
  if(path.some(p=>!p.edge))throw Error('Onbekende bergweg');
  const total=path.reduce((n,p)=>n+p.edge.lengthMeters,0);
  if(!(from>=0&&to<=total+.001&&to>from))throw Error('Ongeldig klimvenster');
  let offset=0,start=null,startHeight=null,endHeight=null;
  const tokens=[],slices=[];
  for(const [i,{edge,reverse}] of path.entries()){
    const length=edge.lengthMeters,a=Math.max(0,from-offset),b=Math.min(length,to-offset);
    offset+=length;
    if(b-a<.00001)continue;
    const lo=reverse?length-b:a,hi=reverse?length-a:b;
    const full=lo<.00001&&hi>length-.00001;
    const id=full?edge.id:prefix+'-'+i;
    const first=full?edge.from:lo<.00001?edge.from:id+'-a';
    const last=full?edge.to:hi>length-.00001?edge.to:id+'-b';
    if(!full)slices.push({id,edgeId:edge.id,from:lo,to:hi});
    if(start===null){start=reverse?last:first;startHeight=height(edge,reverse?hi:lo);}
    endHeight=height(edge,reverse?lo:hi);
    tokens.push((reverse?'-':'')+id);
  }
  if(!tokens.length)throw Error('Leeg klimvenster');
  return {start,edges:tokens,mountainSlices:slices,lengthMeters:to-from,netMeters:endHeight-startHeight};
}
export function withWorldMountainWindows(graph,trial){
  if(!trial?.mountainSlices)return graph;
  const nodes=[...graph.nodes],segments=[...graph.segments],parents=new Map(segments.map(e=>[e.id,e]));
  for(const slice of trial.mountainSlices){
    if(parents.has(slice.id))continue;
    const parent=parents.get(slice.edgeId),{from,to,id}=slice;
    if(!parent||!(from>=0&&to<=parent.lengthMeters&&to>from))throw Error('Ongeldig klimdeel');
    const length=to-from,points=windowPoints(parent.mapPoints,from,to,parent.lengthMeters);
    const a=from<.00001?parent.from:id+'-a',b=to>parent.lengthMeters-.00001?parent.to:id+'-b';
    const addNode=(node,p,d)=>{
      if(nodes.some(n=>n.id===node))return;
      const pose=parent.nativePoseAt?.(d);
      nodes.push({id:node,x:p[0],y:p[1],elevationMeters:height(parent,d),
        ...(pose?{worldPosition:[pose.x,pose.z]}:{})});
    };
    addNode(a,points[0],from);addNode(b,points.at(-1),to);
    const profile=(source,at)=>[[0,at(from)],...(source??[]).filter(([d])=>d>from&&d<to)
      .map(([d,h])=>[d-from,h]),[length,at(to)]];
    const edge={id,name:trial.name,from:a,to:b,kind:parent.kind,lengthMeters:length,mapPoints:points,
      sourceEdgeId:parent.id,sourceFrom:from,sourceTo:to,geometryNativeExact:true,geometryExtension:true,
      surfaceSource:{id:parent.id,from:from/parent.lengthMeters,to:to/parent.lengthMeters},
      allowedDirections:parent.allowedDirections??{forward:true,reverse:true},
      elevationProfile:profile(parent.elevationProfile,d=>height(parent,d))};
    if(parent.sourceElevationProfile){
      const p=parent.sourceElevationProfile,at=d=>{let i=1;while(i<p.length-1&&p[i][0]<d)i++;
        const [a,y]=p[i-1],[b,z]=p[i];return y+(z-y)*clamp((d-a)/(b-a||1),0,1);};
      edge.sourceElevationProfile=profile(p,at);
    }
    if(parent.nativePoseAt){
      edge.nativePoseAt=d=>parent.nativePoseAt(from+clamp(d,0,length));
      edge.nativeGradeAt=d=>parent.nativeGradeAt(from+clamp(d,0,length));
    }
    if(parent.sharedRoad)edge.sharedRoad={...parent.sharedRoad,
      sample:t=>parent.sharedRoad.sample((from+clamp(t,0,1)*length)/parent.lengthMeters)};
    segments.push(edge);parents.set(id,edge);
  }
  return {...graph,nodes,segments};
}
