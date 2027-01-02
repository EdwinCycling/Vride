// CPU-only. Run with node --no-warnings --experimental-vm-modules.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {SourceTextModule} from 'node:vm';

const root=process.cwd(),html=fs.readFileSync('ride.html','utf8');
const inline=[...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const source=inline.find(s=>s.includes('window.beginIcsActivity ='));
if(!source)throw Error('Missing inline activity module');
const base=pathToFileURL(path.join(root,'ride.html')).href;
const modules=new Map([[base,new SourceTextModule(source,{identifier:base})]]);
function resolve(specifier,ref){
 if(specifier==='three')return new URL('./assets/vendor/three/0.160.0/build/three.module.js',base).href;
 if(specifier.startsWith('three/addons/'))return new URL('./assets/vendor/three/0.160.0/examples/jsm/'+specifier.slice(13),base).href;
 if(specifier.startsWith('/'))return new URL('.'+specifier,base).href;
 return new URL(specifier,ref).href;
}
await modules.get(base).link((specifier,ref)=>{
 const url=resolve(specifier,ref.identifier);
 if(!url.startsWith('file:'))throw Error('External import '+specifier);
 if(!modules.has(url))modules.set(url,new SourceTextModule(fs.readFileSync(fileURLToPath(url),'utf8'),{identifier:url}));
 return modules.get(url);
});
console.log('Static inline module linked:',modules.size,'modules. No evaluation or browser.');
