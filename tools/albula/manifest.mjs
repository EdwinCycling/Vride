import {readFileSync,writeFileSync,readdirSync,lstatSync} from 'node:fs';
import {join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../../assets/albula-runtime/',import.meta.url));
function walk(dir){
  return readdirSync(dir).sort().flatMap(name=>{
    const p=join(dir,name),s=lstatSync(p);
    if(s.isSymbolicLink())throw Error('Symbolische koppeling '+p);
    return s.isDirectory()?walk(p):[p];
  });
}
const files=walk(root).filter(p=>relative(root,p)!=='manifest.json').map(p=>{
  const b=readFileSync(p);
  return {path:relative(root,p).replaceAll('\\','/'),bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};
});
const out=JSON.stringify({schema:'vride.albula.runtime.v1',files})+'\n',path=join(root,'manifest.json');
if(process.argv.includes('--check')){
  if(readFileSync(path,'utf8')!==out)throw Error('Albula-manifest komt niet overeen');
  console.log('Albula-bestanden gecontroleerd: '+files.length);
}else writeFileSync(path,out);
