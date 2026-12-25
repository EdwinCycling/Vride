import {buildTrainingInsights} from './training-insights-model.mjs';
import {monthlyActivityComparison,shiftMonth} from './training-insights-monthly.mjs';

// Training charts use measured values only. The view owns transient controls and
// cancels detail requests when its scope or account changes.
const NS='http://www.w3.org/2000/svg';
const COLORS={primary:'#147969',previous:'#647fa3',fitness:'#147969',fatigue:'#bc612b',form:'#496e9c',recent:'#147969',all:'#78589a',load:'#147969'};
const TYPES=['vride','indoor','outdoor'];
const RANGES=['all','7d','30d','12w','24w','ytd','52w','custom'];
const METRICS=['distance','elevation','time','rides'];
const LOAD_MODES=['auto','relative','power'];
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const dayValid=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'));
function shiftDay(day,amount){if(!dayValid(day))return '';const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+amount);return d.toISOString().slice(0,10);}
function make(doc,tag,cls='',text=null){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==null)n.textContent=String(text);return n;}
function svg(doc,parent,tag,attrs={},text=null){const n=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==null)n.textContent=String(text);parent.append(n);return n;}
function niceAxis(values){
 const nums=values.filter(finite);let low=Math.min(0,...nums),high=Math.max(0,...nums);
 if(low===high)high=low+1;
 const raw=(high-low)/4,power=10**Math.floor(Math.log10(raw));
 const step=([1,2,2.5,5,10].find(v=>v*power>=raw)||10)*power;
 low=Math.floor(low/step)*step;high=Math.ceil(high/step)*step;
 const ticks=[];for(let i=0;i<8;i++){const v=low+i*step;if(v>high+step/100)break;ticks.push(Math.abs(v)<step/100?0:v);}
 return {low,high,ticks};
}

