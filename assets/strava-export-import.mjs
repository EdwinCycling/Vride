/** Offline-only planner for the owner's manually downloaded Strava account archive.
 * No API, tokens, network, storage writes, inferred samples or destructive updates.
 * Caller must preview and explicitly confirm import into its own account.
 */
const SOURCE='user-supplied-strava-bulk-export';
const MAX_CHARS=30_000_000,MAX_ROWS=100_000,MAX_COLUMNS=400,MAX_CELL=1_000_000;
const fail=(message)=>{throw new Error(message);};
class RowError extends Error{constructor(reason,message){super(message);this.reason=reason;}}
const rowFail=(reason,message)=>{throw new RowError(reason,message);};
const empty=v=>v==null||String(v).trim()==='';

export function parseStravaCsv(data){
 if(typeof data!=='string')fail('CSV must be a text string from the user export.');if(data.length>MAX_CHARS)fail('CSV exceeds 30 million character limit.');
 const s=data.charCodeAt(0)===0xfeff?data.slice(1):data;
 let rows=[],row=[],cell='',state='start',line=1,startLine=1,lines=[];
 const append=x=>{cell+=x;if(cell.length>MAX_CELL)fail(`CSV line ${startLine}: field too large.`);};
 const field=()=>{row.push(cell);if(row.length>MAX_COLUMNS)fail('CSV too many columns.');cell='';state='start';};
 const record=()=>{field();if(row.some(v=>v!=='')){rows.push(row);lines.push(startLine);if(rows.length>MAX_ROWS+1)fail('CSV too many rows.');}row=[];startLine=line+1;};
 for(let i=0;i<s.length;i++){
  const c=s[i];if(c==='\0')fail(`CSV line ${line}: NUL not allowed.`);
  if(state==='quoted'){
   if(c==='"'){if(s[i+1]==='"'){append('"');i++;}else state='closed';}
   else if(c==='\r'&&s[i+1]==='\n'){append('\r\n');i++;line++;}else{append(c);if(c==='\r'||c==='\n')line++;}continue;
  }
  if(c===','){field();continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&s[i+1]==='\n')i++;record();line++;continue;}
  if(state==='closed')fail(`CSV line ${line}: unexpected character after closing quote.`);
  if(c==='"'){if(state!=='start')fail(`CSV line ${line}: unexpected quote in unquoted field.`);state='quoted';continue;}
  state='plain';append(c);
 }
 if(state==='quoted')fail(`CSV line ${startLine}: unclosed quoted field.`);
 if(state!=='start'||row.length||cell.length)record();
 if(!rows.length)fail('CSV is empty.');const headers=rows.shift(),headerLine=lines.shift();
 if(headers.some(v=>!v.trim()))fail(`CSV line ${headerLine}: empty header.`);
 for(let i=0;i<rows.length;i++)if(rows[i].length!==headers.length)fail(`CSV line ${lines[i]}: expected ${headers.length} fields, found ${rows[i].length}.`);
 return {headers,rows,lines};
}

const MONTHS=new Map();['january','february','march','april','may','june','july','august','september','october','november','december'].forEach((m,i)=>{MONTHS.set(m,i+1);MONTHS.set(m.slice(0,3),i+1);});MONTHS.set('sept',9);
const fmtCache=new Map();
function zoneFormatter(zone){if(typeof zone!=='string'||!zone.trim())fail('Explicit source and calendar time zone required.');
 if(!fmtCache.has(zone)){try{fmtCache.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}));}catch{fail(`Unknown time zone: ${zone}.`);}}
 return fmtCache.get(zone);
}
function partsAt(ms,zone){const parts=Object.fromEntries(zoneFormatter(zone).formatToParts(new Date(ms)).filter(x=>x.type!=='literal').map(x=>[x.type,+x.value]));return [parts.year,parts.month,parts.day,parts.hour,parts.minute,parts.second];}
function utcParts(y,m,d,h,mi,se,ms=0){if(![y,m,d,h,mi,se,ms].every(Number.isInteger)||y<1900||y>9999||m<1||m>12||d<1||d>31||h<0||h>23||mi<0||mi>59||se<0||se>59||ms<0||ms>999)fail('Invalid activity date.');const t=Date.UTC(y,m-1,d,h,mi,se,ms),dt=new Date(t);if(dt.getUTCFullYear()!==y||dt.getUTCMonth()+1!==m||dt.getUTCDate()!==d)fail('Invalid activity date.');return t;}
function localMs(parts,zone,disambiguation){const [y,m,d,h,mi,se,ms]=parts,naive=utcParts(...parts);zoneFormatter(zone);if(['UTC','Etc/UTC','GMT','Etc/GMT'].includes(zone))return naive;const offsets=new Set();for(const delta of [-36,-24,-12,0,12,24,36]){const sample=naive+delta*3_600_000;const q=partsAt(sample,zone);offsets.add(utcParts(...q)-Math.floor(sample/1000)*1000);}
 const matches=[];for(const off of offsets){const guess=naive-off,q=partsAt(guess,zone);if(q.every((x,i)=>x===parts[i]))matches.push(guess);}
 matches.sort((a,b)=>a-b);if(!matches.length)fail('Nonexistent local time (daylight saving transition).');if(matches.length>1){if(disambiguation==='earlier')return matches[0];if(disambiguation==='later')return matches.at(-1);fail('Ambiguous local time (daylight saving transition); explicit earlier/later required.');}return matches[0];}
