/** Closed, directed circuits on the shared Worldmap graph. A minus prefix rides an edge backwards. */
export const WORLD_MAP_NETWORK_STATS = Object.freeze({ distanceKm: 119.9, roadSegments: 19, cumulativeAscentMeters: 2837 });
export const WORLD_CIRCUITS = [
 {id:'track-one',name:'Track · eigen tempo',category:'flat',start:'track-gate',description:'Eén kilometer per ronde op de atletiekbaan.',edges:['track-loop']},
 {id:'coast-short',name:'Korte kustronde',category:'flat',start:'coast-start',description:'Een snelle ronde langs de kust en terug naar de baai.',edges:['coast-west','bay-to-coast-start']},
 {id:'coast-long',name:'Kust & binnenland',category:'flat',start:'bay-junction',description:'Langs de kust en via het groene binnenland terug naar de baai.',edges:['coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','hill-to-bay']},
 {id:'windy-ride',name:'Windy Ride',category:'flat',start:'coast-start',description:'10 km windkloof met Bft 4–7 tegenwind; via de vallei terug naar de start.',edges:['windy-canyon','bay-to-coast-start']},
 {id:'pine-mtb',name:'Pine Hollow MTB',category:'hills',start:'pine-trailhead',description:'15 km bos en technische bochten, volledig offroad.',edges:['pine-hollow-mtb']},
 {id:'sahara',name:'Sahara Dunes',category:'hills',start:'coast-start',description:'Onzichtbare route door zwaar zand, met korte duinen tot 15%.',edges:['sahara-dunes']},
 {id:'sahara-coast',name:'Sahara & kust',category:'hills',start:'coast-start',description:'Zwaar zand door de duinen, gevolgd door een rustige kustlus.',edges:['sahara-dunes','coast-west','bay-to-coast-start']},
 {id:'forest-mountains',name:'Bos & Greenfell',category:'hills',start:'pine-trailhead',description:'Technische MTB, Greenfell en terug via de baai.',edges:['pine-hollow-mtb','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','coast-east','east-bay-to-pine-trailhead']},
 {id:'greenfell',name:'Greenfell ronde',category:'hills',start:'hill-gate',description:'Een middelgebergteklim met een eigen afdaling.',edges:['greenfell-climb','greenfell-descent']},
 {id:'bay-hills',name:'Baai & Greenfell',category:'hills',start:'bay-junction',description:'Langs de kust naar Greenfell en via de vallei terug.',edges:['coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay']},
 {id:'stelvio',name:'Stelvio ronde',category:'mountain',start:'stelvio-gate',description:'Beklim de Stelvio en volg de afdaling en de dalweg rond de berg.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'stelvio-three',name:'Stelvio × 3',category:'mountain',start:'stelvio-gate',description:'Drie volledige Stelvio-ronden via de afdaling en dalweg.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'all-climbs',name:'Alle bergen',category:'mountain',start:'stelvio-gate',description:'Over de Stelvio, via de dalweg naar Greenfell en terug.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','-coast-to-track','-hill-to-bay','greenfell-climb','greenfell-descent','-stelvio-gate-to-hill']},
 {id:'ultimate',name:'De ultieme wereldronde',category:'mountain',start:'bay-junction',description:'Kust, Sahara, 15 km MTB, Greenfell, Stelvio, dalweg en de track.',edges:['bay-to-coast-start','sahara-dunes','coast-west','coast-east','east-bay-to-pine-trailhead','pine-hollow-mtb','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','-stelvio-gate-to-hill','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-fork-to-track','track-loop','-alpine-fork-to-track','-coast-to-track']}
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
