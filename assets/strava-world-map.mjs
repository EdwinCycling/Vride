import {loadLocalLeaflet,MAP_PROVIDERS,validMapPoint} from './geo-basemap.mjs';
import {mountHeatCanvas} from './strava-heat-canvas.mjs';

export function ensureStravaMapStyles(){
  if(document.querySelector('link[data-strava-world-map="2"]'))return;
  const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./strava-world-map.css?v=2',import.meta.url).href;
  link.dataset.stravaWorldMap='2';document.head.append(link);
}

/** A fixed OpenStreetMap base with independent heat and saved-route layers. */
export async function mountStravaWorldMap(host,{privateMap=false,preferCanvas=true}={}){
  ensureStravaMapStyles();
  const L=await loadLocalLeaflet();
  const node=document.createElement('div');node.className='swm-map';node.setAttribute('aria-label','OpenStreetMap met Strava-ritten');
  const status=document.createElement('p');status.className='swm-status';status.setAttribute('role','status');host.replaceChildren(node,status);
  const map=L.map(node,{minZoom:2,maxZoom:19,preferCanvas,zoomAnimation:false,fadeAnimation:false}).setView([52.15,5.25],7);
  map.attributionControl.setPrefix(false);
  let loaded=0,failed=0,closed=false;
  const tiles=L.tileLayer(MAP_PROVIDERS.osm.url,{maxZoom:19,attribution:MAP_PROVIDERS.osm.attribution,
    updateWhenIdle:true,keepBuffer:1,referrerPolicy:'strict-origin-when-cross-origin'});
  tiles.on('loading',()=>{loaded=0;failed=0;status.textContent='Kaart laden…';});
  tiles.on('tileload',()=>loaded++);tiles.on('tileerror',()=>failed++);
  tiles.on('load',()=>{status.textContent=failed?(loaded?'Een deel van de OpenStreetMap-kaart kon niet worden geladen.':'OpenStreetMap is niet bereikbaar. Controleer je internetverbinding.'):'';});
  let land=null,online=false;
  if(privateMap){
    const pane=map.createPane('vride-land');pane.style.zIndex='250';pane.style.pointerEvents='none';
    // The local country outlines do not disclose the private viewport to a tile provider.
    void fetch(new URL('./geo-public/ne-countries-50m-v1.json',import.meta.url)).then(r=>{
      if(!r.ok)throw Error('Local map unavailable');return r.json();
    }).then(data=>{
      if(closed)return;
      const features=(data.countries||[]).map(([id,coordinates])=>({type:'Feature',properties:{id},geometry:{type:'MultiPolygon',coordinates}}));
      land=L.geoJSON({type:'FeatureCollection',features},{pane:'vride-land',interactive:false,style:{color:'#a6b8a4',weight:1,fillColor:'#e7e5d5',fillOpacity:1}});
      if(!online)land.addTo(map);
    }).catch(()=>{if(!closed)status.textContent='De lokale wereldkaart kon niet worden geladen.';});
    node.classList.add('swm-private-map');
  }else tiles.addTo(map);
  const heat=mountHeatCanvas(L,map),routes=L.layerGroup().addTo(map),selected=L.layerGroup().addTo(map),waypoints=L.layerGroup().addTo(map);
  let pick=null;
  map.on('click',e=>{if(pick&&!closed)pick([e.latlng.lng,e.latlng.lat]);});
  function fitPoints(points){if(closed)return;const valid=points.filter(validMapPoint);if(valid.length)map.fitBounds(L.latLngBounds(valid),{padding:[25,25],maxZoom:15,animate:false});}
  function fitHeat(cells){fitPoints(cells.flatMap(c=>Array.isArray(c.bounds)?c.bounds:[]));}
  const resize=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(!closed)map.invalidateSize({pan:false,animate:false});}):null;resize?.observe(node);
  return {
    setOnlineTiles(enabled){if(closed||!privateMap)return;online=Boolean(enabled);if(online){land?.remove();if(!map.hasLayer(tiles))tiles.addTo(map);}else{if(map.hasLayer(tiles))tiles.remove();land?.addTo(map);status.textContent='';}},
    setHeat(cells,{fit=false}={}){if(closed)return;heat.setCells(cells);if(fit)fitHeat(cells);},
    setRoutes(lines,{fit=false}={}){
      if(closed)return;routes.clearLayers();selected.clearLayers();const all=[];
      for(const line of lines){const points=(line.points||[]).filter(validMapPoint);if(points.length<2)continue;
        const group=line.active?selected:routes,colour=line.active?'#174bdb':'#713ac1';
        L.polyline(points,{color:'#fff',weight:line.active?7:5,opacity:.9,interactive:false}).addTo(group);
        L.polyline(points,{color:colour,weight:line.active?4:3,opacity:1,interactive:false}).addTo(group);
        if(line.markEnds){L.circleMarker(points[0],{radius:6,color:'#fff',weight:2,fillColor:'#168047',fillOpacity:1}).addTo(group);
          L.circleMarker(points.at(-1),{radius:6,color:'#fff',weight:2,fillColor:'#b72837',fillOpacity:1}).addTo(group);}
        if(fit)all.push(...points);
      }
      if(fit)fitPoints(all);
    },
    setPointPicker(fn){pick=typeof fn==='function'?fn:null;},
    setWaypoints(points){if(closed)return;waypoints.clearLayers();
      points.forEach(([lon,lat],i)=>L.circleMarker([lat,lon],{radius:8,color:'#fff',weight:2,fillColor:i===0?'#168047':'#b72837',fillOpacity:1,interactive:false}).addTo(waypoints));},
    fitHeat,fitPoints,invalidate(){if(!closed)map.invalidateSize({pan:false,animate:false});},
    destroy(){if(closed)return;closed=true;resize?.disconnect();heat.destroy();land?.remove();map.remove();host.replaceChildren();}
  };
}