export function parseStravaExportDate(value,{sourceTimeZone,dateOrder,disambiguation}={}){
 const s=String(value??'').trim();zoneFormatter(sourceTimeZone);if(!s)fail('Activity date is missing.');let p,offset;
 let q=s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})?$/i);
 if(q){p=[+q[1],+q[2],+q[3],+q[4],+q[5],+(q[6]??0),q[7]?+q[7].padEnd(3,'0'):0];offset=q[8];}
 else if((q=s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i))){const mo=MONTHS.get(q[1].toLowerCase());if(!mo)fail('Unrecognized date month.');let hour=+q[4];if(q[7]){if(hour<1||hour>12)fail('Invalid 12-hour time.');hour=hour%12+(q[7].toLowerCase()==='pm'?12:0);}p=[+q[3],mo,+q[2],hour,+q[5],+(q[6]??0),0];}
 else if((q=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})[, ]+\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i))){if(dateOrder!=='MDY'&&dateOrder!=='DMY')fail('Numeric date requires explicit MDY or DMY order.');let hour=+q[4];if(q[7]){if(hour<1||hour>12)fail('Invalid 12-hour time.');hour=hour%12+(q[7].toLowerCase()==='pm'?12:0);}p=[+q[3],+(dateOrder==='MDY'?q[1]:q[2]),+(dateOrder==='MDY'?q[2]:q[1]),hour,+q[5],+(q[6]??0),0];}
 else fail('Unrecognized activity date format; refusing implicit locale parsing.');
 const naive=utcParts(...p);if(offset){if(offset.toUpperCase()==='Z')return new Date(naive).toISOString();const sign=offset[0]==='-'?-1:1,hh=+offset.slice(1,3),mm=+offset.slice(-2);if(hh>14||mm>59||(hh===14&&mm!==0))fail('Invalid date UTC offset.');return new Date(naive-sign*(hh*60+mm)*60_000).toISOString();}
 return new Date(localMs(p,sourceTimeZone,disambiguation)).toISOString();
}

