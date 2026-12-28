import {mountStravaWorldMap,ensureStravaMapStyles} from './strava-world-map.mjs?v=2';
import {decodeStravaPolyline} from './strava-map-geometry.mjs?v=2';
import {routeGpx} from './outdoor-routing-model.mjs';
import {estimateUnseenFraction} from './outdoor-route-overlap.mjs';

const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const fmt=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:1}).format(n);
const duration=n=>Math.floor(n/60)+' u '+String(n%60).padStart(2,'0')+' min';
const select=(items,value)=>{const s=el('select');for(const [v,t] of items){const o=el('option','',t);o.value=v;s.append(o);}s.value=value;return s;};
const label=(title,input)=>{const n=el('label');n.append(el('span','',title),input);return n;};
const button=(title)=>{const b=el('button','',title);b.type='button';return b;};
function loadedHistory(rides){
 const history=[];let count=0;
 for(const ride of rides){
  const points=decodeStravaPolyline(ride.polyline);count+=points.length;
  if(count>1500000)return null;
  if(points.length>1)history.push(points.map(([lat,lon])=>[lon,lat]));
 }
 return history;
}

/** Points are chosen on the map. Only an explicit calculation sends them to the server. */
export function mountOutdoorRoutingPanel(host,{ownerId,getOwner,request,getKnownRides=()=>[]}){
 ensureStravaMapStyles();
 const root=el('section','swm-root swm-planner'),head=el('header','swm-head');
 head.append(el('h1','','Nieuwe fietsroute'),el('p','','Kies punten op de kaart en bereken een route over fietsbare wegen.'));
 const layout=el('div','swm-layout'),mapColumn=el('div','swm-planner-map-column'),mapHost=el('div','swm-host'),side=el('aside','swm-side swm-planner-side');
 const guide=el('div','swm-map-guide'),guideTitle=el('strong'),guideText=el('span');
 guide.setAttribute('aria-live','polite');guide.append(guideTitle,guideText);mapColumn.append(guide,mapHost);
 const mode=select([['loop','Rondrit'],['via','Van A naar B / via punten']],'loop');
 const profile=select([['road','Racefiets'],['regular','Tourfiets'],['gravel','Gravel / MTB']],'road');
 const wind=select([['headwind_first','Eerst tegenwind'],['tailwind_first','Eerst meewind'],['crosswind','Zo veel mogelijk zijwind'],['any','Geen voorkeur']],'headwind_first');
 const km=el('input');km.type='number';km.min='5';km.max='200';km.step='1';km.value='50';
 const speed=el('input');speed.type='number';speed.min='15';speed.max='45';speed.step='1';speed.value='25';
 const ferries=el('input');ferries.type='checkbox';ferries.checked=true;
 const prefer=el('input');prefer.type='checkbox';prefer.checked=true;
 const toggle=(input,title)=>{const n=el('label','swm-toggle');n.append(input,el('span','',title));return n;};
 const loopFields=el('div','swm-side-body');loopFields.append(label('Gewenste afstand (km)',km),label('Windrichting',wind));
 const pointsText=el('p','swm-muted'),undo=button('Laatste punt wissen'),calculate=button('Bereken fietsroute');
 calculate.className='swm-calculate';
 const status=el('p','swm-status');status.setAttribute('role','status');
 const results=el('div','swm-side-body'),privacy=el('p','swm-muted','Berekenen stuurt de gekozen en afgeleide routepunten naar OpenRouteService of BRouter. Bij windvoorkeur gaat de startlocatie ook naar Open-Meteo. Je ritgeschiedenis blijft op je apparaat.');
 const historyInfo=el('p','swm-muted'),preferLabel=toggle(prefer,'Nieuwe wegen eerst');
 side.append(label('Routetype',mode),label('Fietsprofiel',profile),loopFields,label('Gemiddelde snelheid (km/u)',speed),
  toggle(ferries,'Veren vermijden'),pointsText,undo,preferLabel,historyInfo,privacy,calculate,status,results);
 layout.append(mapColumn,side);root.append(head,layout);host.replaceChildren(root);
 let map=null,mapFailed=false,closed=false,points=[],routes=[],chosen=0,controller=null,sequence=0;
 const alive=()=>!closed&&getOwner()===ownerId;
 function update(){
  const loop=mode.value==='loop';loopFields.hidden=!loop;
  guideTitle.textContent=mapFailed?'Kaart niet beschikbaar':!map?'Kaart laden':loop?(points.length?'Startpunt gekozen':'Kies je startpunt'):
   points.length<2?(points.length?'Kies je eindpunt':'Kies je startpunt'):'Routepunten gekozen';
  guideText.textContent=mapFailed?'Ververs de pagina om het opnieuw te proberen.':!map?'Even wachten tot de kaart beschikbaar is.':loop?
   (points.length?'Je kunt nu de fietsroute berekenen. Klik opnieuw om het startpunt te verplaatsen.':'Zoom in op de gewenste straat en klik of tik op de kaart.'):
   (points.length<2?'Klik of tik op de kaart om het volgende punt te kiezen.':'Bereken de route of voeg extra tussenpunten toe.');
  pointsText.textContent=loop?(points.length?'Startpunt gekozen. Klik op de kaart om het te wijzigen.':'Klik op de kaart om het startpunt te kiezen.'):
   'Klik achtereenvolgens op start, eventuele tussenpunten en eindpunt. '+points.length+'/8 punten.';
  undo.disabled=!points.length;
  calculate.disabled=!!controller||!map||points.length<(loop?1:2);
  const available=!!getKnownRides().length;preferLabel.hidden=!available||!loop;
  historyInfo.hidden=!loop;
  historyInfo.textContent=available?'Vergelijking met geladen Strava-ritlijnen is een schatting.':'Laad je Strava-rittenkaart om onbekende wegen te kunnen vergelijken.';
  map?.setWaypoints(points);
 }
 function reset(){
  sequence++;controller?.abort();controller=null;routes=[];chosen=0;results.replaceChildren();status.textContent='';
  map?.setRoutes([]);update();
 }
 function draw(fit=false){
  if(!alive()||!map)return;
  const route=routes[chosen];
  map.setRoutes(route?[{points:route.coordinates.map(([lon,lat])=>[lat,lon]),active:true,markEnds:true}]:[],{fit});
  results.replaceChildren();
  routes.forEach((r,i)=>{
   const card=el('div','swm-plan-details'),pick=button('Route '+(i+1)+(i===chosen?' · geselecteerd':''));
   pick.setAttribute('aria-pressed',String(i===chosen));pick.onclick=()=>{chosen=i;draw(true);};
   card.append(pick);
   for(const [name,value] of [['Afstand',fmt(r.distanceKm)+' km'],['Rijtijd',duration(r.durationMinutes)],
    ['Stijging',r.ascentM===null?'Onbekend':fmt(r.ascentM)+' m'],
    ...(r.retracedMeters>0?[['Heen en terug over dezelfde weg',fmt(r.retracedMeters)+' m']]:[]),
    ...(r.unseen==null?[]:[['Niet nabij geladen ritlijnen',r.unseen+'%']])]){
    const row=el('div');row.append(el('span','',name),el('strong','',value));card.append(row);
   }
   if(i===chosen){
    const download=button('Download GPX');download.onclick=()=>{
     const url=URL.createObjectURL(new Blob([routeGpx(r)],{type:'application/gpx+xml'}));
     const a=el('a');a.href=url;a.download='vride-route-'+(i+1)+'.gpx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    };card.append(download);
   }
   results.append(card);
  });
  if(routes.length)results.append(el('p','swm-muted','Controleer de route op actuele afsluitingen en toegankelijkheid. Hoogte en rijtijd zijn schattingen.'));
 }
 mode.onchange=()=>{points=[];reset();};
 for(const field of [profile,wind,km,speed,ferries,prefer])field.onchange=reset;
 undo.onclick=()=>{points.pop();reset();};
 calculate.onclick=async()=>{
  if(!alive()||controller)return;
  if(mode.value==='loop'&&!km.reportValidity()||!speed.reportValidity())return;
  const loop=mode.value==='loop',payload={mode:mode.value,points:points.map(p=>p.slice()),profile:profile.value,
   avoidFerries:ferries.checked,speedKmh:Number(speed.value),sendToRouter:true,
   ...(loop?{targetKm:Number(km.value),wind:wind.value}:{})};
  const id=++sequence,abort=new AbortController();controller=abort;status.textContent='Fietsroute berekenen…';update();
  try{
   const response=await request('/api/outdoor-route',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload),signal:abort.signal});
   let data;try{data=await response.json();}catch{throw Error('De routebron is niet bereikbaar. Probeer het later opnieuw.');}
   if(!alive()||id!==sequence)return;
   if(!response.ok||!Array.isArray(data.routes)||!data.routes.length)throw Error(data.error||'Geen route gevonden.');
   routes=data.routes;
   let overlapWarning='';
   if(loop&&prefer.checked){
    try{
     const history=loadedHistory(getKnownRides());
     if(history===null)overlapWarning='De ritgeschiedenis is te groot voor een betrouwbare vergelijking.';
     else if(history.length){
      for(const r of routes)r.unseen=estimateUnseenFraction(r.coordinates,history);
      if(routes.some(r=>r.unseen===null))overlapWarning='De ritgeschiedenis kon niet volledig worden vergeleken.';
      const score=r=>(r.unseen??-1)-Math.min(35,(r.retracedMeters||0)/50+(r.retracedMeters?3:0));
      routes.sort((a,b)=>score(b)-score(a));
     }
    }catch{overlapWarning='De ritgeschiedenis kon niet worden vergeleken.';}
   }
   chosen=0;status.textContent=[data.source+' · '+routes.length+' route'+(routes.length===1?'':'s')+'.',data.warning,overlapWarning].filter(Boolean).join(' ');
   draw(true);
  }catch(e){if(alive()&&id===sequence&&!abort.signal.aborted)status.textContent=e.message||'Routebron niet bereikbaar.';}
  finally{if(alive()&&id===sequence){controller=null;update();}}
 };
 update();
 // SVG avoids a pending Leaflet canvas redraw after switching planner views.
 void mountStravaWorldMap(mapHost,{preferCanvas:false}).then(m=>{
  if(!alive()){m.destroy();return;}map=m;
  map.setPointPicker(([lon,lat])=>{
   if(!alive()||Math.abs(lat)>85)return;
   lon=((lon+540)%360)-180;
   if(mode.value==='loop')points=[[lon,lat]];
   else if(points.length<8)points.push([lon,lat]);
   else {status.textContent='Maximaal acht kaartpunten. Wis het laatste punt om te wijzigen.';return;}
   reset();
  });update();
 }).catch(()=>{if(alive()){mapFailed=true;mapHost.textContent='De kaart kon niet worden geladen.';update();}});
 return {destroy(){closed=true;sequence++;controller?.abort();map?.destroy();root.remove();}};
}
