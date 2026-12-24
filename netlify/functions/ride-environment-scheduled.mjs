import {readFile} from 'node:fs/promises';
import {basename,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadFixedReverseGeo} from '../../assets/history-reverse-geo.mjs';
import {environmentAdmin} from './ride-environment/admin.mjs';
import {runEnvironmentSchedule} from './ride-environment/worker.mjs';

const allowed=new Set(['geonames-cities500-20261224.json.gz','ne-countries-50m-v1.json','bag-woonplaatsen-20261223.json','bag-woonplaatsen-20261223.json.gz']);
let geoPromise;
async function publicAsset(url){
 const name=basename(fileURLToPath(url));if(!allowed.has(name))throw Error('Unknown public asset');
 const roots=[new URL('../../assets/geo-public/',import.meta.url),new URL('./assets/geo-public/',import.meta.url)];
 for(const root of roots){try{return new Response(await readFile(new URL(name,root)));}catch{}}
 // Netlify includes the files at the project-relative path in the function bundle.
 try{return new Response(await readFile(join(process.cwd(),'assets','geo-public',name)));}catch{throw Error('Public asset unavailable');}
}
function geo(){return geoPromise??=loadFixedReverseGeo({readPublicAsset:publicAsset}).catch(error=>{geoPromise=null;throw error;});}
export default async function scheduled(){
 try{const {store}=environmentAdmin();await runEnvironmentSchedule({store,loadGeo:geo});return new Response(null,{status:204});}
 catch{return new Response(null,{status:503});}
}
export const config={schedule:'*/5 * * * *'};
