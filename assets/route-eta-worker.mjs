import {estimateRouteSummary} from './catalogue-eta.mjs?v=3';
self.onmessage=({data})=>{
 try{self.postMessage({summaries:data.routes.map(route=>estimateRouteSummary(route,data.rider))});}
 catch(error){self.postMessage({error:error?.message||String(error)});}
};
