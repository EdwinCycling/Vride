import {createReverseGeoStore} from './history-reverse-geo-store.mjs';
import {createReverseGeoWorkerClient,currentReverseGeoRecord,listReverseGeoCandidates,runReverseGeoBatch} from './history-reverse-geo-job.mjs?v=1';

/** A single local job per workspace. Closing the analysis view leaves it
 * running while the account and browser tab remain active. */
export function createReverseGeoManager({getOwner,store=createReverseGeoStore(),makeWorker=createReverseGeoWorkerClient,settings=globalThis.localStorage}={}){
 let task=null,controller=null,worker=null;
 let state={phase:'idle'},listeners=new Set();
 const publish=value=>{state=value;for(const listener of listeners)listener({...state});};
 const key=owner=>'vride-reverse-geo-auto:'+owner;
 const auto=owner=>{try{return !!owner&&settings.getItem(key(owner))==='yes';}catch{return false;}};
 function setAuto(owner,enabled){
  if(!owner||getOwner()!==owner)throw Error('Account changed');
  settings.setItem(key(owner),enabled?'yes':'no');
 }
 function closeWorker(){worker?.close();worker=null;}
 function stop(){controller?.abort();closeWorker();}
 async function inspect({owner,rows,years,service,alive=()=>true}){
  const candidates=await listReverseGeoCandidates({owner,rows,years,service,getOwner,alive});
  const saved=await store.list(owner);
  if(getOwner()!==owner||!alive())throw Error('Account or view changed');
  const byId=new Map(saved.map(r=>[r.id,r]));
  return {candidates,records:candidates.filter(c=>currentReverseGeoRecord(byId.get(c.id),c,owner)).map(c=>({...c,labels:byId.get(c.id).labels}))};
 }
 function start({owner,rows,years,service,confirmed=false}){
  if(task)return task;
  if(!confirmed||!owner||getOwner()!==owner)return Promise.reject(Error('Local geo consent required'));
  controller=new AbortController();const signal=controller.signal;
  publish({phase:'scanning'});
  const run=(async()=>{
   try{
    const candidates=await listReverseGeoCandidates({owner,rows,years,service,getOwner,alive:()=>!signal.aborted});
    if(signal.aborted||getOwner()!==owner)throw Error('Cancelled');
    let client;
    const lookup=points=>{if(!client){worker=makeWorker();client=worker;}return client.lookup(points);};
    const result=await runReverseGeoBatch({owner,getOwner,candidates,service,store,lookup,confirmed:true,signal,
     onProgress:p=>publish({phase:'running',...p})});
    publish({phase:'complete',...result});return result;
   }catch{
    publish({phase:signal.aborted||getOwner()!==owner?'stopped':'error'});return null;
   }finally{closeWorker();controller=null;}
  })();
  task=run;void run.finally(()=>{if(task===run)task=null;});return run;
 }
 async function clear(owner){
  if(!owner||getOwner()!==owner)throw Error('Account changed');
  setAuto(owner,false);stop();if(task)await task;
  if(getOwner()!==owner)throw Error('Account changed');
  await store.clear(owner);publish({phase:'idle'});
 }
 async function readForRide(owner,id,service){
  if(!owner||getOwner()!==owner||!service?.readOriginalGpsIdentity)return null;
  const saved=await store.get(owner,id);
  if(!saved||getOwner()!==owner)return null;
  const hash=await service.readOriginalGpsIdentity(id);if(!hash||getOwner()!==owner)return null;
  return getOwner()===owner&&currentReverseGeoRecord(saved,{id,sourceGpsHash:hash},owner)?saved:null;
 }
 async function lookupOnce(owner,points){
  if(!owner||getOwner()!==owner)return null;
  const client=makeWorker();try{const labels=await client.lookup(points);return getOwner()===owner?labels:null;}
  finally{client.close();}
 }
 async function lookupStravaOnce(owner,points){
  if(!owner||getOwner()!==owner)return null;
  const client=makeWorker();try{const labels=await client.lookupStravaOwner(points);return getOwner()===owner?labels:null;}
  finally{client.close();}
 }
 function reset(){stop();publish({phase:'idle'});}
 return {start,stop,reset,inspect,clear,readForRide,lookupOnce,lookupStravaOnce,auto,setAuto,
  get state(){return {...state};},subscribe(fn){listeners.add(fn);fn({...state});return()=>listeners.delete(fn);}};
}
