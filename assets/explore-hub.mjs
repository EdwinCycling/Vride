import {mountExploreWithPrivateMap} from './explore-private-map.mjs';
import {mountOutdoorRouteCreator} from './outdoor-route-creator-panel.mjs';
import {mountDurableGpsPanel} from './explore-durable-gps-panel.mjs';
import {mountOwnerOriginalGpxPanel} from './outdoor-owner-gpx-panel.mjs';
import {mountStravaRideMap} from './strava-ride-map.mjs';

// The Strava map is the main view. Original files and durable GPS storage are
// separate, explicitly opened tools and never needed to display Strava rides.
export function mountExploreHub(container,{ownerId,getOwner,listActivities,onClose,allowSyntheticPreview=true,allowOfflineOsmRegion=false,allowOwnerOriginalGpx=false,initialMode='map',gpsServices,stravaMapFeed,connectStravaMap,checkStravaMap}={}){
 const doc=container.ownerDocument,win=doc.defaultView;
 const el=(tag,cls='',text='')=>{const node=doc.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;return node;};
 const button=(label,action,cls='')=>{const b=el('button',cls,label);b.type='button';b.onclick=action;return b;};
 const root=el('section','vx-hub'),side=el('aside','vx-hub-side'),brand=el('div','vx-hub-brand');
 const mark=el('span','vx-hub-mark','◫');mark.setAttribute('aria-hidden','true');
 const brandText=el('div');brandText.append(el('strong','','vRide'),el('small','','Ontdekomgeving'));brand.append(mark,brandText);
 const nav=el('nav','vx-hub-nav');nav.setAttribute('aria-label','Ontdekken en routeplanning');
 const primary=el('div','vx-hub-nav-group'),optional=el('div','vx-hub-nav-group');
 primary.append(el('h3','','Kaarten & routes'));optional.append(el('h3','','Optionele bestanden'));
 const body=el('div','vx-hub-body'),header=el('header','vx-hub-header'),heading=el('div'),crumb=el('p','vx-hub-crumb');
 heading.append(el('p','vx-hub-kicker','Je trainingen in beeld'),el('h2','','Ontdekken & Routeplanner'),crumb);
 const close=button('Sluiten ×',()=>onClose?.(),'vx-hub-close');header.append(heading,close);
 const content=el('main','vx-hub-content'),mapHost=el('div'),creatorHost=el('div'),archiveHost=el('div');
 creatorHost.hidden=archiveHost.hidden=mapHost.hidden=true;
 let map=null,stravaMap=null,creator=null,creatorNode=null,archive=null,closed=false;
 const ownerValid=()=>!closed&&getOwner?.()===ownerId;
 function hideArchive(){archive?.destroy();archive=null;archiveHost.hidden=true;archiveHost.replaceChildren();}
 function hideCreator(){if(creatorNode){creator?.destroy();creatorNode.remove();creatorNode=null;creator=null;}creatorHost.hidden=true;}
 const buttons=new Map();
 function addNav(group,key,label,action){const b=button(label,action,'vx-hub-link');b.dataset.page=key;b.setAttribute('aria-pressed','false');group.append(b);buttons.set(key,b);return b;}
 function active(name,label){for(const [key,b] of buttons){b.setAttribute('aria-pressed',String(name===key));if(name===key)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}crumb.textContent='Ritten / Ontdekken / '+label;content.scrollTop=0;}
 const mapLabel=stravaMapFeed&&!allowOfflineOsmRegion?'Strava-rittenkaart':'Rittenkaart';
 const showMap=()=>{if(!ownerValid())return;hideCreator();hideArchive();mapHost.hidden=false;active('map',mapLabel);
   if(stravaMapFeed&&!allowOfflineOsmRegion&&ownerId){
     if(!stravaMap){
       const main=el('div'),details=el('details','vs-original-details'),summary=el('summary','','Optioneel · originele GPS-bestanden tijdelijk openen'),original=el('div');
       details.append(summary,el('p','','Open hier zelf een GPX-, TCX- of FIT-bestand. Voor de Strava-rittenkaart is dit niet nodig.'),original);
       mapHost.replaceChildren(main,details);
       stravaMap=mountStravaRideMap(main,{ownerId,getOwner,feed:stravaMapFeed,connect:connectStravaMap,checkStatus:checkStravaMap});
       details.addEventListener('toggle',()=>{if(details.open&&!map&&ownerValid())map=mountExploreWithPrivateMap(original,{ownerId,getOwner,listActivities,onClose,allowOnlineBasemap:!allowOfflineOsmRegion});});
     }
   }else if(!map)map=mountExploreWithPrivateMap(mapHost,{ownerId,getOwner,listActivities,onClose,allowOnlineBasemap:!allowOfflineOsmRegion});
 };
 const showCreator=()=>{if(!ownerValid())return;hideArchive();hideCreator();mapHost.hidden=true;creatorHost.hidden=false;active('plan','Routeplanner');creatorNode=el('div');creatorHost.append(creatorNode);creator=mountOutdoorRouteCreator(creatorNode,{priorRoutes:map?.getLoadedRoutes?.()??[],getLoadedGeometries:()=>map?.getLoadedGeometries?.()??null,ownerId,getOwner,providerAvailable:false,allowSyntheticPreview,allowOfflineOsmRegion,allowOwnerOriginalGpx});};
 const showOriginal=()=>{if(!ownerValid()||!ownerId||!allowOwnerOriginalGpx)return;hideArchive();hideCreator();mapHost.hidden=true;creatorHost.hidden=false;active('original','Eigen GPX openen');creatorNode=el('div');creatorHost.append(creatorNode);creator=mountOwnerOriginalGpxPanel(creatorNode,{ownerId,getOwner});};
 const showArchive=()=>{if(!ownerValid()||!archiveHost.hidden||!ownerId)return;
   if(!doc.querySelector('link[data-vride-gps-panel]')){const link=doc.createElement('link');link.rel='stylesheet';link.href=new URL('./explore-durable-gps-panel.css',import.meta.url).href;link.dataset.vrideGpsPanel='true';doc.head.append(link);}
   hideCreator();mapHost.hidden=true;archiveHost.hidden=false;active('archive','GPS-archief beheren');let svc=gpsServices;try{svc??=win.vrideFirebaseAuth?.getDurableGpsServices?.(ownerId);}catch{}
   const intro=el('p','vx-hub-explanation','Bewaar of verwijder originele GPS-bestanden in je eigen account en bekijk de bijbehorende heatmap. De Strava-rittenkaart werkt onafhankelijk van dit archief.');
   const panel=el('div');archiveHost.replaceChildren(intro,panel);archive=mountDurableGpsPanel(panel,{ownerId,getOwner,listActivities,getLoadedOriginals:()=>map?.getLoadedOriginals?.()??[],services:svc});
 };
 addNav(primary,'map',mapLabel,showMap);addNav(primary,'plan','Routeplanner',showCreator);
 if(ownerId){addNav(optional,'archive','GPS-archief beheren',showArchive);if(allowOwnerOriginalGpx)addNav(optional,'original','Eigen GPX openen',showOriginal);}
 nav.append(primary);if(ownerId){optional.append(el('p','vx-hub-nav-help','Alleen nodig voor eigen originele bestanden.'));nav.append(optional);}
 side.append(brand,nav);body.append(header,content);content.append(mapHost,creatorHost,archiveHost);root.append(side,body);container.replaceChildren(root);
 function destroy(){if(closed)return;closed=true;win.removeEventListener('vride-auth-state-changing',destroy);win.removeEventListener('pagehide',destroy);hideCreator();hideArchive();stravaMap?.destroy();map?.destroy();root.remove();}
 win.addEventListener('vride-auth-state-changing',destroy);win.addEventListener('pagehide',destroy);if(initialMode==='map')showMap();return {destroy};
}
