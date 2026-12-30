import fs from 'node:fs';
import {fileURLToPath} from 'node:url';

// Summarize only objects actually present in the native WebGL scene.
// A named component is reported separately from a directly placed object.
const reportFile=process.argv[2];
if(!reportFile)throw Error('Usage: node tools/herriot-coverage.mjs native-report.json [coverage.md]');
const reportFiles=[reportFile,...process.argv.slice(4)];
const report=reportFiles.flatMap(file=>{
 const rows=JSON.parse(fs.readFileSync(file,'utf8'));
 if(!Array.isArray(rows)||!['forward','reverse'].every(d=>rows.some(r=>r.direction===d&&r.completed)))
  throw Error('A completed native report in both directions is required: '+file);
 return rows;
});
if(!Array.isArray(report)||!['forward','reverse'].every(d=>report.some(r=>r.direction===d&&r.completed)))
  throw Error('A completed native report in both directions is required');
const manifest=JSON.parse(fs.readFileSync(new URL('../assets/landscape-objects/herriot/manifest.json',import.meta.url),'utf8'));
const rows=manifest.assets.map(a=>{
 const direct=[],components=[],planned=[];
 for(const r of report){
  const prefix=(r.family??'grand-tour')+'/'+r.direction+'/';
  for(const p of r.plannedSites??[])if(p.asset===a.id)planned.push(prefix+p.anchor);
  for(const s of r.sites){
   if(!s.contact)continue;
   const label=prefix+s.anchor+' ('+s.detail+')';
   if(s.asset===a.id)direct.push(label);
   else if(s.names?.includes(a.id))components.push(label);
  }
 }
 const unique=x=>[...new Set(x)].sort();
 return {id:a.id,status:direct.length?'Direct geplaatst':components.length?'Onderdeel van scène':planned.length?'Gepland, niet waargenomen':'Niet aangetoond',
  direct:unique(direct),components:unique(components),planned:unique(planned)};
}).sort((a,b)=>a.id.localeCompare(b.id));
const direct=rows.filter(r=>r.direct.length).length,component=rows.filter(r=>!r.direct.length&&r.components.length).length;
const lines=['# Controle van de Yorkshire-objectbibliotheek','',
 'Gebaseerd op de echte WebGL-rijscènes, vooruit en achteruit. De controle telt alleen objecten waarvan een mesh en geldig grondcontact zijn aangetroffen. Onderdelen tellen alleen mee wanneer hun eigen modelnaam in de scène aanwezig is.',
 '', '**'+rows.length+' typen** · '+direct+' direct geplaatst · '+component+' uitsluitend als benoemd onderdeel · '+(rows.length-direct-component)+' niet aangetoond.','',
 'De locaties en detailniveaus hieronder zijn waarnemingen tijdens deze controle. Niet aangetoond kan betekenen dat het type niet is gepland, is afgewezen, buiten beeld bleef of alleen als onbenoemde geometrie voorkomt. Dit is geen visuele beoordeling van ieder model.','',
 '| Type | Status | Locatie en detail |','| --- | --- | --- |'];
for(const r of rows)lines.push('| `'+r.id+'` | '+r.status+' | '+[...r.direct,...r.components,...(!r.direct.length&&!r.components.length?r.planned:[])].join('; ')+' |');
const out=lines.join('\n')+'\n';
if(process.argv[3])fs.writeFileSync(process.argv[3],out);else process.stdout.write(out);
console.error(JSON.stringify({types:rows.length,direct,components:component,notDemonstrated:rows.length-direct-component}));
