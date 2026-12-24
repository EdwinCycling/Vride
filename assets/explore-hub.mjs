import {mountExploreWithPrivateMap} from './explore-private-map.mjs';
import {mountOutdoorRouteCreator} from './outdoor-route-creator-panel.mjs';
import {mountDurableGpsPanel} from './explore-durable-gps-panel.mjs';
import {mountOwnerOriginalGpxPanel} from './outdoor-owner-gpx-panel.mjs';
import {mountStravaRideMap} from './strava-ride-map.mjs';
export function mountExploreHub(container,{ownerId,getOwner,listActivities,onClose,allowSyntheticPreview=true,allowOfflineOsmRegion=false,allowOwnerOriginalGpx=false,initialMode='map',gpsServices,stravaMapFeed,connectStravaMap,checkStravaMap}={}){
 const doc=container.ownerDocument,win=doc.defaultView,root=doc.createElement('section'),nav=doc.createElement('nav'),mapHost=doc.createElement('div'),creatorHost=doc.createElement('div'),archiveHost=doc.createElement('div'),menuHost=doc.createElement('div');root.className='vx-hub';nav.className='vx-hub-nav';nav.setAttribute('aria-label','Ontdekken en routeplanning');creatorHost.hidden=true;archiveHost.hidden=true;mapHost.hidden=true;menuHost.className='vr-explore';menuHost.innerHTML='<h1>Ontdekken & Routeplanner</h1><p>Kies wat je wilt openen. Je ritarchief, eigen GPX-bestanden en lokale routes worden niet automatisch gelezen.</p>';
 const button=(label,action)=>{const b=doc.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b};
 let map=null,stravaMap=null,creator=null,creatorNode=null,archive=null,closed=false;
 const ownerValid=()=>!closed&&getOwner?.()===ownerId;
 function hideArchive(){archive?.destroy();archive=null;archiveHost.hidden=true;}
 function hideCreator(){if(creatorNode){creator?.destroy();creatorNode.remove();creatorNode=null;creator=null;}creatorHost.hidden=true;}
 function active(name){menuHost.hidden=true;for(const [key,b] of [['map',mapButton],['plan',planButton],['archive',archiveButton],['original',originalButton]])b.setAttribute('aria-pressed',String(name===key));}
 const showMap=()=>{if(!ownerValid())return;container.scrollTop=0;hideCreator();hideArchive();mapHost.hidden=false;active('map');
   if(stravaMapFeed&&!allowOfflineOsmRegion&&ownerId){
     if(!stravaMap){
       const main=doc.createElement('div'),details=doc.createElement('details'),summary=doc.createElement('summary'),original=doc.createElement('div');
       details.className='vs-original-details';summary.textContent='Optioneel · eigen GPS-bestanden';details.append(summary,original);
       mapHost.replaceChildren(main,details);
       stravaMap=mountStravaRideMap(main,{ownerId,getOwner,feed:stravaMapFeed,connect:connectStravaMap,checkStatus:checkStravaMap});
       details.addEventListener('toggle',()=>{if(details.open&&!map&&ownerValid())map=mountExploreWithPrivateMap(original,{ownerId,getOwner,listActivities,onClose,allowOnlineBasemap:!allowOfflineOsmRegion});});
     }
   }else if(!map)map=mountExploreWithPrivateMap(mapHost,{ownerId,getOwner,listActivities,onClose,allowOnlineBasemap:!allowOfflineOsmRegion});
 };
 const showCreator=()=>{if(!ownerValid()||!creatorHost.hidden&&planButton.getAttribute('aria-pressed')==='true')return;container.scrollTop=0;hideArchive();hideCreator();mapHost.hidden=true;creatorHost.hidden=false;active('plan');creatorNode=doc.createElement('div');creatorHost.append(creatorNode);creator=mountOutdoorRouteCreator(creatorNode,{priorRoutes:map?.getLoadedRoutes?.()??[],getLoadedGeometries:()=>map?.getLoadedGeometries?.()??null,ownerId,getOwner,providerAvailable:false,allowSyntheticPreview,allowOfflineOsmRegion,allowOwnerOriginalGpx});};
 const showOriginal=()=>{if(!ownerValid()||!ownerId||!allowOwnerOriginalGpx||!creatorHost.hidden&&originalButton.getAttribute('aria-pressed')==='true')return;container.scrollTop=0;hideArchive();hideCreator();mapHost.hidden=true;creatorHost.hidden=false;active('original');creatorNode=doc.createElement('div');creatorHost.append(creatorNode);creator=mountOwnerOriginalGpxPanel(creatorNode,{ownerId,getOwner});};
 const showArchive=()=>{if(!ownerValid()||!archiveHost.hidden)return;if(!doc.querySelector('link[data-vride-gps-panel]')){const link=doc.createElement('link');link.rel='stylesheet';link.href=new URL('./explore-durable-gps-panel.css',import.meta.url).href;link.dataset.vrideGpsPanel='true';doc.head.append(link);}container.scrollTop=0;hideCreator();mapHost.hidden=true;archiveHost.hidden=false;active('archive');let svc=gpsServices;try{svc??=win.vrideFirebaseAuth?.getDurableGpsServices?.(ownerId);}catch{}archive=mountDurableGpsPanel(archiveHost,{ownerId,getOwner,listActivities,getLoadedOriginals:()=>map?.getLoadedOriginals?.()??[],services:svc});};
 const mapButton=button(stravaMapFeed&&!allowOfflineOsmRegion?'Strava-rittenkaart':'Heatmap & Explorer',showMap),planButton=button('Routecreator',showCreator),archiveButton=button('Mijn GPS-historie',showArchive),originalButton=button('Eigen GPX (lokaal)',showOriginal),back=button('Terug',()=>onClose?.());for(const b of [mapButton,planButton,archiveButton,originalButton])b.setAttribute('aria-pressed','false');nav.append(mapButton,planButton);if(ownerId&&allowOwnerOriginalGpx)nav.append(originalButton);nav.append(archiveButton,back);root.append(nav,menuHost,mapHost,creatorHost,archiveHost);container.replaceChildren(root);
 function destroy(){if(closed)return;closed=true;win.removeEventListener('vride-auth-state-changing',destroy);win.removeEventListener('pagehide',destroy);hideCreator();hideArchive();stravaMap?.destroy();map?.destroy();root.remove();}
 win.addEventListener('vride-auth-state-changing',destroy);win.addEventListener('pagehide',destroy);if(initialMode==='map')showMap();return {destroy};
}
