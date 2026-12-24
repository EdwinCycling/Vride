// Build the public GHCNh station index from NOAA's station-list CSV.
// Usage: node tools/build-noaa-station-index.cjs path/to/ghcnh-station-list.csv
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const source='https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/doc/ghcnh-station-list.csv';
function csvRow(line){
 const result=[];let cell='',quoted=false;
 for(let i=0;i<line.length;i++){
  const c=line[i];
  if(c==='"'){if(quoted&&line[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
  else if(c===','&&!quoted){result.push(cell);cell='';}
  else cell+=c;
 }
 if(quoted)throw Error('Unclosed CSV quote');result.push(cell);return result;
}
const input=process.argv[2];if(!input)throw Error('Supply the NOAA station-list CSV path.');
const bytes=fs.readFileSync(input),lines=bytes.toString('utf8').replace(/^\uFEFF/,'').split(/\r?\n/);
const header=csvRow(lines.shift()),columns=Object.fromEntries(header.map((k,i)=>[k,i]));
for(const name of ['GHCN_ID','LATITUDE','LONGITUDE','ELEVATION','NAME'])if(columns[name]===undefined)throw Error('Unexpected NOAA station-list schema.');
const stations=[],seen=new Set();let skipped=0;
const number=s=>String(s??'').trim()===''?null:Number(s);
for(const line of lines){
 if(!line)continue;
 const r=csvRow(line),id=r[columns.GHCN_ID],lat=number(r[columns.LATITUDE]),lon=number(r[columns.LONGITUDE]),elev=number(r[columns.ELEVATION]),name=String(r[columns.NAME]||id).trim().replace(/[\x00-\x1f]/g,' ').slice(0,120);
 if(!/^[A-Z0-9]{2}[A-Z0-9-]{9}$/.test(id)||seen.has(id)||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||!name){skipped++;continue;}
 seen.add(id);stations.push([id,lat,lon,Number.isFinite(elev)&&elev>=-450&&elev<=9000?elev:null,name]);
}
stations.sort((a,b)=>a[0].localeCompare(b[0]));
const data={schema:'noaa-ghcnh-station-index-v1',source,sourceSha256:createHash('sha256').update(bytes).digest('hex'),stations};
const out=path.resolve(__dirname,'../assets/weather-public/noaa-ghcnh-stations-v1.json');
fs.writeFileSync(out,JSON.stringify(data)+'\n');console.log('Public stations:',stations.length,'Skipped:',skipped);
