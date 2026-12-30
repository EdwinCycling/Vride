import {HILL_GATE_PUBLIC_REVISION} from './hill-gate-graph-provider.mjs?v=1';
import {windyBayWorldRevision} from './windy-bay-mode.mjs?v=1';
// Read the catalogue prepared during the Netlify build in small, bounded requests.
const sectionsFor={world:['base','trials'],extras:['beta','simulations']};
const filePattern=/^(base|trials|beta|simulations)-[a-f0-9]{20}\.json$/;
export function createPreparedCatalogueLoader({fetcher=globalThis.fetch,baseUrl=new URL('./route-catalogue/',import.meta.url),getVersion=()=>globalThis.VRIDE_VERSION,getWorldRevision=()=>windyBayWorldRevision(HILL_GATE_PUBLIC_REVISION)}={}){
 let manifestPromise=null;
 const loads=new Map(),chunkLoads=new Map(),queue=[];let active=0;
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
 function load(task){
  if(!Object.hasOwn(sectionsFor,task))return Promise.reject(Error('Onbekende routelijst'));
  if(!loads.has(task)){
   const promise=(async()=>{
    const index=await manifest(),result={},jobs=[];
    for(const section of sectionsFor[task]){
     const chunks=index.sections[section];result[section]=Array(chunks.length);
     chunks.forEach((chunk,i)=>jobs.push({section,chunk,i}));
    }
    let next=0;
    async function consume(){
     while(next<jobs.length){
      const {section,chunk,i}=jobs[next++];
      const rows=await chunkRows(chunk);
      result[section][i]=rows;
      await new Promise(resolve=>setTimeout(resolve,0));
     }
    }
    await Promise.all(Array.from({length:Math.min(3,jobs.length)},consume));
    for(const section of sectionsFor[task])result[section]=result[section].flat();
    return result;
   })().catch(error=>{loads.delete(task);throw error;});
   loads.set(task,promise);
  }
  return loads.get(task);
 }
 load.seed=seed;return load;
}
export const loadPreparedCatalogue=createPreparedCatalogueLoader();
export const loadPreparedCatalogueSeed=count=>loadPreparedCatalogue.seed(count);
