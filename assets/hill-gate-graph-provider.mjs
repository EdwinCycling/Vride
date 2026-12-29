import {createHillGateRoundabout} from './hill-gate-roundabout.mjs?v=1';
// Private QA-only until the actual mesh/metadata acceptance and release gates.
export function hillGateQAEnabled(testTrainer,params){return testTrainer===true&&params?.get('qaHillGateRoundabout')==='on';}
export function hillGateRenderedGraph(rendered,enabled=false){return enabled?createHillGateRoundabout(rendered):rendered;}
// Raw atlas coordinates stay raw. Only the five trimmed segments and the new
// short physical road geometry are projected into their original atlas plane.
export function hillGateAtlasGraph(raw,rendered){
 if(!rendered?.hillGateRoundabout)return raw;
 const plan=rendered.hillGateRoundabout,rawById=new Map(raw.segments.map(e=>[e.id,e])),renderedById=new Map(rendered.segments.map(e=>[e.id,e]));
 const map=([x,z])=>[500+x/13.2,250+z/13.2],nodes=raw.nodes.filter(n=>n.id!=='hill-gate');
 for(const n of rendered.nodes)if(n.id.startsWith('hill-rb-')){const [x,y]=map([n.x,n.y]);nodes.push({...n,x,y});}
 const segments=raw.segments.map(e=>{if(!plan.arms[e.id])return e;const q=renderedById.get(e.id),a=plan.arms[e.id],points=e.mapPoints.map(p=>[...p]),atStart=a.oldFrom==='hill-gate',p=map([rendered.nodes.find(n=>n.id===a.anchorId).x,rendered.nodes.find(n=>n.id===a.anchorId).y]);if(atStart)points[0]=p;else points[points.length-1]=p;return {...q,mapPoints:points};});
 for(const s of rendered.segments)if(s.hillRoundaboutPhysical&&!rawById.has(s.id))segments.push({...s,mapPoints:s.mapPoints.map(map)});
 return {...raw,nodes,segments,junctions:rendered.junctions,startSegments:rendered.startSegments,hillGateRoundabout:plan};
}

export function hillGateAtlasStarts(starts,atlas){if(!atlas.hillGateRoundabout)return starts;const node=atlas.nodes.find(n=>n.id===atlas.hillGateRoundabout.freeStart);return starts.map(p=>p.id==='hill-gate'?{...p,id:node.id,x:node.x,y:node.y}:p);}
