// A failed or unsupported worker must never leave the picker waiting forever.
export function loadCatalogueInWorker(task,{WorkerClass=globalThis.Worker,timeoutMs=45000,hillGateQA,pineTrailheadQA,pineTerrainLedQA=false,onBatch}={}){
 return new Promise((resolve,reject)=>{
  if(typeof WorkerClass!=='function'){reject(Error('Routeworker is niet beschikbaar'));return;}
  let worker,timer,settled=false;
  const finish=(error,result)=>{
   if(settled)return;
   settled=true;
   clearTimeout(timer);
   worker?.terminate();
   if(error)reject(error);else resolve(result);
  };
  try{
   worker=new WorkerClass(new URL('./route-catalogue-worker.mjs?v=24',import.meta.url),{type:'module'});
   const sections={},counts={};let loaded=0;
   worker.onmessage=({data})=>{
    if(data?.type==='batch'&&Array.isArray(data.rows)){
     (sections[data.section]??=[]).push(...data.rows);
     const index=counts[data.section]??0;counts[data.section]=index+1;loaded+=data.rows.length;
     if(onBatch)try{onBatch({section:data.section,index,rows:data.rows,loaded,total:null});}catch(error){console.warn('Routelijstvoortgang kon niet worden getoond',error);}
    }else if(data?.type==='done')finish(null,sections);
    else if(data?.type==='error')finish(Error(data.message||'Routeberekening mislukt'));
   };
   worker.onerror=event=>{event.preventDefault?.();finish(Error('Routeworker kon niet worden gestart'));};
   timer=setTimeout(()=>finish(Error('Routeberekening duurde te lang')),timeoutMs);
   worker.postMessage({task,...(typeof hillGateQA==='boolean'?{hillGateQA}:{}),...(typeof pineTrailheadQA==='boolean'?{pineTrailheadQA}:{}),...(pineTerrainLedQA?{pineTerrainLedQA:true}:{})});
  }catch(error){finish(error);}
 });
}