// Keep labels and explanations together so each control and chart is translated.
const WORDS={
 kicker:['TRAININGSSTUDIO','TRAINING STUDIO','TRAININGSSTUDIO'],
 title:['Training & herstel','Training & recovery','Training & Erholung'],
 intro:['Volg je voortgang, belasting en gemeten prestaties in één overzicht.','Track progress, load and measured performance in one view.','Verfolge Fortschritt, Belastung und gemessene Leistung im Überblick.'],
 period:['Periode','Period','Zeitraum'],shared:['Gedeelde periode','Shared period','Gemeinsamer Zeitraum'],allPeriod:['Alles in selectie','All in selection','Gesamte Auswahl'],
 '7d':['7 dagen','7 days','7 Tage'],'30d':['30 dagen','30 days','30 Tage'],'12w':['12 weken','12 weeks','12 Wochen'],
 '24w':['24 weken','24 weeks','24 Wochen'],ytd:['Dit jaar','Year to date','Dieses Jahr'],'52w':['52 weken','52 weeks','52 Wochen'],
 custom:['Eigen periode','Custom period','Eigener Zeitraum'],from:['Van','From','Von'],through:['Tot en met','Through','Bis einschließlich'],
 apply:['Toepassen','Apply','Anwenden'],metric:['Meting','Metric','Messwert'],
 distance:['Afstand','Distance','Distanz'],elevation:['Hoogtemeters','Elevation gain','Höhenmeter'],
 time:['Beweegtijd','Moving time','Bewegungszeit'],rides:['Ritten','Rides','Fahrten'],
 types:['Rittypen','Ride types','Fahrtarten'],vride:['vRide','vRide','vRide'],indoor:['Overig indoor','Other indoor','Sonstige Indoor'],
 outdoor:['Outdoor','Outdoor','Outdoor'],compare:['Vergelijk met vorige periode','Compare with previous period','Mit Vorzeitraum vergleichen'],
 progress:['Voortgang','Progress','Fortschritt'],progressHint:['Waarden per kalenderperiode. Lichte balken zijn onvolledig. Ontbrekende metingen tellen niet als nul.','Values by calendar period. Light bars are incomplete. Missing measurements do not count as zero.','Werte je Kalenderzeitraum. Helle Balken sind unvollständig. Fehlende Messungen zählen nicht als null.'],
 monthlyTitle:['Maandelijkse activiteiten','Monthly activities','Monatliche Aktivitäten'],
 monthlyCompare:['Maand vergelijken','Compare months','Monate vergleichen'],
 monthlyHint:['Cumulatieve waarden per kalenderdag. De vorige maand loopt tot het maandeinde. De gekozen periode begrenst de huidige lijn.','Cumulative values by calendar day. The previous month runs to its end. The selected period bounds the current line.','Kumulative Werte je Kalendertag. Der Vormonat läuft bis zum Monatsende. Der gewählte Zeitraum begrenzt die aktuelle Linie.'],
 month:['Maand','Month','Monat'],monthPrevious:['Vorige maand','Previous month','Vorheriger Monat'],monthNext:['Volgende maand','Next month','Nächster Monat'],
 selectedMonth:['Gekozen maand','Selected month','Gewählter Monat'],priorMonth:['Vorige maand','Previous month','Vormonat'],allTypes:['Alle geselecteerde rittypen','All selected ride types','Alle gewählten Fahrtarten'],
 monthlyPartial:['Ontbrekende metingen kunnen de totalen onvolledig maken.','Missing measurements may make totals incomplete.','Fehlende Messungen können Summen unvollständig machen.'],
 monthlyDays:['Dag van de maand','Day of month','Tag des Monats'],
 previous:['Vorige periode','Previous period','Vorzeitraum'],change:['Verschil','Change','Veränderung'],measured:['Gemeten','Measured','Gemessen'],
 ofRides:['ritten met meting','rides measured','Fahrten gemessen'],incomplete:['De beschikbare geschiedenis kan onvolledig zijn.','Available history may be incomplete.','Der verfügbare Verlauf kann unvollständig sein.'],
 load:['Weekbelasting','Weekly load','Wochenbelastung'],loadHint:['Lichte balken missen metingen. Het bereik is het 25e–75e percentiel van maximaal 12 eerdere vergelijkbare weekdelen, met minimaal 4 weken. FTP geldt op de ritdatum.','Light bars have missing measurements. The range is the 25th–75th percentile of up to 12 earlier comparable week portions, with at least 4 weeks. FTP is applied on the ride date.','Helle Balken haben fehlende Messungen. Der Bereich ist das 25.–75. Perzentil von bis zu 12 früheren vergleichbaren Wochenabschnitten, mindestens 4 Wochen. FTP gilt am Fahrtag.'],
 known:['Bekende belasting','Known load','Bekannte Belastung'],partial:['Onvolledig','Incomplete','Unvollständig'],
 current:['Laatste week in selectie','Last week in selection','Letzte Woche der Auswahl'],within:['Binnen bereik','Within range','Im Bereich'],
 loadMode:['Belastingsschaal','Load scale','Belastungsskala'],auto:['Automatisch','Automatic','Automatisch'],
 relative:['Inspanningsscore','Effort score','Belastungswert'],modePower:['Vermogensbelasting','Power load','Leistungsbelastung'],
 basisRelative:['Opgeslagen Strava-inspanningsscore','Stored Strava effort score','Gespeicherter Strava-Belastungswert'],
 basisPower:['Geschatte vermogensbelasting','Estimated power load','Geschätzte Leistungsbelastung'],
 basisUnknown:['Geen belastingsschaal beschikbaar','No load scale available','Keine Belastungsskala verfügbar'],
 basisLabel:['Gebruikte schaal','Scale used','Verwendete Skala'],
 basisHint:['De twee schalen worden nooit gemengd. Vermogensbelasting is een schatting met FTP op de ritdatum.','The two scales are never mixed. Power load is estimated using FTP on the ride date.','Die beiden Skalen werden nie gemischt. Leistungsbelastung wird mit der FTP am Fahrtag geschätzt.'],
 below:['Onder bereik','Below range','Unter dem Bereich'],above:['Boven bereik','Above range','Über dem Bereich'],unknown:['Onbekend','Unknown','Unbekannt'],
 range:['Gebruikelijk bereik','Typical range','Üblicher Bereich'],
 balance:['Trainingsbalans','Training balance','Trainingsbalance'],
 balanceHint:['Fitness en vermoeidheid gebruiken exponentiële gemiddelden over 42 en 7 dagen. Vorm geldt vóór de dag. Een lege archiefdag telt als 0 geregistreerd en bewijst geen rust. Ontbrekende belasting onderbreekt de lijn.','Fitness and fatigue use exponential averages over 42 and 7 days. Form is calculated before the day. An empty archive day means 0 recorded and does not prove rest. Missing load interrupts the line.','Fitness und Ermüdung nutzen exponentielle Mittel über 42 und 7 Tage. Form gilt vor dem Tag. Ein leerer Archivetag bedeutet 0 erfasst und belegt keine Ruhe. Fehlende Belastung unterbricht die Linie.'],
 fitness:['Conditie','Fitness','Fitness'],fatigue:['Vermoeidheid','Fatigue','Ermüdung'],form:['Vorm','Form','Form'],
 detraining:['Afbouw','Detraining','Abbau'],fresh:['Uitgerust','Fresh','Erholt'],balanced:['In balans','Balanced','Im Gleichgewicht'],
 building:['Opbouw','Building','Aufbau'],highAcute:['Hoge recente belasting','High recent load','Hohe jüngste Belastung'],
 balanceStatusHint:['Indicatie op basis van vorm gedeeld door fitness aan het begin van de dag. Grenzen zijn −60%, −15%, +20% en +60%. Dit is geen medische beoordeling.','Indicative form divided by fitness at the start of the day. Boundaries are −60%, −15%, +20% and +60%. This is not a medical assessment.','Indikation aus Form geteilt durch Fitness zu Tagesbeginn. Grenzen sind −60%, −15%, +20% und +60%. Dies ist keine medizinische Bewertung.'],
 zones:['Tijd in zones','Time in zones','Zeit in Zonen'],
 zoneHint:['Verdeling van daadwerkelijk gemeten tijd. Onbekende tijd blijft apart zichtbaar.','Distribution of recorded time. Unknown time is shown separately.','Verteilung der gemessenen Zeit. Unbekannte Zeit wird separat gezeigt.'],
 heart:['Hartslag','Heart rate','Herzfrequenz'],power:['Vermogen','Power','Leistung'],
 maxHeart:['Maximale hartslag','Maximum heart rate','Maximale Herzfrequenz'],applyHr:['Toepassen','Apply','Anwenden'],
 ftpHint:['Voor vermogenszones is een geldige FTP op de ritdatum nodig.','Power zones require a valid FTP on the ride date.','Leistungszonen benötigen eine gültige FTP am Fahrtag.'],
 typeHint:['Beschikbaarheid volgt de gedeelde rittypefilters.','Availability follows the shared ride-type filters.','Die Verfügbarkeit folgt den gemeinsamen Fahrtartfiltern.'],
 chooseType:['Kies ten minste één beschikbaar rittype om de analyse te bekijken.','Choose at least one available ride type to view the analysis.','Wähle mindestens eine verfügbare Fahrtart für die Analyse.'],
 hrHint:['Vul je eigen maximale hartslag in om hartslagzones te berekenen.','Enter your own maximum heart rate to calculate heart-rate zones.','Gib deine eigene maximale Herzfrequenz ein, um Zonen zu berechnen.'],
 noData:['Nog geen geschikte metingen in deze selectie.','No suitable measurements in this selection.','Keine geeigneten Messungen in dieser Auswahl.'],
 unknownTime:['Onbekende tijd','Unknown time','Unbekannte Zeit'],measuredTime:['Gemeten tijd','Measured time','Gemessene Zeit'],
 profile:['Vermogensprofiel','Power profile','Leistungsprofil'],
 profileHint:['Beste aaneengesloten vermogensmetingen per duur, recent tegenover alle beschikbare ritten.','Best continuous power measurements by duration, recent versus all available rides.','Beste zusammenhängende Leistungsmessungen je Dauer, zuletzt und über alle verfügbaren Fahrten.'],
 recent:['Laatste 8 weken','Last 8 weeks','Letzte 8 Wochen'],all:['Hele geselecteerde periode','Entire selected period','Gesamter gewählter Zeitraum'],
 duration:['Duur','Duration','Dauer'],openRide:['Open rit met beste waarde in selectie','Open ride with best value in selection','Fahrt mit bestem Wert in der Auswahl öffnen'],
 point:['Kies datapunt','Choose data point','Datenpunkt wählen'],table:['Toon gegevens','Show data','Daten anzeigen'],
 previousPage:['Vorige','Previous','Zurück'],nextPage:['Volgende','Next','Weiter'],
 detailTitle:['Automatische ritdetails','Automatic ride details','Automatische Fahrtdetails'],
 detailHint:['Starten schakelt automatisch ophalen in deze browser in. Je kunt dit hier stoppen. Maximaal 84 dagen vóór de selectie kunnen meetellen voor belasting en balans. Zones en profiel blijven binnen de selectie.','Starting enables automatic loading in this browser. You can stop it here. Up to 84 days before the selection may also count toward load and balance. Zones and profile stay within the selection.','Der Start aktiviert automatisches Laden in diesem Browser. Hier kannst du es stoppen. Bis zu 84 Tage vor der Auswahl können für Belastung und Balance mitzählen. Zonen und Profil bleiben in der Auswahl.'],
 loadDetails:['Start automatisch ophalen','Start automatic loading','Automatisches Laden starten'],cancel:['Stop automatisch ophalen','Stop automatic loading','Automatisches Laden stoppen'],
 loading:['Meetpunten laden','Loading samples','Messpunkte werden geladen'],done:['Verwerking afgerond','Processing complete','Verarbeitung abgeschlossen'],
 cancelled:['Laden gestopt','Loading stopped','Laden gestoppt'],failed:['Laden is niet gelukt. Probeer het opnieuw.','Loading failed. Try again.','Laden fehlgeschlagen. Versuche es erneut.'],
 limited:['De limiet is bereikt. Probeer het later opnieuw.','The limit was reached. Try again later.','Das Limit wurde erreicht. Versuche es später erneut.'],
 auth:['Toestemming voor ritdetails is nodig.','Permission for ride details is required.','Die Zustimmung für Fahrtdetails ist erforderlich.'],
 missingRides:['ritten zonder details','rides without details','Fahrten ohne Details'],
 zoneRides:['ritten met zonemetingen','rides with zone measurements','Fahrten mit Zonenmessungen'],
 unknownRides:['ritten zonder zonemetingen','rides without zone measurements','Fahrten ohne Zonenmessungen'],
 unclassified:['ritten waarvoor zones nog onbekend zijn','rides with zones not yet determined','Fahrten mit noch unbekannten Zonen'],
 zoneTimeNote:['Onbekende tijd omvat ook niet-geladen ritten en gebruikt zo nodig de beweegtijd uit de ritsamenvatting.','Unknown time also includes unloaded rides and uses summary moving time when needed.','Unbekannte Zeit umfasst auch nicht geladene Fahrten und nutzt bei Bedarf die Bewegungszeit der Zusammenfassung.'],
 unknownDuration:['ritten zonder bekende duur','rides with unknown duration','Fahrten mit unbekannter Dauer'],
 unloadedRides:['ritten zonder geladen details','rides without loaded details','Fahrten ohne geladene Details'],
 openRecentRide:['Open beste recente rit','Open best recent ride','Beste aktuelle Fahrt öffnen'],
 openAllRide:['Open beste rit in selectie','Open best ride in selection','Beste Fahrt der Auswahl öffnen'],
 sprint:['Sprint','Sprint','Sprint'],attack:['Aanval','Attack','Antritt'],climb:['Klim','Climb','Anstieg'],endurance:['Duur','Endurance','Ausdauer'],
 profileCards:['Beste waarden op vaste duren','Best values at fixed durations','Bestwerte bei festen Dauern'],
 profileCoverage:['ritten met profielwaarden','rides with profile values','Fahrten mit Profilwerten'],
 profileEstimate:['Het profiel bevat ook schattingen uit beschikbare meetintervallen.','The profile also includes estimates from available sample intervals.','Das Profil enthält auch Schätzungen aus verfügbaren Messintervallen.'],
 ratio:['Recent / selectie','Recent / selection','Zuletzt / Auswahl'],
 estimate:['Berekende indicatie','Calculated estimate','Berechneter Hinweis'],
 selectDate:['Datumpunten','Dates','Datumspunkte'],account:['Meld je aan om je trainingsinzichten te bekijken.','Sign in to view your training insights.','Melde dich an, um Trainingsdaten zu sehen.'],
 invalid:['De gekozen periode is niet geldig.','The selected period is invalid.','Der gewählte Zeitraum ist ungültig.'],
 day:['Dag','Day','Tag'],week:['Week','Week','Woche'],value:['Waarde','Value','Wert'],
 streamEstimate:['De tijd per zone is geschat uit de beschikbare meetintervallen.','Time in each zone is estimated from available sample intervals.','Die Zeit je Zone wird aus verfügbaren Messintervallen geschätzt.'],
 balanceView:['Conditie en vorm','Fitness and form','Fitness und Form'],balanceViewHint:['Gesynchroniseerde dagreeksen. Conditie en vermoeidheid zijn waarden na de dag; vorm geldt vóór die dag.','Synchronized daily series. Fitness and fatigue are end-of-day values; form applies before that day.','Synchronisierte Tagesreihen. Fitness und Ermüdung gelten nach dem Tag, Form davor.'],
 formUnit:['Vorm weergeven','Form display','Form anzeigen'],formPercent:['% van conditie','% of fitness','% der Fitness'],formPoints:['Belastingspunten','Load points','Belastungspunkte'],
 percentClip:['De grafiek begrenst de weergave op ±100%. De geselecteerde waarde toont het werkelijke percentage.','The chart display is limited to ±100%. The selected value shows the actual percentage.','Die Grafik ist auf ±100% begrenzt. Der ausgewählte Wert zeigt den tatsächlichen Prozentsatz.'],
 dailyLoad:['Dagbelasting','Daily load','Tagesbelastung'],showLoad:['Toon dagbelasting','Show daily load','Tagesbelastung anzeigen'],selectDay:['Selecteer een dag','Select a day','Tag auswählen'],
 formBands:['Vormbanden','Form bands','Formbereiche'],bandHint:['Gekleurde banden zijn indicatieve grenzen op basis van vorm / conditie.','Coloured bands are indicative thresholds based on form / fitness.','Farbige Bereiche sind indikative Grenzen aus Form / Fitness.'],
 profileWindow:['Vergelijkingsvenster','Comparison window','Vergleichszeitraum'],last4:['Laatste 4 weken','Last 4 weeks','Letzte 4 Wochen'],last8:['Laatste 8 weken','Last 8 weeks','Letzte 8 Wochen'],last12:['Laatste 12 weken','Last 12 weeks','Letzte 12 Wochen'],last26:['Laatste 26 weken','Last 26 weeks','Letzte 26 Wochen'],last52:['Laatste 52 weken','Last 52 weeks','Letzte 52 Wochen'],
 zoneHistory:['Intensiteit door de tijd','Intensity over time','Intensität im Zeitverlauf'],zoneHistoryHint:['Verdeling van gemeten tijd over lage, middelhoge en hoge zones. Onbekende tijd blijft apart.','Recorded time split into low, middle and high zones. Unknown time remains separate.','Gemessene Zeit in niedrigen, mittleren und hohen Zonen. Unbekannte Zeit bleibt getrennt.'],
 lowZone:['Laag','Low','Niedrig'],middleZone:['Midden','Middle','Mittel'],highZone:['Hoog','High','Hoch'],zoneBandHint:['Vermogen Z1–Z2 / Z3–Z4 / Z5–Z7. Hartslag Z1–Z2 / Z3 / Z4–Z5.','Power Z1–Z2 / Z3–Z4 / Z5–Z7. Heart rate Z1–Z2 / Z3 / Z4–Z5.','Leistung Z1–Z2 / Z3–Z4 / Z5–Z7. Herzfrequenz Z1–Z2 / Z3 / Z4–Z5.'],
 monthGroup:['Per maand','By month','Pro Monat'],weekGroup:['Per week','By week','Pro Woche'],grouping:['Groepering','Grouping','Gruppierung'],noMeasured:['Geen gemeten tijd','No recorded time','Keine gemessene Zeit'],referenceBand:['Gebruikelijk bereik per weekdeel','Typical range per week portion','Üblicher Bereich je Wochenabschnitt']
};
let chartId=0;

