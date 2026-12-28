import {buildStravaMapLayers,decodeStravaPolyline} from './strava-map-geometry.mjs?v=2';
import {mountStravaWorldMap,ensureStravaMapStyles} from './strava-world-map.mjs';
import {redirectToStrava,stravaRouteId} from './strava-saved-routes-client.mjs';

const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const option=(value,text)=>{const n=el('option','',text);n.value=value;return n;};
const number=n=>new Intl.NumberFormat('nl-NL').format(n);

export function mountStravaRideMap(host,{ownerId,getOwner,feed,savedRoutes,connect,checkStatus}){
  ensureStravaMapStyles();
  const root=el('section','swm-root'),head=el('header','swm-head');head.append(el('h1','','Strava-rittenkaart'));
  const status=el('p','swm-status'),actions=el('div','swm-actions');status.setAttribute('role','status');
  const filters=el('div','swm-filters'),year=el('select'),search=el('input'),ride=el('select');
  search.type='search';search.placeholder='Zoek een rit';
  for(const [label,input] of [['Jaar',year],['Zoek rit',search],['Gereden rit uitlichten',ride]]){
    const wrap=el('label');wrap.append(el('span','',label),input);filters.append(wrap);
  }
  const layout=el('div','swm-layout'),mapColumn=el('div','swm-map-column'),mapHost=el('div','swm-host');
  const legend=el('div','swm-legend');legend.append(el('span','','Weinig ritten'),el('i','swm-gradient'),el('span','','Veel ritten'));
  mapColumn.append(mapHost,legend);
  const side=el('aside','swm-side'),toggle=el('input');toggle.type='checkbox';
  const toggleLabel=el('label','swm-toggle');toggleLabel.append(toggle,el('strong','','Opgeslagen Strava-routes'));
  const sideBody=el('div','swm-side-body'),routeSelect=el('select'),routeStatus=el('p','swm-status'),routeActions=el('div','swm-actions');
  const linkInput=el('input');linkInput.type='url';linkInput.placeholder='https://www.strava.com/routes/…';
  const linkLabel=el('label');linkLabel.append(el('span','','Opgeslagen favoriet via Strava-link'),linkInput);
  const add=el('button','','Link toevoegen');add.type='button';
  const linkRow=el('div','swm-link-row');linkRow.append(linkLabel,add);
  const selectLabel=el('label');selectLabel.append(el('span','','Route op kaart'),routeSelect);
  sideBody.append(selectLabel,routeStatus,routeActions,linkRow);side.append(toggleLabel,sideBody);
  layout.append(mapColumn,side);root.append(head,status,actions,filters,layout);host.replaceChildren(root);
  let closed=false,map=null,latest=null,selected='',selectedRoute='',selectedYear='',cache=new Map(),routeCache=new Map();
  let drawTimer=null,viewReady=false,pendingFocus=false,routeMessage='',routeRequest=0;
  const alive=()=>!closed&&getOwner()===ownerId;
  function button(label,fn){const b=el('button','',label);b.type='button';b.onclick=async()=>{
    if(!alive())return;b.disabled=true;try{await fn();}catch(e){if(alive())routeMessage=e.message||'Actie mislukt.';}
    finally{if(alive()){b.disabled=false;renderSaved(savedRoutes.snapshot());}}};return b;}
  function matching(){const q=search.value.trim().toLocaleLowerCase('nl-NL');
    return (latest?.rides||[]).filter(r=>(!selectedYear||r.startedAt.slice(0,4)===selectedYear)&&
      (!q||r.name.toLocaleLowerCase('nl-NL').includes(q))).sort((a,b)=>b.startedAt.localeCompare(a.startedAt));}
  function selectors(){
    const years=[...new Set((latest?.rides||[]).map(r=>r.startedAt.slice(0,4)))].sort().reverse();
    if(selectedYear&&!years.includes(selectedYear))selectedYear='';
    year.replaceChildren(option('','Alle jaren'),...years.map(y=>option(y,y)));year.value=selectedYear;
    const rows=matching();if(selected&&!rows.some(r=>r.id===selected))selected='';
    ride.replaceChildren(option('','Geen rit uitlichten'),...rows.map(r=>option(r.id,r.startedAt.slice(0,10)+' · '+r.name)));ride.value=selected;
    for(const input of [year,search,ride])input.disabled=!(latest?.rides?.length);
  }
  function lines(){
    const result=[];
    if(selected){const r=latest?.rides?.find(x=>x.id===selected);if(r)result.push({points:decodeStravaPolyline(r.polyline),active:true,markEnds:true});}
    if(toggle.checked)for(const r of savedRoutes.snapshot().routes){
      if(selectedRoute&&r.id!==selectedRoute)continue;
      if(!routeCache.has(r.id))routeCache.set(r.id,{line:r.polyline,points:decodeStravaPolyline(r.polyline)});
      const cached=routeCache.get(r.id);if(cached.line!==r.polyline){cached.line=r.polyline;cached.points=decodeStravaPolyline(r.polyline);}
      result.push({points:cached.points,active:!!selectedRoute,markEnds:!!selectedRoute});
    }
    return result;
  }
  function drawLines(fit=false){if(map&&alive())map.setRoutes(lines(),{fit});}
  function drawHeat(fit=false){
    if(!alive()||!map||!latest)return;
    const layers=buildStravaMapLayers(matching(),{selectedId:selected,cache});cache=layers.cache;
    const ids=new Set(latest.rides.map(r=>r.id));for(const id of cache.keys())if(!ids.has(id))cache.delete(id);
    map.setHeat(layers.heatCells,{fit:fit||!viewReady});if(layers.usable)viewReady=true;
    drawLines();
    legend.hidden=!layers.usable;
  }
  function queueDraw(fit=false){pendingFocus ||= fit;clearTimeout(drawTimer);drawTimer=setTimeout(()=>{
    drawTimer=null;const shouldFit=pendingFocus;pendingFocus=false;drawHeat(shouldFit);},latest?.phase==='loading'?1200:0);}
  function renderSaved(s){
    if(!alive())return;
    sideBody.hidden=!toggle.checked;routeSelect.disabled=s.phase==='loading';
    routeSelect.replaceChildren(option('','Alle geladen routes'),...s.routes.map(r=>option(r.id,r.name)));
    if(selectedRoute&&!s.routes.some(r=>r.id===selectedRoute))selectedRoute='';routeSelect.value=selectedRoute;
    routeStatus.textContent=routeMessage||(s.phase==='loading'?'Opgeslagen routes laden…':s.message||
      (s.phase==='ready'?number(s.routes.length)+' routes geladen.':''));
    routeActions.replaceChildren();
    if(s.phase==='scope')routeActions.append(button('Toegang tot privé-routes geven',async()=>redirectToStrava(await savedRoutes.authorize())));
    else if(s.hasMore&&s.phase!=='loading')routeActions.append(button(s.phase==='error'?'Opnieuw proberen':'Meer routes laden',()=>savedRoutes.loadMore()));
    add.disabled=s.phase==='scope'||s.phase==='loading';drawLines();
  }
  toggle.onchange=()=>{routeMessage='';selectedRoute='';renderSaved(savedRoutes.snapshot());
    if(toggle.checked){void savedRoutes.ensure();drawLines(true);}else drawLines();};
  routeSelect.onchange=async()=>{
    selectedRoute=routeSelect.value;routeMessage='';const id=selectedRoute,seq=++routeRequest;
    if(id){try{await savedRoutes.getRoute(id);}catch{if(alive()&&seq===routeRequest)routeMessage='De routevorm kon niet worden geladen.';}}
    if(!alive()||seq!==routeRequest)return;renderSaved(savedRoutes.snapshot());drawLines(true);
  };
  add.onclick=async()=>{const id=stravaRouteId(linkInput.value);if(!id){routeMessage='Vul een geldige Strava-routelink in.';renderSaved(savedRoutes.snapshot());return;}
    add.disabled=true;try{await savedRoutes.getRoute(id);if(!alive())return;selectedRoute=id;linkInput.value='';routeMessage='';drawLines(true);}
    catch(e){if(alive())routeMessage=e.message==='route_scope_required'?'Geef eerst toegang tot privé-routes.':'Deze route is niet beschikbaar of niet opgeslagen als favoriet.';}
    finally{if(alive()){add.disabled=false;renderSaved(savedRoutes.snapshot());drawLines(true);}}};
  year.onchange=()=>{selectedYear=year.value;selected='';selectors();queueDraw(true);};
  search.oninput=()=>{selectors();queueDraw(true);};
  ride.onchange=()=>{selected=ride.value;drawLines(true);};
  function render(s){
    if(!alive())return;const revision=latest?.revision;latest=s;selectors();actions.replaceChildren();
    if(s.phase==='checking')status.textContent='Strava-koppeling controleren.';
    else if(s.phase==='connect'||s.phase==='consent'){
      status.textContent='Koppel Strava om je eigen buitenritten te tonen.';
      actions.append(button(s.phase==='connect'?'Koppel Strava':'Activeer Strava-kaart',s.phase==='connect'?connect:()=>feed.setEnabled(true)));
    }else if(s.phase==='unavailable'){
      status.textContent='Strava-koppeling is hier niet beschikbaar.';if(checkStatus)actions.append(button('Controleer koppeling',checkStatus));
    }else{
      status.textContent=(s.phase==='loading'?'Ritten laden':s.phase==='waiting'?'Strava-aanvraag gepauzeerd':s.phase==='error'||s.phase==='access'?'Bijwerken mislukt':'Ritten beschikbaar')+
        ' · '+number(s.loaded);
      if(s.phase==='error')actions.append(button('Opnieuw proberen',()=>feed.refresh()));
      if(s.phase==='idle'&&s.enabled)actions.append(button('Kaart laden',()=>feed.refresh()));
      if(s.phase==='access')actions.append(button('Koppel Strava opnieuw',connect));
    }
    if(s.revision!==revision||!viewReady)queueDraw(!viewReady);
  }
  const unsubFeed=feed.subscribe(render),unsubSaved=savedRoutes.subscribe(renderSaved);
  void mountStravaWorldMap(mapHost).then(m=>{
    if(!alive()){m.destroy();return;}map=m;drawHeat(true);drawLines();
  }).catch(()=>{if(alive())mapHost.textContent='De kaart kon niet worden geladen.';});
  return {
    showRide(id){if(!alive()||!latest?.rides.some(r=>r.id===id))return false;
      selectedYear='';search.value='';selected=id;selectors();drawLines(true);return true;},
    destroy(){closed=true;routeRequest++;clearTimeout(drawTimer);unsubFeed();unsubSaved();map?.destroy();cache.clear();routeCache.clear();root.remove();}
  };
}
