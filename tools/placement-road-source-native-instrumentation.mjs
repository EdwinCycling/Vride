// Private native instrumentation only. Serve a transformed copy; never edit or
// deploy the user's ride.html. This hook runs inside the existing WORLD scope
// so all scratch geometry calls are to the real currently loaded builder.
const ANCHOR="  if(pineTrailheadQA)pinePavementModule.mergePineTrailheadPavement(worldLayouts,worldSeamClippers);";
const APRON_ANCHOR="    worldAprons.set(node.id,fan??{x:node.x,y,z:node.y,radius});";
export const ROAD_APRON_HOOK='\n    qaRoadApronOwners.set(node.id,apron);';
export const ROAD_WITNESS_HOOK=`
  // Private QA, exact authored source geometry, no mounted scratch scene.
  const qaRoadApronOwners=new Map();
  window.__qaRoadSourceWitness=async areas=>{
    const [{createRoadChunkCoverageIndex,digestPhysicalGeometry,digestPhysicalOwnerRecords},{collectRoadSourceWitness}]=await Promise.all([
      import('./assets/landscape-objects/placement-source-readiness.mjs'),
      import('./assets/landscape-objects/placement-road-source-witness.mjs')]);
    const byId=new Map(),groups=new Map();
    for(const entry of worldRoadChunks){const segmentId=entry.layout.segment.id,id=JSON.stringify([segmentId,entry.from,entry.to]);if(byId.has(id))throw Error('Duplicate actual road descriptor');byId.set(id,entry);if(!groups.has(segmentId))groups.set(segmentId,{segment:{id:segmentId},chunks:[]});groups.get(segmentId).chunks.push(entry);}
    const index=createRoadChunkCoverageIndex(groups.values()),descriptors=[...new Map(areas.flatMap(a=>index.forArea(a)).map(d=>[d.ownerId,d])).values()];
    const resident=new Map(),matrix=Array.from({length:16},(_,i)=>i%5===0?1:0);
    scene.updateMatrixWorld(true);
    for(const d of descriptors){const entry=byId.get(d.ownerId),m=entry.mesh;if(!m){resident.set(d.ownerId,null);continue;}
      const parts=[{kind:'road',geometry:m.geometry,matrix:[...m.matrixWorld.elements]}];
      for(const child of m.children){if(!child.isMesh)continue;const kind=child.name==='World road gravel verge'?'verge':(child.name==='Crown shore compact earth support'||child.name==='Snowridge compact earth support')?'foundation':'unknown';parts.push({kind,geometry:child.geometry,matrix:[...child.matrixWorld.elements]});}
      resident.set(d.ownerId,parts);
    }
    // These are the exact existing always-mounted junction owner meshes, keyed
    // by their authored node at creation, not inferred from a name or proximity.
    const apronParts=[],apronMissing=[];
    for(const [id,f] of worldAprons){const m=qaRoadApronOwners.get(id);if(!m){apronMissing.push(id);continue;}const box=new THREE.Box3().setFromObject(m);
      if(!areas.some(a=>box.min.x<=a.x+a.radius&&box.max.x>=a.x-a.radius&&box.min.z<=a.z+a.radius&&box.max.z>=a.z-a.radius))continue;
      try{const g=m.geometry,shapeDigest=await digestPhysicalGeometry({positions:g.attributes.position.array,indices:g.index?.array??null});apronParts.push({ownerId:id,shapeDigest,matrix:[...m.matrixWorld.elements]});}catch{apronMissing.push(id);}}
    const apronWitness={ownerIds:apronParts.map(p=>p.ownerId).sort(),digest:apronMissing.length?null:await digestPhysicalOwnerRecords(apronParts),complete:apronMissing.length===0,missing:apronMissing};
    let scratchParts=0,scratchBytes=0;
    const context={buildCommit:window.__qaRoadSourceBaselineCommit,version:window.VRIDE_VERSION,routeId:selectedWorldItinerary()?.id,courseRevision:selectedWorldItinerary()?.courseRevision??null,recordKey:selectedWorldItinerary()?.recordKey??null,legs:selectedWorldItinerary()?.legs.map(l=>[l.edgeId,l.direction]),christmas:XMAS,configKey:placementRuntime?.audit()?.key};
    if(!/^[a-f0-9]{40}$/.test(context.buildCommit??'')||!context.routeId||!context.configKey)throw Error('Missing exact route/build source context');
    const revision=JSON.stringify(['world-source-road-v2',context]);
    const started=performance.now(),witness=await collectRoadSourceWitness({key:'qa-route-local-road-slice',revision,descriptors,maxChunks:32,
      buildScratch:d=>{const entry=byId.get(d.ownerId),parts=[],sources=[],retained=new Set();try{
        for(const run of entry.runs){const p=buildGraphRoadRun(entry.layout,run.from,run.to,entry.material,run.steps,run.unpainted);sources.push(p);for(const g of [p.geometry,p.verge,p.foundation])if(g)retained.add(g);}
        for(const [kind,key] of [['road','geometry'],['verge','verge'],['foundation','foundation']]){const rows=sources.map(p=>p[key]).filter(Boolean);if(!rows.length)continue;
          const geometry=joinedGeometry(rows);if(!geometry)throw Error('Actual road scratch merge failed');if(rows.length>1)for(const g of rows)retained.delete(g);retained.add(geometry);parts.push({kind,geometry,matrix:[...matrix]});scratchParts++;scratchBytes+=geometry.attributes.position.array.byteLength+(geometry.index?.array.byteLength??0);}
        return {parts,dispose:()=>{for(const g of retained)g.dispose();}};
      }catch(e){for(const g of retained)g.dispose();throw e;}},
      readResident:d=>resident.get(d.ownerId),yieldChunk:()=>new Promise(resolve=>setTimeout(resolve,0))});
    return {...witness,context,apronWitness:{...apronWitness,revision},chunkRoadAndApronReady:witness.sourceSlice.complete&&apronWitness.complete,descriptorCount:index.count,requiredCount:descriptors.length,residentAtSnapshot:[...resident.values()].filter(Boolean).length,scratchParts,scratchBytes,elapsedMs:performance.now()-started,terrainComplete:false,staticComplete:false,placementReady:false};
  };
`;
export function injectRoadSourceWitness(html){
 if(typeof html!=='string'||html.split(ANCHOR).length!==2||html.split(APRON_ANCHOR).length!==2||html.includes('window.__qaRoadSourceWitness='))throw Error('Actual WORLD source hook anchor missing or ambiguous');
 return html.replace(ANCHOR,ANCHOR+ROAD_WITNESS_HOOK).replace(APRON_ANCHOR,APRON_ANCHOR+ROAD_APRON_HOOK);
}
