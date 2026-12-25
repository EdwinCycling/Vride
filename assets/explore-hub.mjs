import {mountStravaRideMap} from './strava-ride-map.mjs';
import {mountOutdoorRouteCreator} from './outdoor-route-creator-panel.mjs';

// Explore uses the owner's connected Strava feed. No file selection or
// separate GPS archive is required for the map or the route preview.
export function mountExploreHub(container,{ownerId,getOwner,onClose,allowSyntheticPreview=false,initialMode='map',
  allowOfflineOsmRegion=false,stravaMapFeed,connectStravaMap,checkStravaMap}={}){
 const doc=container.ownerDocument,win=doc.defaultView;
 const el=(tag,cls='',text='')=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
 const button=(label,action,cls='')=>{const b=el('button',cls,label);b.type='button';b.onclick=action;return b;};
 const root=el('section','vx-hub'),side=el('aside','vx-hub-side'),brand=el('div','vx-hub-brand');
 const mark=el('span','vx-hub-mark','◫');mark.setAttribute('aria-hidden','true');
 const brandText=el('div');brandText.append(el('strong','','vRide'),el('small','','Ontdekomgeving'));brand.append(mark,brandText);
 const nav=el('nav','vx-hub-nav');nav.setAttribute('aria-label','Ontdekken en routeplanning');
 const primary=el('div','vx-hub-nav-group');primary.append(el('h3','','Kaarten & routes'));
 const body=el('div','vx-hub-body'),header=el('header','vx-hub-header'),heading=el('div'),crumb=el('p','vx-hub-crumb');
 heading.append(el('p','vx-hub-kicker','Je trainingen in beeld'),el('h2','','Ontdekken & Routeplanner'),crumb);
 header.append(heading,button('Sluiten ×',()=>onClose?.(),'vx-hub-close'));
 const content=el('main','vx-hub-content'),mapHost=el('div'),creatorHost=el('div');
 creatorHost.hidden=mapHost.hidden=true;
 let stravaMap=null,creator=null,unsubPlanner=null,closed=false;
 const ownerValid=()=>!closed&&typeof getOwner==='function'&&getOwner()===ownerId;
 const buttons=new Map();
 function addNav(key,label,action){
  const b=button(label,action,'vx-hub-link');b.dataset.page=key;b.setAttribute('aria-pressed','false');
  primary.append(b);buttons.set(key,b);
 }
 function active(name,label){
  for(const [key,b] of buttons){b.setAttribute('aria-pressed',String(name===key));
   if(name===key)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  crumb.textContent='Ritten / Ontdekken / '+label;content.scrollTop=0;
 }
 function hideCreator(){
  unsubPlanner?.();unsubPlanner=null;creator?.destroy();creator=null;creatorHost.replaceChildren();creatorHost.hidden=true;
 }
 function showMap(){
  if(!ownerValid())return;
  hideCreator();mapHost.hidden=false;active('map','Strava-rittenkaart');
  if(stravaMap)return;
  if(ownerId&&stravaMapFeed){
   stravaMap=mountStravaRideMap(mapHost,{ownerId,getOwner,feed:stravaMapFeed,connect:connectStravaMap,checkStatus:checkStravaMap});
  }else{
   const empty=el('section','vx-hub-explanation');
   empty.append(el('h3','','Je eigen Strava-rittenkaart'),el('p','','Meld je aan bij vRide en koppel Strava om je buitenritten hier te zien.'));
   mapHost.replaceChildren(empty);
  }
 }
 function showCreator(){
  if(!ownerValid())return;
  hideCreator();mapHost.hidden=true;creatorHost.hidden=false;active('plan','Routeplanner');
  const panel=el('section','vx-hub-explanation'),search=el('input'),select=el('select'),status=el('p','vx-hub-nav-help');
  panel.append(el('h3','','Eerder gereden route bekijken'),
   el('p','','Kies een eigen Strava-rit om de beschikbare routevorm op de kaart te bekijken.'));
  const searchLabel=el('label','vx-hub-route-field','Zoek een rit');search.type='search';search.placeholder='Naam van de rit';
  searchLabel.append(search);
  const selectLabel=el('label','vx-hub-route-field','Strava-rit');selectLabel.append(select);
  const open=button('Bekijk op de kaart',()=>{
   if(!ownerValid()||!select.value)return;
   const id=select.value;showMap();stravaMap?.showRide(id);
  },'vx-hub-link');
  const fill=(snapshot)=>{
   if(!ownerValid())return;
   const previous=select.value,q=search.value?.trim().toLocaleLowerCase('nl-NL')||'';
   const rides=(snapshot?.rides||[]).filter(r=>r.name.toLocaleLowerCase('nl-NL').includes(q))
    .sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
   const option=(value,label)=>{const o=el('option','',label);o.value=value;return o;};
   select.replaceChildren(option('','Kies een rit'),...rides.map(r=>option(r.id,r.startedAt.slice(0,10)+' · '+r.name)));
   select.value=rides.some(r=>r.id===previous)?previous:'';
   select.disabled=!rides.length;open.disabled=!select.value;
   status.textContent=rides.length?new Intl.NumberFormat('nl-NL').format(rides.length)+' routevormen beschikbaar.':
    snapshot?.phase==='loading'?'Strava-routes worden opgehaald.':'Er zijn nu geen passende Strava-routevormen beschikbaar.';
  };
  search.oninput=()=>fill(stravaMapFeed?.snapshot?.());select.onchange=()=>{open.disabled=!select.value;};
  panel.append(searchLabel,selectLabel,open,status,
   el('p','vx-hub-nav-help','Een Strava-routevorm kan vereenvoudigd of afgeschermd zijn. Nieuwe wegen plannen vereist een aangesloten routeprovider.'));
  creatorHost.append(panel);
  if(stravaMapFeed)unsubPlanner=stravaMapFeed.subscribe(fill);else fill(null);
  // The local QA route provider remains available for explicitly enabled tests.
  if(allowOfflineOsmRegion&&allowSyntheticPreview){
   const qa=el('div');creatorHost.append(qa);
   creator=mountOutdoorRouteCreator(qa,{ownerId,getOwner,providerAvailable:false,allowSyntheticPreview:true,
    allowOfflineOsmRegion:true,allowOwnerOriginalGpx:false,hideOriginalInputs:true,getLoadedGeometries:()=>null});
  }
 }
 addNav('map','Strava-rittenkaart',showMap);addNav('plan','Routeplanner',showCreator);
 nav.append(primary);
 side.append(brand,nav);body.append(header,content);content.append(mapHost,creatorHost);root.append(side,body);container.replaceChildren(root);
 function destroy(){
  if(closed)return;closed=true;win.removeEventListener('vride-auth-state-changing',destroy);win.removeEventListener('pagehide',destroy);
  hideCreator();stravaMap?.destroy();root.remove();
 }
 win.addEventListener('vride-auth-state-changing',destroy);win.addEventListener('pagehide',destroy);
 if(!initialMode||initialMode==='map')showMap();
 return {destroy};
}
