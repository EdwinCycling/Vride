import {localDateKey,nextDay} from './analytics-summary.mjs';

function computeInBackground(payload,signal){
 if(typeof Worker!=='function')return new Promise((resolve,reject)=>{
  setTimeout(()=>{if(signal.aborted){reject(Error('Stopped'));return;}
   import('./indiana-background-model.mjs').then(({buildStravaIndianaBackground})=>{
    if(signal.aborted)throw Error('Stopped');return buildStravaIndianaBackground(payload);
   }).then(resolve,reject);
  },0);
 });
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./indiana-background-worker.mjs',import.meta.url),{type:'module'});
  const finish=(error,result)=>{signal.removeEventListener('abort',abort);worker.terminate();error?reject(error):resolve(result);};
  const abort=()=>finish(Error('Stopped'));
  signal.addEventListener('abort',abort,{once:true});
  worker.onmessage=({data})=>finish(data.error?Error('Index unavailable'):null,data.result);
  worker.onerror=()=>finish(Error('Index unavailable'));
  if(signal.aborted){abort();return;}worker.postMessage(payload);
 });
}

/** Runs only for an enabled owner route feed. All indices are session-only. */
export function createIndianaBackground({feed,getOwner,getRows,compute=computeInBackground,
 getTimezone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Amsterdam',now=()=>new Date()}){
 let owner=null,revision=null,controller=null,index=null,lines=new Map(),state={phase:'idle'},generation=0;
 const listeners=new Set();
 const publish=value=>{state=value;for(const listener of listeners)listener({...value});};
 function reset(){generation++;controller?.abort();controller=null;owner=null;revision=null;index=null;lines=new Map();publish({phase:'idle'});}
 async function update(snapshot){
  const uid=getOwner();
  if(!uid||!snapshot.enabled){if(owner||index)reset();return;}
  if(owner&&owner!==uid)reset();
  if(snapshot.phase!=='ready'){
   if(controller){generation++;controller.abort();controller=null;revision=null;}
   return;
  }
  if(owner===uid&&revision===snapshot.revision)return;
  const gen=++generation;controller?.abort();const abort=controller=new AbortController();
  owner=uid;revision=snapshot.revision;const rev=revision;
  const active=()=>!abort.signal.aborted&&generation===gen&&getOwner()===uid&&owner===uid;
  publish({phase:'running'});
  try{
   const raw=await getRows(uid);if(!active())return;
   const summaries=raw.filter(r=>r&&['strava-api','strava-export'].includes(r.source)&&
    (r.type??r.rideType)==='outdoor').map(r=>({id:r.id,source:r.source,type:'outdoor',startedAt:r.startedAt,
     routeName:r.routeName||'',groupSize:r.groupSize??r.teamSize??null}));
   const routes=feed.getRidesForOwner(uid);
   const timezone=getTimezone(),untilDay=nextDay(localDateKey(now().toISOString(),timezone));
   const result=await compute({feed:routes,summaries,timezone,untilDay},abort.signal);
   if(!active()||feed.snapshot().revision!==rev)return;
   index=result;lines=new Map(routes.map(r=>[r.id,r.polyline]));publish({phase:'ready',indexed:result.rides.length,scored:result.scored});
  }catch{if(active()){revision=null;publish({phase:'error'});}}
  finally{if(controller===abort)controller=null;}
 }
 const unsubscribe=feed.subscribe(s=>void update(s));
 return {get state(){return {...state};},getIndexForOwner:uid=>uid&&uid===owner&&getOwner()===uid?index:null,
  seedCache(uid,cache,routes){
   const current=uid&&uid===owner&&getOwner()===uid?index:null;if(!current)return;
   const currentLines=new Map(routes.map(r=>[r.id,r.polyline]));
   for(const r of current.rides)if(lines.has(r.id)&&lines.get(r.id)===currentLines.get(r.id))cache.set(r.id,{line:lines.get(r.id),tileIds:r.tileIds});
  },
  subscribe(fn){listeners.add(fn);fn({...state});return()=>listeners.delete(fn);},
  destroy(){unsubscribe();reset();listeners.clear();}};
}
