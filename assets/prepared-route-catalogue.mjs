import {WORLD_CATALOGUE_PUBLIC_REVISION} from './world-course-revisions.mjs?v=4';
// Read the catalogue prepared during the Netlify build in small, bounded requests.
const sectionsFor={world:['base','trials'],extras:['beta','simulations']};
const filePattern=/^(base|trials|beta|simulations)-[a-f0-9]{20}\.json$/;
export function createPreparedCatalogueLoader({fetcher=globalThis.fetch,baseUrl=new URL('./route-catalogue/',import.meta.url),getVersion=()=>globalThis.VRIDE_VERSION,getWorldRevision=()=>WORLD_CATALOGUE_PUBLIC_REVISION}={}){
 let manifestPromise=null;
 const loads=new Map(),chunkLoads=new Map(),queue=[],observers=new Map(),progress=new Map();let active=0;
 const notify=(listener,event)=>{try{listener(event);}catch(error){console.warn('Routelijstvoortgang kon niet worden getoond',error);}};
 const pump=()=>{while(active<3&&queue.length){active++;const {job,resolve,reject}=queue.shift();Promise.resolve().then(job).then(resolve,reject).finally(()=>{active--;pump();});}};
 const bounded=job=>new Promise((resolve,reject)=>{queue.push({job,resolve,reject});pump();});
 async function json(file,cache){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{
   const response=await fetcher(new URL(file,baseUrl),{cache,signal:controller.signal});
   if(!response.ok)throw Error('Routelijstbestand ontbreekt');
   return await response.json();
  }finally{clearTimeout(timer);}
 }
 function manifest(){
  if(!manifestPromise){
   const version=getVersion();
   if(!/^\d+\.\d{8}\.\d{2}$/.test(version??''))return Promise.reject(Error('Routelijstversie ontbreekt'));
   manifestPromise=json('index-'+version+'.json','no-cache').then(data=>{
    if(data?.schema!=='vride.route-catalogue.v1'||(data.worldRevision??null)!==(getWorldRevision()??null)||!Object.keys(sectionsFor).every(k=>sectionsFor[k].every(s=>
     Array.isArray(data.sections?.[s])&&data.sections[s].length>0&&data.sections[s].every(c=>filePattern.test(c.file)&&Number.isInteger(c.count)&&c.count>0&&c.count<=12))))throw Error('Ongeldige routelijst');
    return data;
   }).catch(error=>{manifestPromise=null;throw error;});
  }
  return manifestPromise;
 }
 function chunkRows(chunk){if(!chunkLoads.has(chunk.file)){const job=bounded(()=>json(chunk.file,'default')).then(rows=>{if(!Array.isArray(rows)||rows.length!==chunk.count||rows.some(r=>typeof r?.id!=='string'))throw Error('Onvolledige routelijst');return rows;}).catch(error=>{chunkLoads.delete(chunk.file);throw error;});chunkLoads.set(chunk.file,job);}return chunkLoads.get(chunk.file);}
 function seed(count=20){const n=Math.max(1,Math.min(24,Math.floor(count)||20));return manifest().then(async index=>{const chunks=[];let rows=0;for(const c of index.sections.base){if(rows>=n)break;chunks.push(c);rows+=c.count;}return (await Promise.all(chunks.map(chunkRows))).flat().slice(0,n);});}
 function load(task,onBatch){
  if(!Object.hasOwn(sectionsFor,task))return Promise.reject(Error('Onbekende routelijst'));
  if(!loads.has(task)){
   const state={batches:[],loaded:0,total:0};progress.set(task,state);
   const promise=(async()=>{
    const index=await manifest(),result={},jobs=[];
    for(const section of sectionsFor[task]){
     const chunks=index.sections[section];result[section]=Array(chunks.length);
     chunks.forEach((chunk,i)=>jobs.push({section,chunk,i}));
    }
    state.total=jobs.reduce((sum,job)=>sum+job.chunk.count,0);
    let next=0;
    async function consume(){
     while(next<jobs.length){
      const {section,chunk,i}=jobs[next++];
      const rows=await chunkRows(chunk);
      result[section][i]=rows;
      state.loaded+=rows.length;
      const event={section,index:i,rows,loaded:state.loaded,total:state.total};
      state.batches.push(event);
      if(progress.get(task)===state)for(const listener of observers.get(task)??[])notify(listener,event);
      await new Promise(resolve=>setTimeout(resolve,0));
     }
    }
    await Promise.all(Array.from({length:Math.min(3,jobs.length)},consume));
    for(const section of sectionsFor[task])result[section]=result[section].flat();
    return result;
   })().catch(error=>{if(progress.get(task)===state){loads.delete(task);progress.delete(task);}throw error;});
   loads.set(task,promise);
  }
  const promise=loads.get(task);
  if(typeof onBatch==='function'){
   let listeners=observers.get(task);
   if(!listeners){listeners=new Set();observers.set(task,listeners);}
   listeners.add(onBatch);
   for(const event of progress.get(task)?.batches??[])notify(onBatch,event);
   const release=()=>{listeners.delete(onBatch);if(!listeners.size&&observers.get(task)===listeners)observers.delete(task);};
   promise.then(release,release);
  }
  return promise;
 }
 load.seed=seed;return load;
}
export const loadPreparedCatalogue=createPreparedCatalogueLoader();
export const loadPreparedCatalogueSeed=count=>loadPreparedCatalogue.seed(count);
