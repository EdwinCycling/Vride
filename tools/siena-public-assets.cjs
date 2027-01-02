const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const lock=require('./siena-public-source-lock.json');
const dirs=['assets/beta-route-packages/siena','assets/beta-route-packages/siena-chianti','assets/beta-route-packages/siena-monte','assets/siena-native-extensions'];
const notice='assets/siena-native-NOTICE.html';
const allPaths=new Set(lock.files.map(f=>f.path));
if(lock.schema!=='vride.siena.public-allowlist.v1'||lock.files.length!==26||allPaths.size!==lock.files.length)throw Error('Siena source lock');
const relative=(root,p)=>path.relative(root,p).split(path.sep).join('/');
function isSienaSource(root,p){const r=relative(root,p);return dirs.some(d=>r===d||r.startsWith(d+'/'));}
function permits(root,p){const r=relative(root,p);return dirs.includes(r)||allPaths.has(r);}
function verify(root){for(const f of lock.files){if(!dirs.some(d=>f.path.startsWith(d+'/'))||!/^assets\/[a-z0-9/-]+\/[a-z0-9.-]+$/.test(f.path)||f.bytes>8*1024*1024)throw Error('Unsafe Siena path');const b=fs.readFileSync(path.resolve(root,f.path));if(b.length!==f.bytes||crypto.createHash('sha256').update(b).digest('hex')!==f.sha256)throw Error('Siena source integrity '+f.path);}if(!fs.existsSync(path.join(root,notice)))throw Error('Missing Siena source offer');}
module.exports={dirs,notice,allPaths,isSienaSource,permits,verify};
