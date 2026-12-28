import {decodeStravaPolyline} from './strava-map-geometry.mjs?v=2';
import {mountStravaWorldMap,ensureStravaMapStyles} from './strava-world-map.mjs?v=2';
import {redirectToStrava,stravaRouteId} from './strava-saved-routes-client.mjs';
import {mountOutdoorRoutingPanel} from './outdoor-routing-panel.mjs?v=2';

const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const format=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:1}).format(n);
function mountSavedRoutesView(host,{savedRoutes,getOwner,ownerId}){
  ensureStravaMapStyles();
  const root=el('section','swm-root swm-planner'),header=el('header','swm-head');
  header.append(el('h1','','Routeplanner'),el('p','','Kies een opgeslagen Strava-route, bekijk de lijn en plan je rijtijd.'));
  const layout=el('div','swm-layout'),mapHost=el('div','swm-host'),side=el('aside','swm-side swm-planner-side');
  const select=el('select'),speed=el('input');speed.type='number';speed.min='1';speed.max='100';speed.step='1';speed.value='25';
  const reverse=el('input');reverse.type='checkbox';
  const label=(title,input)=>{const n=el('label');n.append(el('span','',title),input);return n;};
  const revLabel=el('label','swm-toggle');revLabel.append(reverse,el('span','','Omgekeerde richting'));
  const details=el('div','swm-plan-details'),status=el('p','swm-status'),actions=el('div','swm-actions');status.setAttribute('role','status');
  const linkInput=el('input');linkInput.type='url';linkInput.placeholder='https://www.strava.com/routes/…';
  const add=el('button','','Link toevoegen');add.type='button';
  side.append(label('Opgeslagen route',select),label('Gemiddelde snelheid (km/u)',speed),revLabel,details,status,actions,
    label('Strava-routelink',linkInput),add);
  layout.append(mapHost,side);root.append(header,layout);host.replaceChildren(root);
  let map=null,closed=false,id='',route=null,sequence=0,message='';
  const alive=()=>!closed&&getOwner()===ownerId;
  const button=(title,fn)=>{const b=el('button','',title);b.type='button';b.onclick=async()=>{
    b.disabled=true;try{await fn();}catch(e){if(alive()){message=e.message||'Actie mislukt.';render(savedRoutes.snapshot());}}finally{b.disabled=false;}};return b;};
  function draw(fit=false){
    if(!alive())return;
    const points=decodeStravaPolyline(route?.polyline);if(reverse.checked)points.reverse();
    if(map)map.setRoutes(points.length?[{points,active:true,markEnds:true}]:[],{fit});
    details.replaceChildren();if(!route)return;
    const km=Number.isFinite(route.distanceMeters)?route.distanceMeters/1000:null,v=Number(speed.value);
    const minutes=km!==null&&v>=1&&v<=100?Math.round(km/v*60):null;
    const duration=minutes===null?'Onbekend':Math.floor(minutes/60)+' u '+String(minutes%60).padStart(2,'0')+' min';
    for(const [name,value] of [['Afstand',km===null?'Onbekend':format(km)+' km'],['Rijtijd',duration],
      ['Stijging',!reverse.checked&&Number.isFinite(route.elevationMeters)?format(route.elevationMeters)+' m':'Onbekend']]){
      const row=el('div');row.append(el('span','',name),el('strong','',value));details.append(row);
    }
    if(!points.length)status.textContent='Voor deze route is geen kaartlijn beschikbaar.';
  }
  async function choose(next){
    id=next;route=null;message='';const seq=++sequence;draw();
    if(!id)return;
    try{const r=await savedRoutes.getRoute(id);if(!alive()||seq!==sequence)return;route=r;render(savedRoutes.snapshot());draw(true);}
    catch(e){if(alive()&&seq===sequence){message='De route kon niet worden geladen.';render(savedRoutes.snapshot());}}
  }
  function render(s){
    if(!alive())return;
    select.replaceChildren();const blank=el('option','','Kies een route');blank.value='';select.append(blank);
    for(const r of s.routes){const o=el('option','',r.name);o.value=r.id;select.append(o);}
    select.value=id;select.disabled=!s.routes.length;status.textContent=message||(s.phase==='loading'?'Routes laden…':s.message||'');
    actions.replaceChildren();if(s.phase==='scope')actions.append(button('Toegang tot privé-routes geven',async()=>redirectToStrava(await savedRoutes.authorize())));
    else if(s.hasMore&&s.phase!=='loading')actions.append(button(s.phase==='error'?'Opnieuw proberen':'Meer routes laden',()=>savedRoutes.loadMore()));
  }
  select.onchange=()=>void choose(select.value);reverse.onchange=()=>draw(false);speed.oninput=()=>draw(false);
  add.onclick=async()=>{const next=stravaRouteId(linkInput.value);if(!next){message='Vul een geldige Strava-routelink in.';render(savedRoutes.snapshot());return;}
    add.disabled=true;try{await choose(next);if(route)linkInput.value='';}finally{add.disabled=false;}};
  const off=savedRoutes.subscribe(render);void savedRoutes.ensure();
  void mountStravaWorldMap(mapHost,{preferCanvas:false}).then(m=>{if(!alive()){m.destroy();return;}map=m;draw(true);}).catch(()=>{if(alive())mapHost.textContent='De kaart kon niet worden geladen.';});
  return {destroy(){closed=true;sequence++;off();map?.destroy();root.remove();}};
}

export function mountSavedRoutePlanner(host,options){
  ensureStravaMapStyles();
  const root=el('section','swm-root'),nav=el('nav','swm-actions'),body=el('div');
  nav.setAttribute('aria-label','Routeplanner');
  const newRoute=el('button','','Nieuwe fietsroute'),saved=el('button','','Opgeslagen Strava-routes');
  newRoute.type=saved.type='button';nav.append(newRoute,saved);root.append(nav,body);host.replaceChildren(root);
  let view=null,mode='',closed=false;
  function show(next){
    if(closed||options.getOwner()!==options.ownerId||mode===next)return;
    mode=next;view?.destroy();view=null;body.replaceChildren();
    newRoute.setAttribute('aria-pressed',String(next==='new'));saved.setAttribute('aria-pressed',String(next==='saved'));
    view=next==='new'?mountOutdoorRoutingPanel(body,options):mountSavedRoutesView(body,options);
  }
  newRoute.onclick=()=>show('new');saved.onclick=()=>show('saved');show('new');
  return {destroy(){closed=true;view?.destroy();root.remove();}};
}
