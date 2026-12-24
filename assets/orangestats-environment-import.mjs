// Only these historical annotations may leave the selected CSV. Coordinates,
// names of rides, raw provider responses and unrelated columns are discarded.
const FIELDS=Object.freeze({
 legacyStationId:['WeatherStationID','text'],legacyStationName:['Station name','text'],
 legacyHour:['Hour (weather)',0,23],legacyTemperatureC:['temp',-100,75],
 legacyWindSpeedKmh:['wspd',0,400],legacyWindFromDeg:['wdir',0,360],
 legacyWindGustKmh:['wpgt',0,500],legacyPrecipitationMm:['prcp',0,1000],
 legacyPressureHpa:['pres',500,1150],legacyConditionCode:['coco',0,30],
 legacyWindBft:['windBft',0,12],legacyWindChillC:['WindChill',-120,80],
 legacySunshineMinutes:['tsun',0,1440],legacyPlace:['GeoPlace','text'],
 legacyCity:['geoCity','text'],legacyCounty:['GeoCounty','text'],
 legacyCountry:['geoCountry','text'],legacyState:['geoState','text']
});
const normalized=s=>String(s??'').trim().toLowerCase();
const ID=/^strava-export-[1-9]\d{0,29}$/;
const cleanText=v=>typeof v==='string'&&v.trim()&&v.trim().length<=160&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():null;
function valueFor(value,spec){
 if(value==null||value==='')return null;
 if(spec[1]==='text'){const s=cleanText(value);return s&&s!=='0'&&!s.startsWith('#')?s:null;}
 const s=typeof value==='number'?String(value):String(value).trim().replace(',','.');
 if(!/^-?\d+(?:\.\d+)?$/.test(s))return null;
 const n=Number(s);return Number.isFinite(n)&&n>=spec[1]&&n<=spec[2]?n:null;
}
/** Server-side validation is also used after browser parsing. */
export function validateOrangeStatsAnnotation(input){
 if(!input||typeof input!=='object'||typeof input.id!=='string'||!ID.test(input.id)||!input.raw||typeof input.raw!=='object'||Array.isArray(input.raw)||
  Object.keys(input).some(k=>!['id','raw'].includes(k))||Object.keys(input.raw).some(k=>!Object.hasOwn(FIELDS,k)))return null;
 const raw={};for(const [key,spec] of Object.entries(FIELDS)){const v=valueFor(input.raw[key],spec);if(v!==null)raw[key]=v;}
 return Object.keys(raw).length?{id:input.id,raw}:null;
}
function delimiter(text){
 const line=text.split(/\r?\n/,1)[0];let quote=false;const counts={',':0,';':0,'\t':0};
 for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quote&&line[i+1]==='"')i++;else quote=!quote;}else if(!quote&&c in counts)counts[c]++;}
 return Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][0];
}
function* csvRows(text,sep){
 let row=[],cell='',quoted=false,afterQuote=false,rows=0;
 for(let i=0;i<=text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;afterQuote=true;}}else{if(c===undefined)throw Error('Ongeldige CSV');cell+=c;}}
  else if(c==='"'&&!cell&&!afterQuote)quoted=true;
  else if(c===sep||c==='\n'||c==='\r'||c===undefined){
   row.push(cell);cell='';afterQuote=false;
   if(c!==sep){if(c==='\r'&&text[i+1]==='\n')i++;if(++rows>20010)throw Error('Te veel CSV-regels');yield row;row=[];}
   if(row.length>256)throw Error('Te veel CSV-kolommen');
  }else if(afterQuote){if(c!==' '&&c!=='\t')throw Error('Ongeldige CSV');}
  else cell+=c;
  if(cell.length>524288)throw Error('CSV-veld te groot');
 }
}
export function parseOrangeStatsCSV(input){
 if(typeof input!=='string'||input.length>20*1024*1024)throw Error('CSV is te groot');
 const text=input.replace(/^\uFEFF/,'');let columns=null,rows=0,skipped=0;const byId=new Map(),duplicates=new Set();
 for(const row of csvRows(text,delimiter(text))){
  if(!columns){const names=row.map(normalized),id=names.indexOf('strava id');
   if(id<0){if(rows++>=10)throw Error('Kolom Strava ID ontbreekt');continue;}
   columns={id,fields:Object.entries(FIELDS).map(([k,s])=>[k,names.indexOf(normalized(s[0]))]).filter(([,i])=>i>=0)};
   if(!columns.fields.length)throw Error('Geen OrangeStats-plaats- of weerkolommen');continue;
  }
  rows++;const id=String(row[columns.id]??'').trim();if(!id)continue;
  const raw={};for(const [key,i] of columns.fields){const value=valueFor(row[i],FIELDS[key]);if(value!==null)raw[key]=value;}
  const record=validateOrangeStatsAnnotation({id:'strava-export-'+id,raw});
  if(!record){skipped++;continue;}
  if(byId.has(record.id)||duplicates.has(record.id)){byId.delete(record.id);duplicates.add(record.id);continue;}
  byId.set(record.id,record);
 }
 if(!columns)throw Error('Kolom Strava ID ontbreekt');
 return {records:[...byId.values()],skipped:skipped+duplicates.size};
}
