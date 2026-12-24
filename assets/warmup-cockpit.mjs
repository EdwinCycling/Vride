const n=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
export function warmupPlan({free=false,incomplete=false,eta,mode='open',laps,climbs=[]}={}){const target=free||incomplete?null:eta;return {free,incomplete,mode,laps:n(laps),distanceMeters:n(target?.distanceMeters),ascentMeters:n(target?.ascentMeters),estimatedSeconds:n(target?.estimatedSeconds),quality:target?.estimateQuality??'unknown',climbs:target?[...new Map(climbs.filter(c=>c?.name&&c.category!=null).map(c=>[c.id??c.name,{name:c.name,category:c.category,status:c.categoryStatus}])).values()]:[]};}
export function formatWarmupFinish(seconds,now=Date.now(),language='en'){if(n(seconds)===null||seconds<=0||!Number.isFinite(now))return null;const t=new Date(now+seconds*1000),d=new Date(now);return new Intl.DateTimeFormat(language,{hour:'2-digit',minute:'2-digit',...(language==='nl'||language==='de'?{hourCycle:'h23'}:{}),...(t.toDateString()===d.toDateString()?{}:{weekday:'short',day:'numeric',month:'short'})}).format(t);}
const strings={nl:{'Warm-up':'Inrijden','Warm-up time':'Tijd inrijden','Current power':'Huidig vermogen','Start threshold':'Startdrempel','Indoor trainer · cadence animation':'Indoortrainer · animatie op cadans','Current lighting':'Huidige verlichting','Time and light':'Tijd en licht','Golden':'Gouden uur','Overcast':'Bewolkt','Rain':'Regen','Mist':'Mist','Starry':'Sterrennacht','Random once':'Willekeurig','Changing every 1–10 min':'Wisselend','North':'Noord','East':'Oost','South':'Zuid','West':'West','Random':'Willekeurig','Route local time':'Lokale routetijd','vRide day':'vRide-dag','Dark Night':'Donkere nacht','Cadence':'Cadans','Heart rate':'Hartslag','Trainer speed':'Trainersnelheid','Selected route':'Gekozen route','Estimated duration':'Geschatte duur','Finish if starting now':'Verwacht klaar bij start nu','Target distance':'Doelafstand','Elevation gain':'Hoogtemeters','Free ride':'Vrije rit','No fixed target':'Geen vast doel','Source incomplete':'Bronprofiel nog onvolledig','Time trial':'Tijdrit','Stop after goal':'Stop na doel','Continue after goal':'Doorrijden na doel','Open route':'Open route','Laps':'Rondes','Categorized climbs':'Gecategoriseerde klimmen','No verified climb list':'Geen geverifieerde klimlijst','Virtual weather':'Virtueel weer','Wind':'Wind','Road realism':'Hellingweerstand','Pacers':'Pacers','On':'Aan','Off':'Uit','Goal estimate, not guaranteed finish':'Schatting tot doel, geen gegarandeerde eindtijd','Start now':'Nu starten','Outside weather':'Buitenweer','Not configured':'Niet ingesteld'},de:{'Warm-up':'Aufwärmen','Warm-up time':'Aufwärmzeit','Current power':'Aktuelle Leistung','Start threshold':'Startschwelle','Indoor trainer · cadence animation':'Rollentrainer · Trittfrequenzanimation','Current lighting':'Aktuelle Beleuchtung','Time and light':'Zeit und Licht','Golden':'Goldene Stunde','Overcast':'Bewölkt','Rain':'Regen','Mist':'Nebel','Starry':'Sternennacht','Random once':'Zufällig','Changing every 1–10 min':'Wechselnd','North':'Nord','East':'Ost','South':'Süd','West':'West','Random':'Zufällig','Route local time':'Lokale Routenzeit','vRide day':'vRide-Tag','Dark Night':'Dunkle Nacht','Cadence':'Trittfrequenz','Heart rate':'Herzfrequenz','Trainer speed':'Trainerspeed','Selected route':'Gewählte Route','Estimated duration':'Geschätzte Dauer','Finish if starting now':'Voraussichtliches Ende ab jetzt','Target distance':'Zieldistanz','Elevation gain':'Höhenmeter','Free ride':'Freie Fahrt','No fixed target':'Kein festes Ziel','Source incomplete':'Quelldaten unvollständig','Time trial':'Zeitfahren','Stop after goal':'Stopp nach Ziel','Continue after goal':'Weiterfahren nach Ziel','Open route':'Offene Route','Laps':'Runden','Categorized climbs':'Kategorisierte Anstiege','No verified climb list':'Keine verifizierte Anstiegsliste','Virtual weather':'Virtuelles Wetter','Wind':'Wind','Road realism':'Steigungswiderstand','Pacers':'Pacers','On':'An','Off':'Aus','Goal estimate, not guaranteed finish':'Schätzung bis zum Ziel, keine garantierte Ankunft','Start now':'Jetzt starten','Outside weather':'Außenwetter','Not configured':'Nicht eingerichtet'}};
export const warmupLabel=(source,lang='en')=>strings[lang]?.[source]??source;
export function warmupMetric(v,unit,precision=0,lang='en'){return n(v)===null?'—':`${new Intl.NumberFormat(lang,{maximumFractionDigits:precision}).format(v)} ${unit}`;}
// Monotonic SVG crank phase: 1 rpm = 0.006 degrees per millisecond.
export function validWarmupCadence(value){return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=240?value:null;}
export function warmupCadenceFreshnessMs(cadence,source){const rpm=validWarmupCadence(cadence);return source==='Cycling Power crank'&&rpm>0?Math.max(3200,Math.min(65000,60000/rpm+1200)):3200;}
export function createWarmupCadencePhase(){let angle=0,last=null,rpm=0,expiry=-Infinity;const advance=(to)=>{if(last!==null){angle=(angle+Math.max(0,Math.min(to,expiry)-last)*rpm*.006)%360;}last=to;};return {update({now,cadence,validUntil=Infinity,sampleAt=now,motion=true}={}){if(!Number.isFinite(now)||(last!==null&&now<last))return angle;const next=motion?(validWarmupCadence(cadence)??0):0;const until=Number.isFinite(validUntil)||validUntil===Infinity?validUntil:-Infinity;const transition=last===null?now:Math.min(now,Math.max(last,Number.isFinite(sampleAt)?sampleAt:now));advance(transition);rpm=next;expiry=until;advance(now);return angle;},reset(){angle=0;last=null;rpm=0;expiry=-Infinity;}};}

