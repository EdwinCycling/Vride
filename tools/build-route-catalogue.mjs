// Prepare only the reviewed, public route catalogue in the allowlisted build.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const root=path.resolve(process.argv[2]||'.');
const originalFetch=globalThis.fetch;
globalThis.fetch=async (url,options)=>{
 if(String(url).startsWith('file:'))return new Response(await fs.readFile(fileURLToPath(url)));
 return originalFetch(url,options);
};
try {
 const {buildWorldCatalogue,buildExtraCatalogue}=await import(pathToFileURL(path.join(root,'assets/route-catalogue-worker.mjs')));
 const {estimateRouteSummary}=await import(pathToFileURL(path.join(root,'assets/catalogue-eta.mjs')));
 const sections={base:[],trials:[],beta:[],simulations:[]};
 const send=(section,rows)=>{if(!Object.hasOwn(sections,section))throw Error('Unknown catalogue section');sections[section].push(...rows);};
 await buildWorldCatalogue(send);
 await buildExtraCatalogue(send);
 // A new area may expand the selection deliberately, never by uncontrolled generation.
 if(sections.trials.length>300)throw Error('Public trial catalogue exceeded 300-record review budget');
 const dir=path.join(root,'assets','route-catalogue');
 await fs.mkdir(dir,{recursive:true});
 const {WORLD_CATALOGUE_PUBLIC_REVISION}=await import(pathToFileURL(path.join(root,'assets/world-course-revisions.mjs')));
 const manifest={schema:'vride.route-catalogue.v1',worldRevision:WORLD_CATALOGUE_PUBLIC_REVISION,sections:{}};
 for(const [section,rows] of Object.entries(sections)){
  if(!rows.length)throw Error('Empty catalogue section '+section);
  if(section!=='beta')for(const row of rows)Object.assign(row,estimateRouteSummary(row,{}));
  const chunks=[];
  for(let i=0;i<rows.length;i+=12){
   const bytes=Buffer.from(JSON.stringify(rows.slice(i,i+12)));
   const hash=createHash('sha256').update(bytes).digest('hex').slice(0,20);
   const file=section+'-'+hash+'.json';
   await fs.writeFile(path.join(dir,file),bytes);
   chunks.push({file,count:Math.min(12,rows.length-i)});
  }
  manifest.sections[section]=chunks;
 }
 const version=(await fs.readFile(path.join(root,'version.js'),'utf8')).match(/window\.VRIDE_VERSION = '(\d+\.\d{8}\.\d{2})'/)?.[1];
 if(!version)throw Error('Missing Vride version');
 await fs.writeFile(path.join(dir,'index-'+version+'.json'),JSON.stringify(manifest));
 console.log('Prepared public route catalogue:',Object.entries(sections).map(([key,rows])=>key+'='+rows.length).join(', '));
} finally {globalThis.fetch=originalFetch;}
