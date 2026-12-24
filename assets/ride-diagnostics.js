export const DIAGNOSTIC_KEY='vride-ride-diagnostics-v1';
const MAX=48;
const FIELDS=new Set(['route','phase','error','protocol','trigger','threshold','target','elapsed','saved','frames','frameP50','frameP95','frameP99','worstFrame','slowFrames25','slowFrames50','worstAtMeters','precedingSceneMs','precedingRenderMs','precedingHudMs','maxCheckpointMs','slowCheckpointFrames','precedingGpuCallMs','precedingLodMs','precedingGeometryDelta','precedingTextureDelta','precedingProgramDelta','precedingDrawCalls','precedingTriangles']);
const label=value=>/^[a-zA-Z0-9._ -]{1,48}$/.test(String(value))?String(value):undefined;
export function createRideDiagnostics({storage,version='',now=()=>Date.now()}){
  let entries=[];
  try{const saved=JSON.parse(storage.getItem(DIAGNOSTIC_KEY)||'[]');if(Array.isArray(saved))entries=saved.slice(-MAX);}catch{}
  const add=(event,data={})=>{
    const name=label(event);
    if(!name)return;
    const safe={};
    for(const [k,v] of Object.entries(data))if(FIELDS.has(k)){
      const clean=Number.isFinite(v)?Math.round(v*10)/10:typeof v==='boolean'?v:label(v);
      if(clean!==undefined)safe[k]=clean;
    }
    entries.push({time:new Date(now()).toISOString(),event:name,...safe});
    entries=entries.slice(-MAX);
    try{storage.setItem(DIAGNOSTIC_KEY,JSON.stringify(entries));}catch{}
  };
  return {add,report:()=>JSON.stringify({version,events:entries},null,2)};
}
