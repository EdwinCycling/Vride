// Stable across the catalogue and rendered graph. Include the directed physical
// roads, their profiles and junction heights so a changed road gets a new record.
export function herriotPhysicalCourseRevision(graph,legs,revision){
 const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
 const nodeData=id=>{const n=nodes.get(id);return [id,n?.worldPosition??null,n?.elevationMeters??null];};
 const physical=legs.map(({edgeId,fromNodeId,toNodeId,edge})=>[
  edgeId,nodeData(fromNodeId),nodeData(toNodeId),edge.lengthMeters,edge.geometryPoints??null,
  edge.elevationProfile??null,edge.roadWidthMeters??null,edge.roadFinish??null,edge.surfaceKind??null
 ]);
 const json=JSON.stringify(physical);
 let a=0x811c9dc5,b=0x9e3779b9;
 for(let i=0;i<json.length;i++){
  const c=json.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^c,0x85ebca6b);
 }
 const hex=n=>(n>>>0).toString(16).padStart(8,'0');
 return revision+'-'+hex(a)+hex(b);
}
