import {mountStravaRideMap} from './strava-ride-map.mjs?v=2';
import {mountOutdoorRouteCreator} from './outdoor-route-creator-panel.mjs';
import {mountRideWeatherBrowser} from './ride-weather-report-ui.mjs';
import {createSavedRoutesClient} from './strava-saved-routes-client.mjs';
import {mountSavedRoutePlanner} from './strava-saved-route-planner.mjs';
import {mountStravaWorldMap} from './strava-world-map.mjs';

// Explore uses the owner's connected Strava feed. No file selection or
// separate GPS archive is required for the map or the route preview.
export function mountExploreHub(container,{ownerId,getOwner,onClose,allowSyntheticPreview=false,initialMode='map',
  allowOfflineOsmRegion=false,stravaMapFeed,connectStravaMap,checkStravaMap,listActivities,weatherAccess,
  mapFactory=mountStravaRideMap,plannerFactory=mountSavedRoutePlanner}={}){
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
 const content=el('main','vx-hub-content'),mapHost=el('div'),creatorHost=el('div'),extraHost=el('div');
 creatorHost.hidden=mapHost.hidden=extraHost.hidden=true;
 let stravaMap=null,publicMap=null,publicPending=null,creator=null,qaCreator=null,unsubPlanner=null,extraView=null,extraToken=0,closed=false;
 const savedRoutes=createSavedRoutesClient({ownerId,getOwner,request:(...args)=>win.vrideFirebaseAuth.authorizedFetch(...args)});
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
  unsubPlanner?.();unsubPlanner=null;creator?.destroy();creator=null;qaCreator?.destroy();qaCreator=null;creatorHost.replaceChildren();creatorHost.hidden=true;
 }
 function hideExtra(){extraToken++;extraView?.destroy();extraView=null;extraHost.replaceChildren();extraHost.hidden=true;}
 function showMap(){
  if(!ownerValid())return;
  hideExtra();hideCreator();mapHost.hidden=false;active('map','Strava-rittenkaart');
  if(stravaMap)return;
  if(ownerId&&stravaMapFeed){
   stravaMap=mapFactory(mapHost,{ownerId,getOwner,feed:stravaMapFeed,savedRoutes,connect:connectStravaMap,checkStatus:checkStravaMap});
  }else{
   if(publicMap||publicPending)return;
   const empty=el('p','vx-hub-explanation','Meld je aan bij vRide en koppel Strava om je buitenritten te zien.');
   const mapArea=el('div','swm-root');mapHost.replaceChildren(empty,mapArea);
   publicPending=mountStravaWorldMap(mapArea).then(m=>{if(closed){m.destroy();return;}publicMap=m;})
    .catch(()=>{if(!closed)mapArea.textContent='De kaart kon niet worden geladen.';}).finally(()=>{publicPending=null;});
  }
 }
 function showCreator(){
  if(!ownerValid())return;
  hideExtra();hideCreator();mapHost.hidden=true;creatorHost.hidden=false;active('plan','Routeplanner');
  if(!ownerId){creatorHost.append(el('p','vx-hub-explanation','Meld je aan om opgeslagen Strava-routes te plannen.'));return;}
  creator=plannerFactory(creatorHost,{ownerId,getOwner,savedRoutes,
   request:(...args)=>win.vrideFirebaseAuth.authorizedFetch(...args),
   getKnownRides:()=>stravaMapFeed?.getRidesForOwner?.(ownerId)||[]});
  // The explicitly enabled local QA provider remains available.
  if(allowOfflineOsmRegion&&allowSyntheticPreview){
   const qa=el('div');creatorHost.append(qa);
   qaCreator=mountOutdoorRouteCreator(qa,{ownerId,getOwner,providerAvailable:false,allowSyntheticPreview:true,
    allowOfflineOsmRegion:true,allowOwnerOriginalGpx:false,hideOriginalInputs:true,getLoadedGeometries:()=>null});
  }
 }
 async function showExtra(mode){
  if(!ownerValid())return;hideExtra();hideCreator();mapHost.hidden=true;extraHost.hidden=false;
  active(mode,'Ritweer');const token=extraToken;
  const live=()=>ownerValid()&&token===extraToken;extraHost.append(el('p','','Ritten laden…'));
  try{if(!ownerId||!listActivities||!weatherAccess)throw Error();
   const rows=await listActivities();if(!live())return;extraHost.replaceChildren();
   extraView=mountRideWeatherBrowser({host:extraHost,rows,...weatherAccess});
  }catch{if(live())extraHost.replaceChildren(el('p','','Ritten zijn niet beschikbaar voor dit account.'));}
 }
 addNav('map','Strava-rittenkaart',showMap);addNav('plan','Routeplanner',showCreator);
 addNav('weather','Ritweer',()=>void showExtra('weather'));
 nav.append(primary);
 side.append(brand,nav);body.append(header,content);content.append(mapHost,creatorHost,extraHost);root.append(side,body);container.replaceChildren(root);
 function destroy(){
  if(closed)return;closed=true;win.removeEventListener('vride-auth-state-changing',destroy);win.removeEventListener('pagehide',destroy);
  hideExtra();hideCreator();stravaMap?.destroy();publicMap?.destroy();savedRoutes.destroy();root.remove();
 }
 win.addEventListener('vride-auth-state-changing',destroy);win.addEventListener('pagehide',destroy);
 if(!initialMode||initialMode==='map')showMap();
 return {destroy};
}
