// CPU-only source audit. Candidate endpoints are proposed by real visibility;
// the unchanged full source sweep decides whether a continuation exists.
import {createHerriotRareSource} from './herriot-rare-source.mjs';
import {planHerriotRareEncounters,measureHerriotVehicleContacts} from '../assets/landscape-objects/herriot/rare-encounters.mjs';
const session={mode:'single',peloton:false,live:false,activity:'free-ride',paused:false};
const ids=process.argv.slice(2).length?process.argv.slice(2):['herriot-swaledale','herriot-swaledale-reverse'];
for(const routeId of ids){
  const s=await createHerriotRareSource({detail:48,sceneQuality:1,routeId});
  try{
    const edge='herriot-dales-road',length=s.env.edgeInfo(edge).lengthMeters;
    const reverse=routeId.endsWith('-reverse'),offset=reverse?s.route.distanceMeters-length:0,hits=[];
    for(let a=100;a<length-180;a+=20){
      const anchor=offset+a;
      for(let d=180;d<=700&&a+d-30<length-22;d+=40){
        const exit=anchor+d-30,progress=anchor+d/8*5,f=s.frameAt(exit),cam=s.env.viewAt(progress);
        if(!f||!cam)continue;
        const x=f.x+f.tz*1.73,z=f.z-f.tx*1.73;
        if(!s.env.sightClearAt(cam,{x,z,y:f.y+1.6}))hits.push({anchor,canonical:reverse?length-a:a,d,exit,progress});
      }
    }
    const rejected={};let approved=null;
    const asset=s.env.manifest.assets.find(a=>a.id==='yorkshire.1940.seven');
    const spec={bodyWidth:asset.size[0]},width=asset.clearance[0],depth=asset.clearance[1],half=3.25;
    const right=half-width/2-.30,cache=new Map();
    function wheelSample(m,lateral){
      const key=m.toFixed(3)+'|'+lateral.toFixed(3);
      if(cache.has(key))return cache.get(key);
      const f=s.frameAt(m),p=f&&measureHerriotVehicleContacts(s.env,{x:f.x-f.tz*lateral,z:f.z+f.tx*lateral,
        yaw:f.yaw,station:m,edge,width,depth},spec);
      cache.set(key,!!p);return !!p;
    }
    const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
    for(const h of hits){
      let viable=true;
      for(let m=h.anchor-30;m<=h.exit;m+=5){
        const a=ease((m-h.anchor+30)/20),b=ease((m-h.anchor-110)/20),lateral=(-right+2*right*a)*(1-b)-right*b;
        if(!wheelSample(m,lateral)){viable=false;break;}
      }
      if(!viable){rejected['coarse measured wheel contact']=(rejected['coarse measured wheel contact']||0)+1;continue;}
      const p=planHerriotRareEncounters({...s,session,candidateAllowed:c=>c.kind==='pass'&&c.edge===edge&&Math.abs(c.canonical-h.canonical)<.01,
        passSurvey:{edge,canonical:h.canonical,continuationMeters:h.d-100},onCandidate:c=>{rejected[c.reason]=(rejected[c.reason]||0)+1;}});
      if(p.events.length){const e=p.events[0];approved={...h,pathLength:e.pathLength,
        maxGradePct:Math.max(...e.points.map(p=>Math.hypot(p.normal.x,p.normal.z)))*100};break;}
    }
    console.log(JSON.stringify({routeId,possibleOcclusionEndpoints:hits.length,pathRejections:rejected,approved,
      qualification:'centerline occlusion is only a candidate, not full silhouette visibility proof'}));
  }finally{s.dispose();}
}