export function mountTrainingInsights({host,getData,loadDetails,canAutoLoad,setAutoLoad,getOwner,language,units,openRide,initialState=null,monthlyOnly=false}){
 if(!host||typeof getData!=='function'||typeof getOwner!=='function')throw new TypeError('Training insights requires a host and account data.');
 const doc=host.ownerDocument,styleUrl=new URL('./training-insights.css',import.meta.url).href;
 if(![...doc.querySelectorAll('link[rel="stylesheet"]')].some(l=>l.href===styleUrl)){
  const link=make(doc,'link');link.rel='stylesheet';link.href=styleUrl;link.dataset.trainingInsightsStyle='';doc.head.append(link);
 }
 const root=make(doc,'section','training-insights');host.append(root);
 const initialOwner=getOwner();let useInitialState=true;
 let destroyed=false,owner=null,state=null,request=null,requestNo=0,loaded=new Map(),loadState={phase:'idle'},progressNode=null,observers=[],lastData=null,lastModel=null,lastScope='',retryTimer=null;
 let autoKey='',autoCheck=null,autoAllowed=false,autoPaused=false;
 const defaultState=()=>({range:'12w',metric:'distance',types:[...TYPES],customStart:'',customEnd:'',compare:true,maxHeartRate:null,loadMode:'auto',month:'',monthMetric:'time',formUnit:'percent',showDailyLoad:true,balanceDay:'',profileWeeks:8,zoneKind:'power',zoneGrouping:'auto',zoneDay:''});
 const lang=()=>{const l=typeof language==='function'?language():language||lastData?.language||doc.documentElement?.lang||'nl';return String(l).slice(0,2);};
 const tr=k=>WORDS[k]?.[lang()==='en'?1:lang()==='de'?2:0]||k;
 const num=(v,d=1)=>finite(v)?new Intl.NumberFormat(lang(),{maximumFractionDigits:d}).format(v):'—';
 const unitSystem=()=>typeof units==='function'?units():units||lastData?.units||'metric';
 const date=(day,short=false)=>{if(!dayValid(day))return '—';return new Intl.DateTimeFormat(lang(),short?{day:'numeric',month:'short',timeZone:'UTC'}:{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));};
 const shortDate=day=>{
  if(!dayValid(day))return '—';
  if(lastModel&&lastModel.range.start.slice(0,4)!==lastModel.range.end.slice(0,4))
   return new Intl.DateTimeFormat(lang(),{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
  return date(day,true);
 };
 const axisNumber=v=>Math.abs(v)>=10000?new Intl.NumberFormat(lang(),{notation:'compact',maximumFractionDigits:1}).format(v):num(v,1);
 const duration=seconds=>{if(!finite(seconds))return '—';const v=Math.max(0,Math.round(seconds));if(v>=3600)return num(Math.floor(v/3600),0)+' h '+num(Math.floor(v%3600/60),0)+' min';if(v>=60)return num(Math.floor(v/60),0)+' min '+num(v%60,0)+' s';return num(v,0)+' s';};
 function metricValue(k,v){
  if(!finite(v))return null;
  if(k==='distance')return v/(unitSystem()==='us'?1609.344:1000);
  if(k==='elevation')return v*(unitSystem()==='us'?3.280839895:1);
  if(k==='time')return v/3600;
  return v;
 }
 function metricUnit(k){return k==='distance'?(unitSystem()==='us'?'mi':'km'):k==='elevation'?(unitSystem()==='us'?'ft':'m'):k==='time'?'h':'';}
 function metricText(k,v){const n=metricValue(k,v),u=metricUnit(k);return finite(n)?num(n,k==='rides'||k==='elevation'?0:1)+(u?' '+u:''):'—';}
 function btn(label,cls,fn){const b=make(doc,'button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
 function focusKey(node,key){node.dataset.tiFocus=key;return node;}
 function stopRequest(next='idle'){requestNo++;request?.abort();request=null;loadState={phase:next};if(retryTimer!==null){clearTimeout(retryTimer);retryTimer=null;}}
 function clearObservers(){for(const o of observers)o.disconnect();observers=[];}
 function safeOwner(){return getOwner()||null;}
 function scopeBounds(data){const s=data?.scope;if(!dayValid(s?.start)||!dayValid(s?.end)||s.start>=s.end)return null;return {start:s.start,end:shiftDay(s.end,-1)};}
 function selectedTypes(data){const allowed=Array.isArray(data?.types)?data.types:TYPES;return state.types.filter(t=>allowed.includes(t));}
 function clampDate(value,bounds){return !bounds?value:value<bounds.start?bounds.start:value>bounds.end?bounds.end:value;}
 function modelFor(data){
  const bounds=scopeBounds(data),range=state.range;
  let customStart=state.customStart,customEnd=state.customEnd;
  if(bounds&&customStart&&customEnd){customStart=clampDate(customStart,bounds);customEnd=clampDate(customEnd,bounds);}
  const activities=new Map();
  for(const a of [...(data.measuredActivities||[]),...loaded.values()])if(a?.id!=null&&dayValid(a.day)&&a.activity)activities.set(String(a.id),a);
  return buildTrainingInsights({rows:data.rows||[],asOfDay:data.asOfDay,range,scope:bounds?data.scope:null,metric:state.metric,types:selectedTypes(data),ftpTimeline:data.ftpTimeline||[],activities:[...activities.values()],maxHeartRate:state.maxHeartRate,archiveComplete:data.archiveComplete,customStart,customEnd,loadMode:state.loadMode,profileWeeks:state.profileWeeks,zoneGrouping:state.zoneGrouping});
 }
 function change(fn,{cancel=true,key=null}={}){if(cancel)stopRequest();fn();render(key);}
 function pickOptions(values,selected,onChange,key,labels={}){
  const select=focusKey(make(doc,'select','ti-select'),key);
  for(const value of values){const o=make(doc,'option','',tr(labels[value]||(value==='all'?'allPeriod':value)));o.value=value;select.append(o);}
  select.value=selected;select.addEventListener('change',()=>onChange(select.value));return select;
 }
 function field(label,control){const l=make(doc,'label','ti-field');l.append(make(doc,'span','ti-field-label',label),control);return l;}
 function section(title,hint,extra=''){
  const s=make(doc,'section','ti-section '+extra),head=make(doc,'div','ti-section-head'),copy=make(doc,'div');
  copy.append(make(doc,'h3','ti-section-title',title),make(doc,'p','ti-description',hint));head.append(copy);s.append(head);return s;
 }
 function hero(model){
  const h=make(doc,'header','ti-hero'),copy=make(doc,'div','ti-hero-copy');
  copy.append(make(doc,'div','ti-kicker',tr('kicker')),make(doc,'h2','ti-title',tr('title')),make(doc,'p','ti-intro',tr('intro')));
  const datePill=make(doc,'div','ti-date-pill',date(model.range.start)+' – '+date(model.range.end));
  h.append(copy,datePill);return h;
 }
 function toolbar(data){
  const bar=make(doc,'div','ti-toolbar'),top=make(doc,'div','ti-toolbar-top');
  const bounds=scopeBounds(data),ranges=bounds?RANGES:RANGES.filter(x=>x!=='all');
  const range=pickOptions(ranges,state.range,value=>change(()=>{
   state.range=value;
   if(value==='custom'){
    const b=scopeBounds(data);state.customStart=state.customStart||b?.start||lastModel?.range.start||data.asOfDay;
    state.customEnd=state.customEnd||b?.end||lastModel?.range.end||data.asOfDay;
   }
  },{key:'range'}),'range');
  top.append(field(tr('period'),range));
  const metric=make(doc,'fieldset','ti-fieldset');metric.append(make(doc,'legend','ti-field-label',tr('metric')));
  const metricRow=make(doc,'div','ti-segments');
  for(const k of METRICS){const b=focusKey(btn(tr(k),'ti-segment',()=>change(()=>{state.metric=k;},{cancel:false,key:'metric-'+k})),'metric-'+k);b.setAttribute('aria-pressed',String(state.metric===k));metricRow.append(b);}
  metric.append(metricRow);top.append(metric);bar.append(top);
  if(state.range==='custom'){
   const form=make(doc,'form','ti-custom'),start=focusKey(make(doc,'input','ti-input'),'custom-start'),end=focusKey(make(doc,'input','ti-input'),'custom-end');
   start.type=end.type='date';start.required=end.required=true;start.value=clampDate(state.customStart||bounds?.start||data.asOfDay||'',bounds);end.value=clampDate(state.customEnd||bounds?.end||data.asOfDay||'',bounds);
   if(bounds){start.min=end.min=bounds.start;start.max=end.max=bounds.end;}
   form.append(field(tr('from'),start),field(tr('through'),end));const apply=make(doc,'button','ti-action',tr('apply'));apply.type='submit';form.append(apply);
   const error=make(doc,'span','ti-error');error.setAttribute('role','alert');form.append(error);
   form.addEventListener('submit',e=>{e.preventDefault();if(!dayValid(start.value)||!dayValid(end.value)||start.value>end.value||(bounds&&(start.value<bounds.start||end.value>bounds.end))){error.textContent=tr('invalid');return;}change(()=>{state.customStart=start.value;state.customEnd=end.value;},{key:'custom-start'});});
   bar.append(form);
  }
  const typeField=make(doc,'fieldset','ti-fieldset ti-types');typeField.append(make(doc,'legend','ti-field-label',tr('types')));
  const chips=make(doc,'div','ti-segments');
  for(const k of TYPES){const b=focusKey(btn(tr(k),'ti-type ti-type-'+k,()=>change(()=>{
   state.types=state.types.includes(k)?state.types.filter(x=>x!==k):[...state.types,k];
  },{key:'type-'+k})),'type-'+k);b.disabled=Array.isArray(data.types)&&!data.types.includes(k);b.setAttribute('aria-pressed',String(selectedTypes(data).includes(k)));chips.append(b);}
  typeField.append(chips);if(Array.isArray(data.types)&&data.types.length<TYPES.length)typeField.append(make(doc,'small','ti-type-hint',tr('typeHint')));bar.append(typeField);
  const compare=make(doc,'label','ti-check'),input=focusKey(make(doc,'input'),'compare');input.type='checkbox';input.checked=state.compare;
  input.addEventListener('change',()=>change(()=>{state.compare=input.checked;},{cancel:false,key:'compare'}));compare.append(input,doc.createTextNode(tr('compare')));bar.append(compare);return bar;
 }
 function stat(label,value,note='',tone=''){
  const s=make(doc,'div','ti-stat '+tone);s.append(make(doc,'span','ti-stat-label',label),make(doc,'strong','ti-stat-value',value));
  if(note)s.append(make(doc,'span','ti-stat-note',note));return s;
 }
 function chart(host,{points,series,xText,xShort,yText,yLabel,kind='line',step=false,xNumber=null,initialIndex=null,extraText=()=>'',actions=[],xLabel=tr('period'),
  referenceBand=null,horizontalBands=[],axisBounds=null,sharedSelection=null,hideControls=false,valueText=(v)=>yText(v)}){
  if(!points.length||!points.some(p=>series.some(s=>finite(p[s.key])))){host.append(make(doc,'p','ti-empty',tr('noData')));return;}
  const wrap=make(doc,'div','ti-chart'),area=make(doc,'div','ti-plot-area'),legend=make(doc,'div','ti-legend');
  for(const s of series){const item=make(doc,'span','ti-legend-item'),dot=make(doc,'i','ti-dot');dot.style.background=s.color;item.append(dot,doc.createTextNode(s.label));legend.append(item);}
  if(referenceBand){const item=make(doc,'span','ti-legend-item'),dot=make(doc,'i','ti-band-swatch');item.append(dot,doc.createTextNode(referenceBand.label));legend.append(item);}
  wrap.append(make(doc,'div','ti-axis-label',yLabel),area,legend);
  const controls=make(doc,'div','ti-point-controls'),label=make(doc,'label','ti-point-label',tr('point')),slider=make(doc,'input','ti-slider');
  slider.type='range';slider.min='0';slider.max=String(points.length-1);slider.step='1';
  let selected=sharedSelection?sharedSelection.index:Number.isInteger(initialIndex)&&initialIndex>=0&&initialIndex<points.length?initialIndex:points.length-1;
  if(!sharedSelection)while(selected>0&&!series.some(s=>finite(points[selected][s.key])))selected--;
  slider.value=String(selected);label.append(slider);
  const output=make(doc,'output','ti-point-output'),actionSlot=make(doc,'div','ti-point-action');controls.append(label,output,actionSlot);if(!hideControls)wrap.append(controls);host.append(wrap);
  let currentWidth=0,marker=null,xs=[],dimensions=null;
  const describe=p=>[xText(p),...series.map(s=>s.label+' '+valueText(p[s.key],p,s)),extraText(p),
   referenceBand&&finite(p[referenceBand.low])&&finite(p[referenceBand.high])?referenceBand.label+' '+yText(p[referenceBand.low])+' – '+yText(p[referenceBand.high]):''].filter(Boolean).join(' · ');
  const select=(i,broadcast=true)=>{
   selected=Math.max(0,Math.min(points.length-1,Number(i)||0));slider.value=String(selected);
   const p=points[selected],description=describe(p);output.textContent=description;slider.setAttribute('aria-valuetext',description);actionSlot.replaceChildren();
   if(sharedSelection&&broadcast&&sharedSelection.index!==selected){sharedSelection.index=selected;for(const listener of sharedSelection.listeners)if(listener!==select)listener(selected,false);sharedSelection.onChange?.(selected);}
   if(typeof openRide==='function')for(const a of actions)if(p[a.idKey])actionSlot.append(btn(tr(a.label),'ti-link',()=>openRide(p[a.idKey])));
   if(marker&&dimensions){
    marker.replaceChildren();const x=xs[selected];svg(doc,marker,'line',{x1:x,x2:x,y1:dimensions.top,y2:dimensions.bottom,stroke:'#36584c','stroke-dasharray':'3 4','stroke-width':1});
    for(const s of series)if(finite(p[s.key]))svg(doc,marker,'circle',{cx:x,cy:dimensions.y(p[s.key]),r:s.markerFill?5:3,fill:s.markerFill||s.color,stroke:s.markerFill?s.color:'#fff','stroke-width':2});
   }
  };
  sharedSelection?.listeners.add(select);
  function draw(){
   const width=Math.max(260,Math.round(area.clientWidth||560));if(width===currentWidth)return;currentWidth=width;area.replaceChildren();
   const height=width<420?228:260,left=width<420?49:58,right=width-13,top=13,bottom=height-34;
   const axis=axisBounds||niceAxis(points.flatMap(p=>[...series.map(s=>p[s.key]),...(referenceBand?[p[referenceBand.low],p[referenceBand.high]]:[])])),y=v=>bottom-(v-axis.low)/(axis.high-axis.low)*(bottom-top);
   const svgEl=svg(doc,area,'svg',{viewBox:'0 0 '+width+' '+height,role:'img','aria-label':yLabel,'class':'ti-svg'});
   svg(doc,svgEl,'title',{},yLabel);
   for(const band of horizontalBands){const lo=Math.max(axis.low,band.low),hi=Math.min(axis.high,band.high);if(hi>lo)svg(doc,svgEl,'rect',{x:left,y:y(hi),width:right-left,height:y(lo)-y(hi),fill:band.color});}
   for(const tick of axis.ticks){
    const py=y(tick);svg(doc,svgEl,'line',{x1:left,x2:right,y1:py,y2:py,stroke:tick===0?'#99b3a5':'#e0eae3','stroke-width':1});
    svg(doc,svgEl,'text',{x:left-7,y:py+4,'text-anchor':'end',class:'ti-tick'},axisNumber(tick));
   }
   const vals=xNumber?points.map(p=>xNumber(p)):null;
   const logValues=vals?.filter(finite).map(v=>Math.log1p(Math.max(0,v)))||[];
   const minX=logValues.length?Math.min(...logValues):0,maxX=logValues.length?Math.max(...logValues):1;
   const slot=(right-left)/Math.max(1,points.length);
   xs=points.map((_,i)=>vals?left+(right-left)*(maxX===minX?.5:(Math.log1p(Math.max(0,vals[i]||0))-minX)/(maxX-minX)):kind==='bar'?left+slot*(i+.5):left+(right-left)*(points.length===1?.5:i/(points.length-1)));
   if(referenceBand&&kind==='bar')for(let i=0;i<points.length;i++){
    const lo=points[i][referenceBand.low],hi=points[i][referenceBand.high];if(!finite(lo)||!finite(hi))continue;
    svg(doc,svgEl,'rect',{x:xs[i]-slot*.47,y:y(hi),width:slot*.94,height:Math.max(1,y(lo)-y(hi)),fill:'#a9c8b3',opacity:.65,rx:Math.min(3,slot/4)});
   }
   const tickCount=Math.min(points.length,width<420?4:6),tickIndices=new Set(Array.from({length:tickCount},(_,i)=>Math.round(i*(points.length-1)/Math.max(1,tickCount-1))));
   for(const i of tickIndices){
    const anchor=i===0?'start':i===points.length-1?'end':'middle';
    const px=i===0?Math.max(left,xs[i]):i===points.length-1?Math.min(right,xs[i]):xs[i];
    svg(doc,svgEl,'text',{x:px,y:height-10,'text-anchor':anchor,class:'ti-tick'},xShort(points[i]));
   }
   const drawSeries=kind==='line'?[...series.entries()].sort((a,b)=>(a[1].layer||0)-(b[1].layer||0)):series.entries();
   for(const [seriesIndex,s] of drawSeries){
    if(kind==='bar'){
     for(let i=0;i<points.length;i++){
      const p=points[i],v=p[s.key];if(!finite(v))continue;
      const base=y(0),py=y(v),groupWidth=Math.max(1,Math.min(32*series.length,slot*.72));
      const barWidth=Math.max(.5,groupWidth/series.length-(series.length>1?1:0)),h=Math.max(1,Math.abs(base-py));
      const x=xs[i]-groupWidth/2+seriesIndex*groupWidth/series.length;
      const bar=svg(doc,svgEl,'rect',{x,y:Math.min(py,base),width:barWidth,height:h,rx:Math.min(3,barWidth/3),fill:s.color,opacity:p[s.completeKey||'complete']===false?.38:1});
      svg(doc,bar,'title',{},describe(p));
     }
    }else{
     let d='',pen=false;
     for(let i=0;i<points.length;i++){const v=points[i][s.key];if(!finite(v)){pen=false;continue;}d+=pen&&step?' H'+xs[i]+' V'+y(v):(pen?' L':' M')+xs[i]+' '+y(v);pen=true;}
     if(d)svg(doc,svgEl,'path',{d,fill:'none',stroke:s.color,'stroke-width':2.5,'stroke-linecap':'round','stroke-linejoin':'round',...(s.dash?{'stroke-dasharray':s.dash}:{})});
     for(let i=0;i<points.length;i++)if(finite(points[i][s.key])&&
      (points.length<=30||!finite(points[i-1]?.[s.key])||!finite(points[i+1]?.[s.key])))
      svg(doc,svgEl,'circle',{cx:xs[i],cy:y(points[i][s.key]),r:s.markerFill?4:2.5,fill:s.markerFill||s.color,stroke:s.markerFill?s.color:'none','stroke-width':1.5});
    }
   }
   marker=svg(doc,svgEl,'g',{'pointer-events':'none'});dimensions={top,bottom,y};select(selected,false);
   svgEl.addEventListener('click',e=>{
    const rect=svgEl.getBoundingClientRect(),px=(e.clientX-rect.left)*width/Math.max(1,rect.width);
    let best=0;for(let i=1;i<xs.length;i++)if(Math.abs(xs[i]-px)<Math.abs(xs[best]-px))best=i;select(best);
   });
  }
  slider.addEventListener('input',()=>select(slider.value));draw();
  if(typeof ResizeObserver!=='undefined'){const o=new ResizeObserver(draw);o.observe(area);observers.push(o);}
  const table=make(doc,'details','ti-table-details'),summary=make(doc,'summary','',tr('table'));table.append(summary);
  const tableHost=make(doc,'div','ti-table-host');table.append(tableHost);wrap.append(table);
  let page=0;
  function drawTable(){
   if(!table.open)return;tableHost.replaceChildren();
   const pageSize=30,pages=Math.ceil(points.length/pageSize);page=Math.min(pages-1,Math.max(0,page));
   const t=make(doc,'table','ti-table'),head=make(doc,'thead'),hr=make(doc,'tr');
   hr.append(make(doc,'th','',xLabel));for(const s of series)hr.append(make(doc,'th','',s.label));head.append(hr);t.append(head);
   const body=make(doc,'tbody');for(const p of points.slice(page*pageSize,(page+1)*pageSize)){
    const row=make(doc,'tr');row.append(make(doc,'th','',xText(p)));for(const s of series)row.append(make(doc,'td','',valueText(p[s.key],p,s)));body.append(row);
   }t.append(body);tableHost.append(t);
   if(pages>1){const nav=make(doc,'div','ti-table-nav');const prev=btn(tr('previousPage'),'ti-secondary',()=>{page--;drawTable();});prev.disabled=page===0;
    const next=btn(tr('nextPage'),'ti-secondary',()=>{page++;drawTable();});next.disabled=page===pages-1;nav.append(prev,make(doc,'span','',page+1+' / '+pages),next);tableHost.append(nav);}
  }
  table.addEventListener('toggle',drawTable);
 }

 function progressSection(model){
  const s=section(tr('progress'),tr('progressHint'),'ti-progress-section'),p=model.progress,k=state.metric;
  const stats=make(doc,'div','ti-stats');
  stats.append(stat(tr(k),metricText(k,p.total),num(p.measuredCount,0)+' / '+num(p.rideCount,0)+' '+tr('ofRides'),'ti-stat-primary'));
  if(state.compare){
   const delta=finite(p.changePercent)?(p.changePercent>0?'+':'')+num(p.changePercent,1)+'%':'—';
   stats.append(stat(tr('change'),delta,tr('previous')+' · '+metricText(k,p.previousTotal),'ti-stat-compare'));
  }
  s.append(stats);
  const points=p.points.map((x,i)=>{
   const prev=p.previousPoints?.[i];
   return {...x,value:metricValue(k,x.value),complete:x.measuredCount===x.rideCount,
    previousValue:metricValue(k,prev?.value),previousStart:prev?.previousStart??prev?.start,previousEnd:prev?.previousEnd??prev?.end,
    previousComplete:finite(prev?.measuredCount)&&finite(prev?.rideCount)?prev.measuredCount===prev.rideCount:undefined};
  });
  const unit=metricUnit(k),valueText=v=>finite(v)?num(v,k==='rides'?0:1)+(unit?' '+unit:''):'—';
  const series=[{key:'value',label:tr(k),color:COLORS.primary}];
  if(state.compare)series.push({key:'previousValue',label:tr('previous'),color:COLORS.previous,completeKey:'previousComplete'});
  chart(s,{points,series,kind:points.length<=35?'bar':'line',
   xText:p=>date(p.start)+(p.end!==p.start?' – '+date(p.end):''),xShort:p=>shortDate(p.start),
   yText:valueText,yLabel:tr(k)+(unit?' ('+unit+')':''),
   extraText:p=>num(p.measuredCount,0)+' / '+num(p.rideCount,0)+' '+tr('ofRides')+
    (state.compare&&p.previousStart?' · '+tr('previous')+' '+date(p.previousStart)+' – '+date(p.previousEnd):'')});
  return s;
 }
 function monthlySection(data,scope){
  const s=section(tr(monthlyOnly?'monthlyCompare':'monthlyTitle'),tr('monthlyHint'),'ti-monthly-section');
  let m;try{m=monthlyActivityComparison({rows:data.rows||[],scope,asOfDay:data.asOfDay,month:state.month,metric:state.monthMetric,types:selectedTypes(data),archiveComplete:data.archiveComplete});}
  catch{s.append(make(doc,'p','ti-empty',tr('noData')));return s;}
  const monthLabel=month=>new Intl.DateTimeFormat(lang(),{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T12:00:00Z'));
  const controls=make(doc,'div','ti-month-controls'),nav=make(doc,'div','ti-month-nav');
  const choose=focusKey(make(doc,'select','ti-select'),'month');
  for(const month of m.months){const o=make(doc,'option','',monthLabel(month));o.value=month;choose.append(o);}choose.value=m.selected;
  choose.addEventListener('change',()=>change(()=>{state.month=choose.value;},{cancel:false,key:'month'}));
  const move=(amount)=>change(()=>{state.month=shiftMonth(m.selected,amount);},{cancel:false,key:'month'});
  const prev=btn('‹','ti-secondary',()=>move(-1)),next=btn('›','ti-secondary',()=>move(1));
  prev.setAttribute('aria-label',tr('monthPrevious'));prev.title=tr('monthPrevious');prev.disabled=m.selected===m.firstMonth;
  next.setAttribute('aria-label',tr('monthNext'));next.title=tr('monthNext');next.disabled=m.selected===m.lastMonth;
  choose.setAttribute('aria-label',tr('month'));nav.append(prev,choose,next);
  const monthField=make(doc,'div','ti-field');monthField.append(make(doc,'span','ti-field-label',tr('month')),nav);controls.append(monthField);
  const metric=make(doc,'fieldset','ti-fieldset'),buttons=make(doc,'div','ti-segments');metric.append(make(doc,'legend','ti-field-label',tr('metric')));
  for(const k of METRICS){const b=focusKey(btn(tr(k),'ti-segment',()=>change(()=>{state.monthMetric=k;},{cancel:false,key:'month-metric-'+k})),'month-metric-'+k);b.setAttribute('aria-pressed',String(state.monthMetric===k));buttons.append(b);}
  metric.append(buttons);controls.append(metric);s.append(controls);
  s.append(make(doc,'p','ti-month-caption',tr('selectedMonth')+' · '+date(m.currentStart)+' – '+date(m.currentEnd)+'  |  '+tr('priorMonth')+' · '+monthLabel(m.previous)));
  if(data.archiveComplete===false)s.append(make(doc,'p','ti-warning',tr('monthlyPartial')));
  const grid=make(doc,'div','ti-month-grid');
  for(const g of m.groups){
   const card=make(doc,'section','ti-month-card ti-month-'+g.type),head=make(doc,'div','ti-month-card-head');
   head.append(make(doc,'h4','ti-subtitle',tr(g.type==='all'?'allTypes':g.type)),make(doc,'span','ti-month-tag',monthLabel(m.selected)));card.append(head);
   const stats=make(doc,'div','ti-month-stats');
   for(const k of ['time','distance','elevation','rides']){
    const a=g.totals[k],item=make(doc,'div','ti-month-stat'),v=k==='time'?duration(a.value):metricText(k,a.value);
    item.append(make(doc,'span','',tr(k)),make(doc,'strong','',v));
    if(!a.complete)item.append(make(doc,'small','',num(a.measuredCount,0)+' / '+num(a.rideCount,0)+' '+tr('ofRides')));
    stats.append(item);
   }card.append(stats);
   // Plot in the displayed unit so the axis and the selected value agree.
   const k=state.monthMetric,points=g.points.map(p=>({...p,current:metricValue(k,p.current),previous:metricValue(k,p.previous)})),
    latest=points.findLastIndex(p=>p.currentDay!==null&&p.current!==null);
   const prior=g.priorTotals[k],priorValue=k==='time'?duration(prior.value):metricText(k,prior.value);
   card.append(make(doc,'p','ti-month-prior',tr('priorMonth')+' · '+tr(k)+' '+priorValue+(prior.complete?'':' · '+tr('monthlyPartial'))));
   chart(card,{points,series:[{key:'current',label:tr('selectedMonth'),color:COLORS.primary,completeKey:'currentComplete'},
    {key:'previous',label:tr('priorMonth'),color:COLORS.previous,completeKey:'previousComplete'}],step:true,initialIndex:latest,
    xText:p=>tr('day')+' '+num(p.dayNumber,0),xShort:p=>num(p.dayNumber,0),xLabel:tr('monthlyDays'),
    yText:v=>finite(v)?num(v,k==='rides'||k==='elevation'?0:1)+(metricUnit(k)?' '+metricUnit(k):''):'—',yLabel:tr(k)+(metricUnit(k)?' ('+metricUnit(k)+')':''),
    extraText:p=>[p.currentDay?date(p.currentDay):'',p.previousDay?date(p.previousDay):'',(p.currentDay&&!p.currentComplete)||(p.previousDay&&!p.previousComplete)?tr('monthlyPartial'):''].filter(Boolean).join(' · ')});
   grid.append(card);
  }
  s.append(grid);return s;
 }
 function loadSection(model){
  const s=section(tr('load'),tr('loadHint')+' '+tr('estimate'),'ti-load-section'),l=model.load;
  const mode=pickOptions(LOAD_MODES,state.loadMode,value=>change(()=>{state.loadMode=value;},{cancel:false,key:'load-mode'}),'load-mode',{power:'modePower'});
  s.append(field(tr('loadMode'),mode),basisBadge(l.basis),make(doc,'p','ti-zone-note',tr('basisHint')));
  const stats=make(doc,'div','ti-stats');
  stats.append(stat(tr('current'),num(l.current,1),tr(l.status||'unknown'),'ti-stat-primary'));
  if(l.range)stats.append(stat(tr('range'),num(l.range.low,0)+' – '+num(l.range.high,0),tr('estimate'),'ti-stat-compare'));
  s.append(stats);
  const points=l.weeks.map(w=>({...w,value:w.complete?w.load:w.knownLoad,low:w.reference?.low??null,high:w.reference?.high??null}));
  chart(s,{points,series:[{key:'value',label:tr('known'),color:COLORS.load}],kind:'bar',
   referenceBand:{low:'low',high:'high',label:tr('referenceBand')},
   xText:w=>date(w.start)+' – '+date(w.end),xShort:w=>shortDate(w.start),yText:v=>num(v,1),yLabel:tr('known')+' · '+basisText(l.basis),
   extraText:w=>num(w.measuredCount,0)+' / '+num(w.rideCount,0)+' '+tr('ofRides')+' · '+num(w.referenceWeeks,0)+' '+tr('week')+(w.complete?'':' · '+tr('partial'))});
  return s;
 }
 function balanceSection(model){
  const s=section(tr('balanceView'),tr('balanceViewHint')+' '+tr('balanceHint')+' '+tr('estimate'),'ti-balance-section'),b=model.balance;
  s.append(basisBadge(b.basis));
  if(b.latest){
   const stats=make(doc,'div','ti-balance-stats');
   for(const [key,cls] of [['fitness','ti-fitness'],['fatigue','ti-fatigue'],['form','ti-form']])
    stats.append(stat(tr(key),num(b.latest[key],1),'',cls));
   s.append(stats);
   if(b.latest.status&&b.latest.status!=='unknown'){
    const status=make(doc,'p','ti-balance-status',tr(b.latest.status));status.dataset.status=b.latest.status;s.append(status);
    s.append(make(doc,'p','ti-zone-note',tr('balanceStatusHint')));
   }
  }
  const controls=make(doc,'div','ti-balance-controls'),mode=make(doc,'fieldset','ti-fieldset'),segments=make(doc,'div','ti-segments');
  mode.append(make(doc,'legend','ti-field-label',tr('formUnit')));
  for(const [key,label] of [['percent','formPercent'],['points','formPoints']]){
   const button=focusKey(btn(tr(label),'ti-segment',()=>change(()=>{state.formUnit=key;},{cancel:false,key:'form-'+key})),'form-'+key);
   button.setAttribute('aria-pressed',String(state.formUnit===key));segments.append(button);
  }
  mode.append(segments);controls.append(mode);
  const show=make(doc,'label','ti-check'),check=focusKey(make(doc,'input'),'show-daily-load');check.type='checkbox';check.checked=state.showDailyLoad;
  check.addEventListener('change',()=>change(()=>{state.showDailyLoad=check.checked;},{cancel:false,key:'show-daily-load'}));show.append(check,doc.createTextNode(tr('showLoad')));controls.append(show);s.append(controls);
  if(!b.points.length){s.append(make(doc,'p','ti-empty',tr('noData')));return s;}
  let index=b.points.findIndex(p=>p.day===state.balanceDay);if(index<0)index=b.points.length-1;
  const cursor=make(doc,'div','ti-balance-cursor'),label=make(doc,'label','ti-point-label',tr('selectDay')),slider=focusKey(make(doc,'input','ti-slider'),'balance-day');
  slider.type='range';slider.min='0';slider.max=String(b.points.length-1);slider.step='1';label.append(slider);
  const output=make(doc,'output','ti-point-output');cursor.append(label,output);s.append(cursor);
  const percent=state.formUnit==='percent',formatPoints=v=>num(v,1),formatPercent=v=>finite(v)?num(v,1)+'%':'—';
  const points=b.points.map(p=>({...p,formDisplay:percent&&finite(p.formRatio)?Math.max(-100,Math.min(100,p.formRatio*100)):percent?null:p.form}));
  const group={index,listeners:new Set(),onChange:i=>describe(i)};
  function describe(i){const p=points[i];state.balanceDay=p.day;slider.value=String(i);
   const parts=[date(p.day),tr('fitness')+' '+formatPoints(p.fitness),tr('fatigue')+' '+formatPoints(p.fatigue),
    tr('form')+' '+(percent?formatPercent(finite(p.formRatio)?100*p.formRatio:null):formatPoints(p.form)),tr('dailyLoad')+' '+formatPoints(p.load)];
   output.textContent=parts.join(' · ');slider.setAttribute('aria-valuetext',output.textContent);
  }
  slider.addEventListener('input',()=>{group.index=Number(slider.value);for(const select of group.listeners)select(group.index,false);describe(group.index);});
  describe(index);
  const common={points,sharedSelection:group,hideControls:true,xText:p=>date(p.day),xShort:p=>shortDate(p.day)};
  function lane(title){const el=make(doc,'div','ti-balance-lane');el.append(make(doc,'h4','ti-subtitle',title));s.append(el);return el;}
  chart(lane(tr('fitness')+' / '+tr('fatigue')),{...common,series:['fitness','fatigue'].map(k=>({key:k,label:tr(k),color:COLORS[k]})),yText:formatPoints,yLabel:basisText(b.basis)});
  const formLane=lane(tr('form')+' · '+tr(percent?'formPercent':'formPoints'));
  const bands=percent?[
   {low:-100,high:-60,color:'#f7dfda'},{low:-60,high:-15,color:'#fbeddc'},{low:-15,high:20,color:'#e4f2e7'},
   {low:20,high:60,color:'#e4eff7'},{low:60,high:100,color:'#edf1f4'}]:[];
  chart(formLane,{...common,series:[{key:'formDisplay',label:tr('form'),color:COLORS.form}],
   yText:percent?formatPercent:formatPoints,yLabel:tr(percent?'formPercent':'formPoints'),
   valueText:(v,p)=>percent?formatPercent(finite(p.formRatio)?100*p.formRatio:null):formatPoints(v),horizontalBands:bands,
   axisBounds:percent?{low:-100,high:100,ticks:[-100,-60,-15,0,20,60,100]}:null});
  if(percent)formLane.append(make(doc,'p','ti-zone-note',tr('bandHint')+' '+tr('percentClip')));
  if(state.showDailyLoad)chart(lane(tr('dailyLoad')),{...common,series:[{key:'load',label:tr('dailyLoad'),color:COLORS.load}],
   kind:points.length<=180?'bar':'line',yText:formatPoints,yLabel:basisText(b.basis)});
  return s;
 }
 function basisText(basis){return tr(basis==='relative'?'basisRelative':basis==='power'?'basisPower':'basisUnknown');}
 function basisBadge(basis){return make(doc,'p','ti-basis',tr('basisLabel')+' · '+basisText(basis));}
 const zoneColors=['#647d72','#338171','#577fa3','#b85c2c','#925b8f','#995547','#743d48'];
 function zoneBounds(b,kind){
  if(!finite(b.lower))return '';
  const scale=kind==='power'?100:1,unit=kind==='power'?'% FTP':' bpm';
  const lo=num(b.lower*scale,1),hi=finite(b.upper)?num(b.upper*scale,1):null;
  return hi!==null?lo+'–<'+hi+unit:'≥ '+lo+unit;
 }
 function zoneSection(model){
  const s=section(tr('zones'),tr('zoneHint'),'ti-zones-section'),layout=make(doc,'div','ti-zone-grid');
  const hrForm=make(doc,'form','ti-hr-form'),input=focusKey(make(doc,'input','ti-input'),'max-hr');
  input.type='number';input.min='80';input.max='240';input.step='1';input.placeholder='bpm';input.value=state.maxHeartRate??'';
  hrForm.append(field(tr('maxHeart')+' (bpm)',input));
  const apply=make(doc,'button','ti-action',tr('applyHr'));apply.type='submit';hrForm.append(apply);
  const clear=btn(tr('unknown'),'ti-secondary',()=>change(()=>{state.maxHeartRate=null;},{cancel:false,key:'max-hr'}));clear.disabled=!state.maxHeartRate;hrForm.append(clear);
  const error=make(doc,'span','ti-error');error.setAttribute('role','alert');hrForm.append(error);
  hrForm.addEventListener('submit',e=>{e.preventDefault();const n=Number(input.value);if(!Number.isInteger(n)||n<80||n>240){error.textContent='80–240 bpm';return;}change(()=>{state.maxHeartRate=n;},{cancel:false,key:'max-hr'});});
  s.append(hrForm);
  for(const [kind,z] of [['heart',model.zones.heartRate],['power',model.zones.power]]){
   const block=make(doc,'section','ti-zone-block'),h=make(doc,'h4','ti-subtitle',tr(kind));block.append(h);
   if(!z){block.append(make(doc,'p','ti-empty',tr('hrHint')),
    make(doc,'p','ti-zone-note',num(model.progress.rideCount,0)+' '+tr('unclassified')));layout.append(block);continue;}
   if(finite(z.rideCount)){
    const total=model.progress.rideCount,missing=Math.max(0,total-z.rideCount);
    block.append(make(doc,'p','ti-zone-note',num(z.rideCount,0)+' / '+num(total,0)+' '+tr('zoneRides')+' · '+num(missing,0)+' '+tr('unknownRides')));
   }
   if(!z.measuredSeconds){block.append(make(doc,'p','ti-empty',tr('noData')));if(kind==='power')block.append(make(doc,'p','ti-zone-note',tr('ftpHint')));}
   else{
    const stack=make(doc,'div','ti-zone-stack');stack.setAttribute('aria-hidden','true');
    for(let i=0;i<z.bands.length;i++){const b=z.bands[i],bar=make(doc,'i');bar.style.width=Math.max(0,Math.min(100,b.percent))+'%';bar.style.background=zoneColors[i%zoneColors.length];stack.append(bar);}
    block.append(stack);
    const list=make(doc,'div','ti-zone-list');
    for(let i=0;i<z.bands.length;i++){
     const b=z.bands[i],row=make(doc,'div','ti-zone-row'),dot=make(doc,'i','ti-dot');dot.style.background=zoneColors[i%zoneColors.length];
     const name=make(doc,'span','ti-zone-name');name.append(make(doc,'b','',b.label),make(doc,'small','',zoneBounds(b,kind)));
     row.append(dot,name,make(doc,'span','ti-zone-time',duration(b.seconds)),make(doc,'span','ti-zone-percent',num(b.percent,1)+'%'));list.append(row);
    }block.append(list);
   }
   block.append(make(doc,'p','ti-zone-note',tr('measuredTime')+' '+duration(z.measuredSeconds)+' · '+tr('unknownTime')+' '+duration(z.unknownSeconds)));
   if(z.unknownSeconds>0||z.unloadedRideCount>0||z.unknownDurationRideCount>0)block.append(make(doc,'p','ti-zone-note',tr('zoneTimeNote')));
   if(z.unloadedRideCount>0)block.append(make(doc,'p','ti-zone-note',num(z.unloadedRideCount,0)+' '+tr('unloadedRides')));
   if(z.unknownDurationRideCount>0)block.append(make(doc,'p','ti-zone-note',num(z.unknownDurationRideCount,0)+' '+tr('unknownDuration')));
   if(z.estimated)block.append(make(doc,'p','ti-zone-note',tr('streamEstimate')));
   layout.append(block);
  }
  s.append(layout);return s;
 }
 function zoneHistorySection(model){
  const s=section(tr('zoneHistory'),tr('zoneHistoryHint'),'ti-zone-history'),history=model.zoneHistory;
  const controls=make(doc,'div','ti-balance-controls'),kind=make(doc,'fieldset','ti-fieldset'),segments=make(doc,'div','ti-segments');
  kind.append(make(doc,'legend','ti-field-label',tr('metric')));
  for(const key of ['power','heart']){
   const b=focusKey(btn(tr(key),'ti-segment',()=>change(()=>{state.zoneKind=key;},{cancel:false,key:'zone-'+key})),'zone-'+key);
   b.setAttribute('aria-pressed',String(state.zoneKind===key));segments.append(b);
  }
  kind.append(segments);controls.append(kind);
  const group=pickOptions(['auto','week','month'],state.zoneGrouping,v=>change(()=>{state.zoneGrouping=v;state.zoneDay='';},{cancel:false,key:'zone-group'}),'zone-group',{week:'weekGroup',month:'monthGroup'});
  controls.append(field(tr('grouping'),group));s.append(controls,make(doc,'p','ti-zone-note',tr('zoneBandHint')));
  const periods=history.periods;
  if(!periods.some(p=>p[state.zoneKind]?.measuredSeconds>0)){
   s.append(make(doc,'p','ti-empty',tr(state.zoneKind==='heart'&&!state.maxHeartRate?'hrHint':state.zoneKind==='power'?'ftpHint':'noMeasured')));return s;
  }
  const plot=make(doc,'div','ti-zone-history-plot'),nav=make(doc,'div','ti-table-nav'),detail=make(doc,'div','ti-zone-history-detail');s.append(plot,nav,detail);
  const names=['lowZone','middleZone','highZone'],colors=['#24846e','#d29a37','#b94d3b'];
  const legend=make(doc,'div','ti-legend');
  for(let i=0;i<4;i++){const item=make(doc,'span','ti-legend-item'),dot=make(doc,'i','ti-dot');dot.style.background=colors[i]||'#b9c9c0';item.append(dot,doc.createTextNode(tr(i<3?names[i]:'unknownTime')));legend.append(item);}
  s.append(legend);
  const pageSize=24,pages=Math.ceil(periods.length/pageSize);
  let selected=periods.findIndex(p=>p.start===state.zoneDay);if(selected<0)selected=periods.findLastIndex(p=>p[state.zoneKind]?.measuredSeconds>0);
  let page=Math.floor(selected/pageSize);
  function draw(){
   plot.replaceChildren();nav.replaceChildren();detail.replaceChildren();
   const axis=make(doc,'div','ti-zone-history-axis');for(const v of [100,75,50,25,0])axis.append(make(doc,'span','',v+'%'));
   const scroller=make(doc,'div','ti-zone-history-scroll'),columns=make(doc,'div','ti-zone-history-columns');
   for(let i=page*pageSize;i<Math.min(periods.length,(page+1)*pageSize);i++){
    const p=periods[i],z=p[state.zoneKind],total=z?(z.measuredSeconds+z.unknownSeconds):0;
    const b=btn('','ti-zone-history-column',()=>{selected=i;state.zoneDay=p.start;draw();});
    b.setAttribute('aria-pressed',String(i===selected));b.setAttribute('aria-label',date(p.start)+' – '+date(p.end)+' · '+(z?duration(z.measuredSeconds):tr('noMeasured')));
    const stack=make(doc,'span','ti-zone-history-stack');
    if(total>0&&z.measuredSeconds>0){for(let j=0;j<4;j++){
     const secs=j<3?z.seconds[j]:z.unknownSeconds,part=make(doc,'i');part.style.height=(100*secs/total)+'%';part.style.background=colors[j]||'#b9c9c0';stack.append(part);
    }}
    b.append(stack,make(doc,'span','ti-zone-history-label',shortDate(p.start)));columns.append(b);
   }
   scroller.append(columns);plot.append(axis,scroller);
   if(pages>1){const prev=btn(tr('previousPage'),'ti-secondary',()=>{page--;selected=page*pageSize;state.zoneDay=periods[selected].start;draw();});prev.disabled=page===0;
    const next=btn(tr('nextPage'),'ti-secondary',()=>{page++;selected=page*pageSize;state.zoneDay=periods[selected].start;draw();});next.disabled=page===pages-1;nav.append(prev,make(doc,'span','',page+1+' / '+pages),next);}
   const p=periods[selected],z=p?.[state.zoneKind];if(!p||!z){detail.append(make(doc,'p','ti-zone-note',tr('noMeasured')));return;}
   detail.append(make(doc,'strong','',date(p.start)+' – '+date(p.end)));
   if(!z.measuredSeconds){detail.append(make(doc,'p','ti-zone-note',tr('noMeasured')));return;}
   const stats=make(doc,'div','ti-stats');for(let i=0;i<3;i++)stats.append(stat(tr(names[i]),duration(z.seconds[i]),z.measuredSeconds?num(100*z.seconds[i]/z.measuredSeconds,1)+'%':'—'));
   stats.append(stat(tr('unknownTime'),duration(z.unknownSeconds)));detail.append(stats,make(doc,'p','ti-zone-note',num(z.rideCount,0)+' / '+num(p.rideCount,0)+' '+tr('zoneRides')+(z.estimated?' · '+tr('estimate'):'')));
  }
  draw();return s;
 }
 function profileSection(model){
  const s=section(tr('profile'),tr('profileHint')+' '+tr('all')+'.','ti-profile-section'),p=model.profile;
  const window=pickOptions([4,8,12,26,52],state.profileWeeks,v=>change(()=>{state.profileWeeks=Number(v);},{cancel:false,key:'profile-window'}),'profile-window',{'4':'last4','8':'last8','12':'last12','26':'last26','52':'last52'});
  s.append(field(tr('profileWindow'),window),make(doc,'p','ti-zone-note',date(p.recentStart)+' – '+date(p.recentEnd)));
  if(finite(p.activityCount)&&finite(p.selectedRideCount))s.append(make(doc,'p','ti-zone-note',num(p.activityCount,0)+' / '+num(p.selectedRideCount,0)+' '+tr('profileCoverage')));
  if(p.estimated)s.append(make(doc,'p','ti-zone-note',tr('profileEstimate')));
  chart(s,{points:p.points,series:[{key:'recent',label:tr('profileWindow'),color:COLORS.recent,dash:'6 4',layer:1,markerFill:'#fff'},{key:'all',label:tr('all'),color:COLORS.all}],
   xText:x=>duration(x.seconds),xShort:x=>x.seconds>=60?num(x.seconds/60,x.seconds%60?1:0)+'m':num(x.seconds,0)+'s',
   xNumber:x=>x.seconds,yText:v=>finite(v)?num(v,0)+' W':'—',yLabel:tr('power')+' (W)',xLabel:tr('duration'),
   actions:[{idKey:'recentRideId',label:'openRecentRide'},{idKey:'rideId',label:'openAllRide'}]});
  if(Array.isArray(p.categories)&&p.categories.length){
   const cards=make(doc,'div','ti-profile-cards');cards.append(make(doc,'h4','ti-profile-card-title',tr('profileCards')));
   for(const c of p.categories){
    const card=make(doc,'article','ti-profile-card'),head=make(doc,'div','ti-profile-card-head');
    head.append(make(doc,'b','',tr(c.id)),make(doc,'span','ti-profile-duration',duration(c.seconds)));card.append(head);
    const row=(label,value)=>{const r=make(doc,'div','ti-profile-card-row');r.append(make(doc,'span','',label),make(doc,'strong','',value));return r;};
    const watts=v=>finite(v)?num(v,0)+' W':'—';
    const ratio=finite(c.recent)&&finite(c.all)&&c.all>0?num(100*c.recent/c.all,1)+'%':'—';
    card.append(row(tr('recent'),watts(c.recent)),row(tr('all'),watts(c.all)),row(tr('ratio'),ratio));cards.append(card);
   }
   s.append(cards);
  }
  return s;
 }
 function updateProgress(){
  if(!progressNode)return;
  progressNode.replaceChildren();
  const {phase,completed,total,failed,retryAt}=loadState;
  if(phase==='idle')return;
  const message=make(doc,'span','ti-load-message',tr(phase==='loading'?'loading':phase==='ready'?'done':phase==='cancelled'?'cancelled':phase==='limited'?'limited':phase==='auth'?'auth':phase==='partial'?'partial':'failed'));
  if(finite(completed)&&finite(total))message.append(doc.createTextNode(' · '+num(completed,0)+' / '+num(total,0)+' '+tr('rides')));
  if(finite(failed)&&failed>0)message.append(doc.createTextNode(' · '+num(failed,0)+' '+tr('missingRides')));
  if(retryAt){const d=new Date(retryAt);if(Number.isFinite(+d))message.append(doc.createTextNode(' · '+new Intl.DateTimeFormat(lang(),{dateStyle:'short',timeStyle:'short'}).format(d)));}
  progressNode.append(message);
  if(phase==='loading'&&finite(total)&&total>0){
   const p=make(doc,'progress','ti-progress-meter');p.max=total;p.value=Math.min(total,completed||0);p.setAttribute('aria-label',tr('loading'));progressNode.append(p);
  }
 }
 function detailPanel(){
  const p=make(doc,'section','ti-detail-panel'),copy=make(doc,'div','ti-detail-copy');
  copy.append(make(doc,'h3','ti-detail-title',tr('detailTitle')),make(doc,'p','ti-description',tr('detailHint')));
  const action=make(doc,'div','ti-detail-actions'),loading=loadState.phase==='loading';
  if(loading)action.append(focusKey(btn(tr('cancel'),'ti-secondary',()=>{disableAuto();stopRequest('cancelled');render('load');}),'cancel-load'));
  else {
   if(loadState.phase!=='ready'||!autoAllowed){
    const b=focusKey(btn(tr('loadDetails'),'ti-action',()=>void startLoading()),'load');
    b.disabled=typeof loadDetails!=='function'||!lastModel||!selectedTypes(lastData).length||!!(loadState.retryAt&&new Date(loadState.retryAt)>new Date());
    action.append(b);
   }
   if(autoAllowed&&!autoPaused)action.append(btn(tr('cancel'),'ti-secondary',()=>{disableAuto();render('load');}));
  }
  progressNode=focusKey(make(doc,'div','ti-load-status'),'load-status');progressNode.tabIndex=-1;progressNode.setAttribute('role','status');progressNode.setAttribute('aria-live','polite');
  p.append(copy,action,progressNode);updateProgress();return p;
 }
 function disableAuto(){autoPaused=true;autoAllowed=false;setAutoLoad?.(false);}
 function detailStart(range){
  const warmup=shiftDay(range.start,-84);
  const earliest=(lastData?.rows||[]).reduce((a,r)=>dayValid(r?.day)&&(!a||r.day<a)?r.day:a,null);
  return earliest&&earliest>warmup?(earliest<range.start?earliest:range.start):warmup;
 }
 function scheduleAuto(){
  const types=lastData?selectedTypes(lastData):[],range=lastModel?.range;
  const key=JSON.stringify([owner,range?.start,range?.end,types]);
  if(key===autoKey)return;
  autoCheck?.abort();autoCheck=null;autoKey=key;autoAllowed=false;autoPaused=false;
  if(!owner||!range||!types.length||typeof canAutoLoad!=='function'||typeof loadDetails!=='function')return;
  const ctl=autoCheck=new AbortController(),uid=owner;
  void Promise.resolve().then(()=>canAutoLoad({startDay:detailStart(range),endDay:range.end,types,signal:ctl.signal})).then(enabled=>{
   if(destroyed||ctl.signal.aborted||owner!==uid||safeOwner()!==uid||autoKey!==key||autoPaused)return;
   autoAllowed=enabled===true;if(autoAllowed)void startLoading({automatic:true});
  }).catch(()=>{}).finally(()=>{if(autoCheck===ctl)autoCheck=null;});
 }
 async function startLoading({automatic=false}={}){
  if(destroyed||request||typeof loadDetails!=='function'||!lastModel||!owner||safeOwner()!==owner)return;
  if(automatic&&autoPaused)return;
  autoAllowed=true;autoPaused=false;if(!automatic)setAutoLoad?.(true);
  const uid=owner,range=lastModel.range,types=selectedTypes(lastData),ctl=new AbortController(),seq=++requestNo;
  request=ctl;loadState={phase:'loading',completed:0,total:0};render('cancel-load');
  const active=()=>!destroyed&&requestNo===seq&&owner===uid&&safeOwner()===uid&&!ctl.signal.aborted;
  let previous=-1,firstBatch=true;
  try{
   while(active()){
    const result=await loadDetails({startDay:detailStart(range),endDay:range.end,types,signal:ctl.signal,...(firstBatch&&!automatic?{retryFailed:true}:{}),onProgress:p=>{
     if(!active()||!p)return;loadState={...loadState,...p,phase:'loading'};updateProgress();
    }});
    firstBatch=false;
    if(!active())return;
    for(const a of result?.activities||[])if(a?.id!=null&&dayValid(a.day)&&a.activity)loaded.set(String(a.id),a);
    const completed=finite(result?.completed)?result.completed:loadState.completed,total=finite(result?.total)?result.total:loadState.total;
    loadState={...loadState,...result,completed,total,phase:'loading'};delete loadState.activities;
    if(result?.rateLimited){loadState.phase='limited';break;}
    if(result?.authRequired){loadState.phase='auth';disableAuto();break;}
    if(finite(completed)&&finite(total)&&completed>=total){loadState.phase='ready';break;}
    if(!finite(completed)||completed<=previous){loadState.phase='partial';break;}
    previous=completed;updateProgress();
   }
  }catch(e){if(active())loadState={...loadState,phase:'failed'};}
  finally{
   if(request===ctl){request=null;
    if(!destroyed&&safeOwner()===uid&&requestNo===seq){
     const retry=+new Date(loadState.retryAt||0);
     if(loadState.phase==='limited'&&retry>Date.now()){
      if(retryTimer!==null)clearTimeout(retryTimer);
      retryTimer=setTimeout(()=>{retryTimer=null;if(!destroyed&&owner===safeOwner()){render();if(autoAllowed&&!autoPaused)void startLoading({automatic:true});}},Math.min(retry-Date.now()+100,2147483647));
     }
     render('load');
    }
   }
  }
 }
 function render(focus=null){
  if(destroyed)return;
  const uid=safeOwner();
  if(uid!==owner){stopRequest();autoCheck?.abort();autoCheck=null;autoKey='';autoAllowed=false;autoPaused=false;owner=uid;loaded.clear();lastData=null;lastModel=null;lastScope='';state=null;}
  clearObservers();progressNode=null;root.replaceChildren();
  if(!uid){root.append(make(doc,'p','ti-empty',tr('account')));return;}
  let data;
  try{data=getData();}catch{root.append(make(doc,'p','ti-empty',tr('failed')));return;}
  if(!data||!dayValid(data.asOfDay)){root.append(make(doc,'p','ti-empty',tr('noData')));return;}
  const scopeKey=JSON.stringify([data.scope?.start,data.scope?.end,data.asOfDay,data.types]);
  if(lastScope&&lastScope!==scopeKey)stopRequest();
  lastScope=scopeKey;lastData=data;
  if(!state){
   state=defaultState();
   if(initialState&&useInitialState&&uid===initialOwner){
    if(RANGES.includes(initialState.range))state.range=initialState.range;
    if(METRICS.includes(initialState.metric))state.metric=initialState.metric;
    if(Array.isArray(initialState.types))state.types=TYPES.filter(t=>initialState.types.includes(t));
    if(typeof initialState.compare==='boolean')state.compare=initialState.compare;
    if(LOAD_MODES.includes(initialState.loadMode))state.loadMode=initialState.loadMode;
    if(['percent','points'].includes(initialState.formUnit))state.formUnit=initialState.formUnit;
    if(typeof initialState.showDailyLoad==='boolean')state.showDailyLoad=initialState.showDailyLoad;
    if(dayValid(initialState.balanceDay))state.balanceDay=initialState.balanceDay;
    if([4,8,12,26,52].includes(initialState.profileWeeks))state.profileWeeks=initialState.profileWeeks;
    if(['power','heart'].includes(initialState.zoneKind))state.zoneKind=initialState.zoneKind;
    if(['auto','week','month'].includes(initialState.zoneGrouping))state.zoneGrouping=initialState.zoneGrouping;
    if(dayValid(initialState.zoneDay))state.zoneDay=initialState.zoneDay;
    if(typeof initialState.month==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(initialState.month))state.month=initialState.month;
    if(METRICS.includes(initialState.monthMetric))state.monthMetric=initialState.monthMetric;
    if(Number.isInteger(initialState.maxHeartRate)&&initialState.maxHeartRate>=80&&initialState.maxHeartRate<=240)state.maxHeartRate=initialState.maxHeartRate;
    if(dayValid(initialState.customStart))state.customStart=initialState.customStart;
    if(dayValid(initialState.customEnd))state.customEnd=initialState.customEnd;
   }
   useInitialState=false;
  }
  if(!scopeBounds(data)&&state.range==='all')state.range='12w';
  if(monthlyOnly){
   const scope=scopeBounds(data)?data.scope:{start:data.asOfDay.slice(0,4)+'-01-01',end:shiftDay(data.asOfDay,1)};
   root.append(monthlySection(data,scope));return;
  }
  let model;
  try{model=modelFor(data);}catch{
   root.append(make(doc,'p','ti-empty',tr('invalid')));return;
  }
  lastModel=model;scheduleAuto();root.append(hero(model),toolbar(data));
  if(data.archiveComplete===false)root.append(make(doc,'p','ti-warning',tr('incomplete')));
  if(data.ftpUnavailable)root.append(make(doc,'p','ti-warning',tr('ftpHint')));
  if(!selectedTypes(data).length){root.append(make(doc,'p','ti-empty',tr('chooseType')));return;}
  root.append(progressSection(model),detailPanel());
  root.append(balanceSection(model),loadSection(model),zoneSection(model),zoneHistorySection(model),profileSection(model),monthlySection(data,{start:model.range.start,end:shiftDay(model.range.end,1)}));
  if(focus){let target=root.querySelector('[data-ti-focus="'+focus+'"]');if(target?.disabled&&focus==='load')target=progressNode;if(target&&!target.disabled)target.focus({preventScroll:true});}
 }
 render();
 return {refresh:()=>render(),getState:()=>state?{...state,types:[...state.types]}:null,destroy:()=>{if(destroyed)return;destroyed=true;autoCheck?.abort();stopRequest();clearObservers();loaded.clear();lastData=null;lastModel=null;root.remove();}};
}