const norm=s=>String(s??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const KNOWN=new Map(Object.entries({ride:'outdoor',cycling:'outdoor',bikeride:'outdoor',roadride:'outdoor',virtualride:'indoor',virtualcycling:'indoor',indoorride:'indoor',indoorcycling:'indoor',stationarybike:'indoor',spinning:'indoor',mountainbikeride:'outdoor',mtb:'outdoor',mountainbike:'outdoor',gravelride:'outdoor',gravelbike:'outdoor',ebikeride:'outdoor',ebike:'outdoor',electricbikeride:'outdoor',emountainbikeride:'outdoor',emountainbike:'outdoor',emtb:'outdoor',velomobile:'outdoor',handcycle:'outdoor',fietsen:'outdoor',fietstocht:'outdoor',fietsrit:'outdoor',wielrennen:'outdoor',virtuelerit:'indoor',virtuelefietstocht:'indoor',virtueelfietsen:'indoor',indoorfietsen:'indoor',mountainbiken:'outdoor',gravelrit:'outdoor',elektrischefietsrit:'outdoor'}));
const NUM_UNITS={distance:{m:1,km:1000,mi:1609.344},duration:{s:1,min:60,h:3600},elevation:{m:1,ft:.3048},speed:{'m/s':3.6,'km/h':1,mph:1.609344},work:{J:.001,kJ:1},calories:{kcal:1}};
const COLUMN_ALIASES={id:['activityid','stravaactivityid'],date:['activitydate','startdate','activitydatetime'],name:['activityname','name'],type:['activitytype'],sport:['sporttype'],filename:['filename'],trainer:['trainer','indoor','stationary'],distance:['distance'],elapsed:['elapsedtime'],moving:['movingtime'],ascent:['elevationgain','totalascent'],descent:['elevationloss','totaldescent'],maxElevation:['elevationhigh','maxelevation'],avgSpeed:['averagespeed'],maxSpeed:['maxspeed','maximumspeed'],avgPower:['averagewatts','averagepower'],maxPower:['maxwatts','maximumwatts','maxpower','maximumpower'],avgCadence:['averagecadence'],maxCadence:['maxcadence','maximumcadence'],avgHR:['averageheartrate'],maxHR:['maxheartrate','maximumheartrate'],calories:['calories'],work:['totalwork','work'],weightedPower:['weightedaveragepower'],sufferScore:['sufferscore','relativeeffort'],prCount:['prcount'],kudosCount:['kudoscount']};
const unitSuffix=/\s*[([]\s*(km\/h|m\/s|mph|km|mi|m|ft|s|min|h|kJ|J|kcal|W|rpm|bpm)\s*[)\]]\s*$/i;
const canonicalUnit=x=>x?.toLowerCase()==='kj'?'kJ':x?.toLowerCase()==='j'?'J':x?.toLowerCase()==='w'?'W':x?.toLowerCase();
function columns(headers,key){const aliases=COLUMN_ALIASES[key]??[];return headers.flatMap((h,index)=>{const suf=h.match(unitSuffix),label=suf?h.slice(0,suf.index):h;return aliases.includes(norm(label))?[{index,unit:suf?canonicalUnit(suf[1]):null,label:h}]:[];});}
function first(row,cols){return cols.map(c=>row[c.index]).find(v=>!empty(v))??null;}
function checkUnit(unit,kind,label){if(!unit||!Object.hasOwn(NUM_UNITS[kind],unit))fail(`Explicit supported ${label} unit required (${Object.keys(NUM_UNITS[kind]).join('/')}).`);return unit;}
function assumeUnit(column,configured,kind,label){if(column.unit&&configured&&column.unit!==configured)fail(`Conflicting ${label} units: header ${column.unit}, choice ${configured}.`);return checkUnit(column.unit||configured,kind,label);}
function parseNum(v,decimalSeparator){if(empty(v))return null;let x=String(v).trim();if(decimalSeparator===','){if(x.includes('.'))rowFail('invalid-number','Unexpected dot in comma-decimal numeric field.');x=x.replace(',','.');}if(!/^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(x))rowFail('invalid-number',`Invalid numeric value: ${String(v).slice(0,80)}`);const n=Number(x);if(!Number.isFinite(n))rowFail('invalid-number','Nonfinite numeric value.');return n;}
function valueWithUnit(raw,kind,unit,decimalSeparator,label,{nonnegative=true}={}){if(empty(raw))return null;let n;
 if(kind==='duration'&&String(raw).includes(':')){const q=String(raw).trim().match(/^(\d+):(\d{2}):(\d{2})(?:[.,](\d+))?$/);if(!q||+q[2]>59||+q[3]>59)rowFail('invalid-number',`Invalid duration ${label}.`);n=+q[1]*3600+ +q[2]*60+ +q[3]+(q[4]?Number('0.'+q[4]):0);}
 else {n=parseNum(raw,decimalSeparator);if(n==null)return null;n*=NUM_UNITS[kind]?.[unit]??1;}
 if(!Number.isFinite(n)||(nonnegative&&n<0))rowFail('invalid-number',`Invalid negative/nonfinite ${label}.`);return n;
}
function scalar(row,cols,kind,configured,dec,label,{nonnegative=true,fixedUnit}={}){if(!cols.length)return null;const vals=[];for(const col of cols){const raw=row[col.index];if(empty(raw))continue;
  let unit=fixedUnit;if(!fixedUnit){if(!col.unit&&!configured)continue;if(col.unit&&configured&&col.unit!==configured)rowFail('unit-conflict',`Conflicting ${label} units.`);unit=col.unit||configured;if(!Object.hasOwn(NUM_UNITS[kind],unit))rowFail('unit-conflict',`Unsupported ${label} unit.`);}else if(col.unit&&col.unit!==unit)rowFail('unit-conflict',`Unexpected ${label} unit.`);
  const val=valueWithUnit(raw,kind,unit,dec,label,{nonnegative});if(val!=null)vals.push(val);
 }if(vals.length>1&&Math.max(...vals)-Math.min(...vals)>1e-5)rowFail('conflicting-columns',`Conflicting ${label} columns.`);return vals[0]??null;}
function duplicateDuration(row,cols,unit,dec,label){const vals=[];for(const c of cols){if(empty(row[c.index]))continue;const n=valueWithUnit(row[c.index],'duration',assumeUnit(c,unit,'duration',label),dec,label);if(n!=null)vals.push(n);}if(vals.length>1&&Math.max(...vals)-Math.min(...vals)>1)rowFail('conflicting-columns',`Conflicting ${label} columns.`);return vals.at(-1)??null;}
function readDistance(row,cols,units,dec){if(cols.length>2)rowFail('conflicting-columns','More than two distance columns; review required.');const assigned=typeof units==='object'?(cols.length===1?[units.single]:[units.display,units.detail]):cols.map(()=>units);
 const v=cols.map((c,i)=>valueWithUnit(row[c.index],'distance',assumeUnit(c,assigned[i],'distance','distance'),dec,'distance'));
 if(v.length===2&&v[0]!=null&&v[1]!=null){const tolerance=Math.max(15,Math.min(v[0],v[1])*.001);if(Math.abs(v[0]-v[1])>tolerance)rowFail('conflicting-distance','Display and detailed distance disagree after unit conversion.');}return v.at(-1)??v[0]??null;}
function classify(row,c){const activity=first(row,c.type),sport=first(row,c.sport),a=KNOWN.get(norm(activity)),s=KNOWN.get(norm(sport));if(new Set(c.type.map(x=>row[x.index]).filter(x=>!empty(x)).map(norm)).size>1||new Set(c.sport.map(x=>row[x.index]).filter(x=>!empty(x)).map(norm)).size>1)rowFail('conflicting-activity-type','Duplicate activity/sport type columns disagree.');if(!a&&!s)return null;if((activity&&!a)||(sport&&!s))rowFail('conflicting-activity-type','Activity and sport cycling classifications disagree.');const indoor=[a,s].includes('indoor');const flags=new Set();for(const col of c.trainer){const v=String(row[col.index]??'').trim().toLowerCase();if(!v)continue;if(['true','yes','1','y','ja'].includes(v))flags.add(true);else if(['false','no','0','n','nee'].includes(v))flags.add(false);else rowFail('conflicting-activity-type','Unrecognized explicit trainer/indoor flag.');}if(flags.size>1)rowFail('conflicting-activity-type','Trainer and indoor flags disagree.');return {rideType:indoor||flags.has(true)?'indoor':'outdoor',activityType:activity??sport,sportType:sport};}
function buildActivity(row,c,opts,rowNumber,id,classification,startedAt){const u=opts.units,dec=opts.decimalSeparator;const d=readDistance(row,c.distance,u.distance,dec),elapsed=duplicateDuration(row,c.elapsed,u.elapsedTime,dec,'elapsed time'),moving=duplicateDuration(row,c.moving,u.movingTime,dec,'moving time');if(d==null||d<0)rowFail('missing-distance','Cycling activity has no available distance.');if(moving!=null&&elapsed!=null&&moving>elapsed+1)rowFail('conflicting-duration','Moving duration exceeds elapsed duration.');const duration=moving??elapsed;if(duration==null||duration<=0)rowFail('missing-duration','Cycling activity has no positive duration.');
 const ascent=scalar(row,c.ascent,'elevation',u.elevation,dec,'elevation gain'),descent=scalar(row,c.descent,'elevation',u.elevation,dec,'elevation loss'),maxElevation=scalar(row,c.maxElevation,'elevation',u.elevation,dec,'maximum elevation',{nonnegative:false});
 const metric=(key,label,fixedUnit)=>scalar(row,c[key],null,null,dec,label,{fixedUnit});
 const summaryMetrics={averagePower:metric('avgPower','average power','W'),maximumPower:metric('maxPower','maximum power','W'),averageSpeedKmh:scalar(row,c.avgSpeed,'speed',u.speed,dec,'average speed'),maximumSpeedKmh:scalar(row,c.maxSpeed,'speed',u.speed,dec,'maximum speed'),averageCadence:metric('avgCadence','average cadence','rpm'),maximumCadence:metric('maxCadence','maximum cadence','rpm'),averageHeartRate:metric('avgHR','average heart rate','bpm'),maximumHeartRate:metric('maxHR','maximum heart rate','bpm'),weightedAveragePower:metric('weightedPower','weighted power','W'),...Object.fromEntries([['sufferScore','suffer score'],['prCount','PR count'],['kudosCount','kudos count']].filter(([k])=>c[k].length).map(([k,label])=>[k,metric(k,label,'points')]))};
 const work=scalar(row,c.work,'work',u.work,dec,'work'),calories=scalar(row,c.calories,'calories',u.calories,dec,'calories');
 const endedAt=elapsed!=null?new Date(+new Date(startedAt)+elapsed*1000).toISOString():null;
 return {id:`strava-export-${id}`,source:'strava-export',stravaActivityId:id,rideType:classification.rideType,startedAt,endedAt,routeName:String(first(row,c.name)||classification.activityType||'Strava ride'),distanceMeters:d,durationSeconds:duration,elapsedSeconds:elapsed,movingSeconds:moving,pausedSeconds:elapsed!=null&&moving!=null?Math.max(0,elapsed-moving):null,ascentMeters:ascent,descentMeters:descent,maxElevationMeters:maxElevation,workKj:work,calories,samples:[],summaryMetrics,stravaExport:{sourceKind:SOURCE,sourceRow:rowNumber,activityType:classification.activityType,sportType:classification.sportType,sourceDateText:String(first(row,c.date)),durationBasis:moving!=null?'moving':'elapsed',timezone:opts.sourceTimeZone,calendarTimezone:opts.yearTimeZone,units:JSON.parse(JSON.stringify(u)),effectiveUnits:JSON.parse(JSON.stringify(opts.effectiveUnits)),detailsAvailable:false,endedAtDerived:elapsed!=null,summaryOnly:true}};
}
function exactId(a){if(typeof a?.stravaActivityId==='string'&&/^[1-9]\d{0,29}$/.test(a.stravaActivityId))return a.stravaActivityId;if(Number.isSafeInteger(a?.stravaActivityId)&&a.stravaActivityId>0)return String(a.stravaActivityId);if(typeof a?.id==='string'&&a.id.startsWith('strava-export-'))return a.id.slice('strava-export-'.length);return null;}
// Persisted archive JSON uses sorted property names; object key insertion
// order is not activity identity. Preserve actual metric values, null vs zero.
const comparisonMetricKeys=['averagePower','maximumPower','averageSpeedKmh','maximumSpeedKmh','averageCadence','maximumCadence','averageHeartRate','maximumHeartRate','weightedAveragePower'];
const comparable=a=>[a.startedAt,a.rideType,a.distanceMeters,a.durationSeconds,a.elapsedSeconds??null,a.movingSeconds??null,a.ascentMeters??null,a.descentMeters??null,a.workKj??null,a.calories??null,comparisonMetricKeys.map(k=>a.summaryMetrics?.[k]??null)];
const sameCore=(a,b)=>JSON.stringify(comparable(a))===JSON.stringify(comparable(b));
const native=a=>{if(!a||a.source==='strava-export'||a.rideType==='outdoor')return false;if(a.source==='vride'||a.source==='native')return true;if(a.source)return false;const match=String(a.id??'').match(/^ride-(\d{13})$/);return Boolean(match&&Number.isFinite(+new Date(a.startedAt))&&Math.abs(Number(match[1])-(+new Date(a.startedAt)))<=1000);};
function proximity(a,b){const x=+new Date(a.startedAt),y=+new Date(b.startedAt),ad=Number(a.distanceMeters),bd=Number(b.distanceMeters);if(![x,y,ad,bd].every(Number.isFinite)||a.distanceMeters==null||b.distanceMeters==null||ad<0||bd<0)return null;const aTimes=[a.durationSeconds,a.movingSeconds,a.elapsedSeconds].filter(t=>t!=null&&Number.isFinite(Number(t))&&Number(t)>0).map(Number),bTimes=[b.durationSeconds,b.movingSeconds,b.elapsedSeconds].filter(t=>t!=null&&Number.isFinite(Number(t))&&Number(t)>0).map(Number);if(!aTimes.length||!bTimes.length)return null;const timeDiff=Math.abs(x-y)/1000,distDiff=Math.abs(ad-bd),pairs=aTimes.flatMap(t=>bTimes.map(k=>({diff:Math.abs(k-t),max:Math.max(k,t)}))),durDiff=Math.min(...pairs.map(p=>p.diff));const broad=timeDiff<=120&&distDiff<=Math.max(100,Math.max(ad,bd)*.01)&&pairs.some(p=>p.diff<=Math.max(30,p.max*.02));if(!broad)return null;const strict=timeDiff<=5&&distDiff<=Math.max(20,Math.max(ad,bd)*.001)&&pairs.some(p=>p.diff<=Math.max(3,p.max*.0025));return {id:String(b.id??''),timeDiffSeconds:timeDiff,distanceDiffMeters:distDiff,durationDiffSeconds:durDiff,strict};}
function sortedByTime(list){return list.map(a=>({a,t:+new Date(a.startedAt)})).filter(x=>Number.isFinite(x.t)).sort((a,b)=>a.t-b.t);}
function nearby(sorted,t){let lo=0,hi=sorted.length;while(lo<hi){const mid=(lo+hi)>>1;if(sorted[mid].t<t-120000)lo=mid+1;else hi=mid;}const start=lo;hi=sorted.length;while(lo<hi){const mid=(lo+hi)>>1;if(sorted[mid].t<=t+120000)lo=mid+1;else hi=mid;}const count=lo-start;return {items:sorted.slice(start,start+Math.min(count,128)).map(x=>x.a),overflow:count>128};}

export function planStravaExportImport(options={}){
 const {csv,existingActivities=[],sourceKind,ownDataConfirmed,sourceTimeZone,yearTimeZone,selection='both',now=new Date(),units={},dateOrder,disambiguation,decimalSeparator='.'}=options;
 if(sourceKind!==SOURCE||ownDataConfirmed!==true)fail('Only the user’s own manually supplied official Strava bulk export is eligible. No API data.');if(!Array.isArray(existingActivities))fail('Existing activities must be an array.');zoneFormatter(sourceTimeZone);zoneFormatter(yearTimeZone);if(!['current','previous','both'].includes(selection))fail('Select current, previous, or both years.');if(!['.',','].includes(decimalSeparator))fail('Unsupported decimal separator.');const nowMs=+new Date(now);if(!Number.isFinite(nowMs))fail('Invalid current date.');const currentYear=partsAt(nowMs,yearTimeZone)[0];const years=selection==='current'?[currentYear]:selection==='previous'?[currentYear-1]:[currentYear-1,currentYear];
 const {headers,rows,lines}=parseStravaCsv(csv),c=Object.fromEntries(Object.keys(COLUMN_ALIASES).map(k=>[k,columns(headers,k)]));
 for(const required of ['id','date','distance'])if(!c[required].length)fail(`Missing required official export column: ${required}.`);if(!c.type.length&&!c.sport.length)fail('Missing Activity Type or Sport Type column.');if(!c.elapsed.length&&!c.moving.length)fail('Missing Elapsed Time or Moving Time column.');if(c.id.length!==1||c.date.length!==1)fail('Ambiguous activity ID/date headers.');
 if(c.distance.length>2)fail('Ambiguous distance headers.');if(c.distance.length===2&&typeof units.distance==='string'&&!c.distance.every(col=>col.unit))fail('Duplicate Distance columns require explicit display/detail units.');for(let i=0;i<c.distance.length;i++)assumeUnit(c.distance[i],typeof units.distance==='object'?(c.distance.length===1?units.distance.single:i===0?units.distance.display:units.distance.detail):units.distance,'distance','distance');
 for(const [key,kind,unit] of [['elapsed','duration',units.elapsedTime],['moving','duration',units.movingTime]])for(const col of c[key])assumeUnit(col,unit,kind,key);
 for(const [key,kind,unit] of [['ascent','elevation',units.elevation],['descent','elevation',units.elevation],['maxElevation','elevation',units.elevation],['avgSpeed','speed',units.speed],['maxSpeed','speed',units.speed],['work','work',units.work],['calories','calories',units.calories]])if(unit!=null)checkUnit(unit,kind,key);
 const effectiveUnits={};const effDistance=typeof units.distance==='object'?(c.distance.length===1?[units.distance.single]:[units.distance.display,units.distance.detail]):c.distance.map(()=>units.distance);effectiveUnits.distance=c.distance.map((col,i)=>col.unit||effDistance[i]||null);for(const [key,configured] of [['elapsed',units.elapsedTime],['moving',units.movingTime],['ascent',units.elevation],['descent',units.elevation],['maxElevation',units.elevation],['avgSpeed',units.speed],['maxSpeed',units.speed],['work',units.work],['calories',units.calories],['avgPower','W'],['maxPower','W'],['weightedPower','W'],['avgCadence','rpm'],['maxCadence','rpm'],['avgHR','bpm'],['maxHR','bpm']])if(c[key].length)effectiveUnits[key]=c[key].map(col=>col.unit||configured||null);
 const safeUnits=Object.fromEntries(['distance','elapsedTime','movingTime','elevation','speed','work','calories'].filter(k=>Object.hasOwn(units,k)).map(k=>[k,k==='distance'&&units[k]&&typeof units[k]==='object'?Object.fromEntries(['single','display','detail'].filter(x=>Object.hasOwn(units[k],x)&&Object.hasOwn(NUM_UNITS.distance,units[k][x])).map(x=>[x,units[k][x]])):units[k]]));
 const imports=[],duplicates=[],review=[],skipped=[],candidates=[],groups=new Map(),unsafeIds=new Set(),existingById=new Map();for(const a of existingActivities){const id=exactId(a);if(id){const arr=existingById.get(id)||[];arr.push(a);existingById.set(id,arr);}}
 for(let i=0;i<rows.length;i++){
  const raw=rows[i],row=lines[i],id=String(first(raw,c.id)??'').trim(),reference={row,id:id||null};
  try{const cl=classify(raw,c);if(!cl){if(/^[1-9]\d{0,29}$/.test(id))unsafeIds.add(id);skipped.push({...reference,reason:'non-cycling'});continue;}if(!/^[1-9]\d{0,29}$/.test(id))rowFail('invalid-id','Missing or invalid Strava activity ID.');let startedAt;try{startedAt=parseStravaExportDate(first(raw,c.date),{sourceTimeZone,dateOrder,disambiguation});}catch(e){rowFail('invalid-date',e.message);}if(!years.includes(partsAt(+new Date(startedAt),yearTimeZone)[0])){unsafeIds.add(id);skipped.push({...reference,reason:'outside-selected-year'});continue;}if(+new Date(startedAt)>nowMs+86_400_000)rowFail('future-date','Activity date is in the future; review the source time zone/date.');
   const candidate=buildActivity(raw,c,{units:safeUnits,decimalSeparator,sourceTimeZone,yearTimeZone,effectiveUnits},row,id,cl,startedAt);const item={...reference,candidate};const items=groups.get(id)||[];items.push(item);groups.set(id,items);
  }catch(e){if(/^[1-9]\d{0,29}$/.test(id))unsafeIds.add(id);review.push({...reference,reason:e.reason||'invalid-row',message:e.message});}
 }
 for(const [id,items] of groups){const first=items[0];if(unsafeIds.has(id)||items.some(x=>!sameCore(x.candidate,first.candidate))){for(const x of items)review.push({...x,reason:'conflicting-export-id',message:'Same activity ID has differing summary records; no rows imported.'});continue;}
  for(const x of items.slice(1))duplicates.push({row:x.row,id,reason:'duplicate-export-id',matchedId:first.candidate.id});const matches=existingById.get(id)||[];if(matches.length){if(matches.length===1&&(matches[0].source!=='strava-export'||sameCore(matches[0],first.candidate)))duplicates.push({row:first.row,id,reason:'existing-strava-id',matchedId:matches[0].id});else review.push({...first,reason:'existing-id-conflict',matches:matches.map(a=>({id:a.id})),message:'Existing activity ID differs; original retained.'});continue;}
  candidates.push(first);
 }
 const sortedExisting=sortedByTime(existingActivities),sortedIncoming=sortedByTime(candidates.map(x=>x.candidate));
 for(const item of candidates){const {candidate,row,id}=item,t=+new Date(candidate.startedAt);const existingWindow=nearby(sortedExisting,t),incomingWindow=nearby(sortedIncoming,t);if(existingWindow.overflow||incomingWindow.overflow){review.push({...item,reason:'possible-duplicate',matches:[],message:'Unusually dense timestamp cluster; review without guessing.'});continue;}const existing=existingWindow.items.map(a=>({a,d:proximity(candidate,a)})).filter(x=>x.d);const incoming=incomingWindow.items.filter(a=>a.id!==candidate.id).map(a=>proximity(candidate,a)).filter(Boolean);
  if(incoming.length||existing.length>1){review.push({...item,reason:'possible-duplicate',matches:[...existing.map(x=>x.d),...incoming].slice(0,128),message:'Multiple or overlapping activity records; review without overwriting.'});continue;}
  if(existing.length===1){const {a,d}=existing[0];if(candidate.rideType==='indoor'&&native(a)&&d.strict){duplicates.push({row,id,reason:'native-match',matchedId:a.id,match:d});continue;}review.push({...item,reason:'possible-duplicate',matches:[d],message:'Possible existing activity; review without overwriting.'});continue;}
  imports.push(candidate);
 }
 const counts={totalRows:rows.length,imports:imports.length,duplicates:duplicates.length,review:review.length,skipped:skipped.length,nonCycling:skipped.filter(x=>x.reason==='non-cycling').length,outOfPeriod:skipped.filter(x=>x.reason==='outside-selected-year').length};
 const omittedMetrics=[['ascent',units.elevation],['descent',units.elevation],['maxElevation',units.elevation],['avgSpeed',units.speed],['maxSpeed',units.speed],['work',units.work],['calories',units.calories]].filter(([key,unit])=>!unit&&c[key].some(col=>!col.unit)).map(([key])=>key);
 return {imports,duplicates,review,skipped,counts,meta:{omittedMetrics,effectiveUnits,sourceKind:SOURCE,sourceTimeZone,yearTimeZone,selectedYears:years,currentYear,summaryOnly:true,doesNotFetchApi:true,doesNotMutateExisting:true,requiresExplicitCommit:true,optionalFileDetails:'GPX/TCX/FIT from the user archive may be imported separately; CSV has no time-series samples.'}};
}

/** Optional conservative persistence projection. Preview contains the full original
 * source file only on the user's own disk; this preserves normalized relevant summary/provenance,
 * excludes raw private notes/gear/file paths and raw summary strings, and never handles API data or streams.
 * Call only after explicit user commit in the current authenticated account.
 */
export function toStoredStravaActivity(activity){
 if(!activity||activity.source!=='strava-export'||activity.stravaExport?.sourceKind!==SOURCE||activity.stravaExport.summaryOnly!==true||typeof activity.stravaActivityId!=='string'||!/^([1-9]\d{0,29})$/.test(activity.stravaActivityId)||activity.id!==`strava-export-${activity.stravaActivityId}`||!['indoor','outdoor'].includes(activity.rideType)||!Array.isArray(activity.samples)||activity.samples.length!==0)fail('Expected a normalized summary-only user-export activity.');
 const keys=['id','source','stravaActivityId','rideType','startedAt','endedAt','routeName','distanceMeters','durationSeconds','elapsedSeconds','movingSeconds','pausedSeconds','ascentMeters','descentMeters','maxElevationMeters','workKj','calories'];const result=Object.fromEntries(keys.map(k=>[k,activity[k]??null]));result.samples=[];
 const summaryKeys=['averagePower','maximumPower','averageSpeedKmh','maximumSpeedKmh','averageCadence','maximumCadence','averageHeartRate','maximumHeartRate','weightedAveragePower'];result.summaryMetrics=Object.fromEntries(summaryKeys.map(k=>[k,activity.summaryMetrics?.[k]??null]));for(const k of ['sufferScore','prCount','kudosCount'])if(activity.summaryMetrics?.[k]!=null)result.summaryMetrics[k]=activity.summaryMetrics[k];
 const raw=activity.stravaExport,provenanceKeys=['sourceKind','sourceRow','activityType','sportType','sourceDateText','durationBasis','timezone','calendarTimezone','detailsAvailable','endedAtDerived','summaryOnly'];result.stravaExport=Object.fromEntries(provenanceKeys.map(k=>[k,raw[k]??null]));
 result.stravaExport.units=Object.fromEntries(['distance','elapsedTime','movingTime','elevation','speed','work','calories'].filter(k=>Object.hasOwn(raw.units??{},k)).map(k=>[k,JSON.parse(JSON.stringify(raw.units[k]))]));
 const effectiveKeys=['distance','elapsed','moving','ascent','descent','maxElevation','avgSpeed','maxSpeed','avgPower','maxPower','avgCadence','maxCadence','avgHR','maxHR','work','calories','weightedPower'];result.stravaExport.effectiveUnits=Object.fromEntries(effectiveKeys.filter(k=>Array.isArray(raw.effectiveUnits?.[k])).map(k=>[k,raw.effectiveUnits[k].map(v=>v==null?null:String(v))]));
 return result;
}

/** Conservative, side-effect-free UTF-16 JSON storage preflight. Existing
 * localStorage usage is supplied by caller; actual atomic setItem remains the
 * definitive capacity check, and failure must not change memory or cloud.
 */
export function estimateStravaImportStorage({existingActivities=[],imports=[],otherStorageBytes=0,maxBytes=4*1024*1024}={}){
 if(!Array.isArray(existingActivities)||!Array.isArray(imports)||!Number.isSafeInteger(otherStorageBytes)||otherStorageBytes<0||!Number.isSafeInteger(maxBytes)||maxBytes<1)fail('Invalid storage preflight options.');
 const projected=[...existingActivities,...imports.map(toStoredStravaActivity)],estimatedActivityBytes=JSON.stringify(projected).length*2,estimatedTotalBytes=estimatedActivityBytes+otherStorageBytes;
 return {fits:estimatedTotalBytes<=maxBytes,estimatedActivityBytes,estimatedTotalBytes,limitBytes:maxBytes,projectedCount:projected.length};
}
