const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
for(const name of ['stravaApi','oauthHelpers']){
const base=path.join(__dirname,'..','netlify','functions','strava',name);
const source=fs.readFileSync(base+'.ts','utf8');
const output='// Generated from '+name+'.ts by tools/build-strava-api.cjs.\n'+ts.transpileModule(source,{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,newLine:ts.NewLineKind.LineFeed}
}).outputText;
if(process.argv.includes('--check')){
  if(fs.readFileSync(base+'.mjs','utf8').replace(/\r\n/g,'\n')!==output)throw Error('Strava API output is stale.');
}else fs.writeFileSync(base+'.mjs',output);
}
