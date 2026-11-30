/** Closed, directed circuits on the shared Worldmap graph. A minus prefix rides an edge backwards. */
export const WORLD_MAP_NETWORK_STATS = Object.freeze({ distanceKm: 119.9, roadSegments: 19, cumulativeAscentMeters: 2837 });
export const WORLD_CIRCUITS = [
 {id:'track-one',name:'Track · your own pace',category:'flat',start:'track-gate',description:'One kilometre per lap on the athletics track.',edges:['track-loop']},
 {id:'coast-short',name:'Short Coast Loop',category:'flat',start:'coast-start',description:'A quick coastal loop that returns to the bay.',edges:['coast-west','bay-to-coast-start']},
 {id:'coast-long',name:'Coast & Countryside',category:'flat',start:'bay-junction',description:'Follow the coast and return to the bay through the green countryside.',edges:['coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','hill-to-bay']},
 {id:'windy-ride',name:'Windy Ride',category:'flat',start:'coast-start',description:'10 km through the wind canyon with a Bft 4–7 headwind; return to the start through the valley.',edges:['windy-canyon','bay-to-coast-start']},
 {id:'pine-mtb',name:'Pine Hollow MTB',category:'hills',start:'pine-trailhead',description:'15 km of forest and technical turns, entirely off-road.',edges:['pine-hollow-mtb']},
 {id:'sahara',name:'Sahara Dunes',category:'hills',start:'coast-start',description:'A hidden route through deep sand, with short dunes up to 15%.',edges:['sahara-dunes']},
 {id:'sahara-coast',name:'Sahara & Coast',category:'hills',start:'coast-start',description:'Deep sand through the dunes, followed by a relaxed coastal loop.',edges:['sahara-dunes','coast-west','bay-to-coast-start']},
 {id:'forest-mountains',name:'Forest & Greenfell',category:'hills',start:'pine-trailhead',description:'Technical MTB, the Greenfell climb and a return via the bay.',edges:['pine-hollow-mtb','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','coast-east','east-bay-to-pine-trailhead']},
 {id:'greenfell',name:'Greenfell Loop',category:'hills',start:'hill-gate',description:'A mid-mountain climb with its own descent.',edges:['greenfell-climb','greenfell-descent']},
 {id:'bay-hills',name:'Bay & Greenfell',category:'hills',start:'bay-junction',description:'Follow the coast to Greenfell and return through the valley.',edges:['coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay']},
 {id:'stelvio',name:'Stelvio Loop',category:'mountain',start:'stelvio-gate',description:'Climb the Stelvio, then ride the descent and valley road around the mountain.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'stelvio-three',name:'Stelvio × 3',category:'mountain',start:'stelvio-gate',description:'Three full Stelvio loops via the descent and valley road.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'all-climbs',name:'All Climbs',category:'mountain',start:'stelvio-gate',description:'Cross the Stelvio, follow the valley road to Greenfell, then return.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','-coast-to-track','-hill-to-bay','greenfell-climb','greenfell-descent','-stelvio-gate-to-hill']},
 {id:'ultimate',name:'Ultimate World Loop',category:'mountain',start:'bay-junction',description:'Coast, Sahara, 15 km of MTB, Greenfell, Stelvio, valley road and the track.',edges:['bay-to-coast-start','sahara-dunes','coast-west','coast-east','east-bay-to-pine-trailhead','pine-hollow-mtb','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','-stelvio-gate-to-hill','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-fork-to-track','track-loop','-alpine-fork-to-track','-coast-to-track']}
];
export function compileWorldCircuit(graph,circuit) {
 const edges=new Map(graph.segments.map(s=>[s.id,s]));let node=circuit.start;const legs=[];
 for(const entry of circuit.edges){const reverse=entry.startsWith('-'),id=reverse?entry.slice(1):entry,edge=edges.get(id);if(!edge)throw new Error(`Unknown edge ${id}`);const from=reverse?edge.to:edge.from,to=reverse?edge.from:edge.to;if(from!==node)throw new Error(`Circuit ${circuit.id} disconnected at ${id}: expected ${node}, got ${from}`);legs.push({edgeId:id,fromNodeId:from,toNodeId:to,reverse});node=to;}
 if(node!==circuit.start)throw new Error(`Circuit ${circuit.id} is not closed`);
 const sums=new Map(graph.nodes.map(n=>[n.id,{sum:0,count:0,node:n}]));
 for(const e of graph.segments){const p=e.elevationProfile||[],a=Number(p[0]?.[1]??e.profileBaseMeters??0),b=Number(p.at(-1)?.[1]??e.profileBaseMeters??0);for(const [id,h] of [[e.from,a],[e.to,b]]){const v=sums.get(id);v.sum+=h;v.count++;}}
 const height=id=>{const v=sums.get(id),h=Number(v.node.elevationMeters);return Number.isFinite(h)?h:v.sum/Math.max(v.count,1)};
 let distanceMeters=0,ascentMeters=0;
 for(const leg of legs){const e=edges.get(leg.edgeId),raw=(e.elevationProfile?.length?e.elevationProfile:[[0,e.profileBaseMeters||0],[e.lengthMeters,e.profileBaseMeters||0]]).map(p=>[...p]);if(raw[0][0]>0)raw.unshift([0,raw[0][1]]);if(raw.at(-1)[0]<e.lengthMeters)raw.push([e.lengthMeters,raw.at(-1)[1]]);const a=height(e.from)-raw[0][1],b=height(e.to)-raw.at(-1)[1];let hs=raw.map(p=>p[1]+a+(b-a)*p[0]/e.lengthMeters);if(leg.reverse)hs=hs.reverse();for(let i=1;i<hs.length;i++)ascentMeters+=Math.max(0,hs[i]-hs[i-1]);distanceMeters+=e.lengthMeters;}
 return {...circuit,legs,distanceMeters,ascentMeters};
}