/** Warm-up UI only: a qualifying effort needs real advancing packet times, not
 * render frames holding the last watt value. Connection tokens are opaque and
 * reset the proof on each actual subscription (even the same physical trainer). */
export function createWarmupPowerGate(){
 const FRESH_MS=2600,HOLD_MS=2000;let connection=null,latest=null,threshold=null,since=null;
 return {
  connect(token){connection=token??null;latest=null;since=null;},
  arm(watts){threshold=Number.isFinite(watts)&&watts>0?watts:null;since=null;},
  disarm(){threshold=null;since=null;},
  observe({connection:token,at,watts}={}){
   if(!connection||token!==connection||!Number.isFinite(at)||at<0||latest&&at<latest.at)return false;
   if(!Number.isFinite(watts)){latest=null;since=null;return false;}
   const gap=latest?at-latest.at:Infinity;latest={at,watts};
   if(threshold===null||watts<threshold)since=null;
   else if(since===null||gap>FRESH_MS)since=at;
   return true;
  },
  read({connection:token,now}={}){
   if(!connection||token!==connection||!Number.isFinite(now)||!latest||now<latest.at||now-latest.at>FRESH_MS)return {watts:null,ready:false};
   return {watts:Math.max(0,latest.watts),ready:threshold!==null&&since!==null&&latest.at-since>=HOLD_MS};
  }
 };
}
