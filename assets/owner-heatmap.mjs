import {mountStravaWorldMap,ensureStravaMapStyles} from './strava-world-map.mjs';
import {ownerHeatmapCells,ownerHeatmapCoverage} from './owner-heatmap-model.mjs';
import {detailWorkNotice} from './detail-data-pause.mjs';

const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
const number=n=>new Intl.NumberFormat('nl-NL').format(n);
const option=(text,value)=>{const n=el('option','',text);n.value=value;return n;};

/** Read the signed-in owner's existing private GPS indices. No Strava requests
 * or saved routes are needed to display the heatmap. */
export function mountOwnerHeatmap(host,{ownerId,getOwner,getYears,getGpsServices}){
 ensureStravaMapStyles();
 const root=el('section','swm-root'),header=el('header','swm-head');
 header.append(el('h1','','Mijn heatmap'),el('p','','Je eigen gereden buitenritten uit je vRide-database.'));
 const controls=el('div','swm-filters'),label=el('label'),year=el('select'),refresh=el('button','','Laad mijn heatmap');
 label.append(el('span','','Jaar'),year);refresh.type='button';controls.append(label,refresh);
 const online=el('button','','Toon straatkaart (OpenStreetMap)');online.type='button';online.setAttribute('aria-pressed','false');
 const privacy=el('p','swm-status','De wereldkaart wordt lokaal getoond. De straatkaart deelt het zichtbare kaartgebied met OpenStreetMap.');
 controls.append(online);
 const status=el('p','swm-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const mapHost=el('div','swm-host'),legend=el('div','swm-legend');
 legend.append(el('span','','Weinig passages'),el('i','swm-gradient'),el('span','','Veel passages'));
 root.append(header,detailWorkNotice(document,'nl'),controls,privacy,status,mapHost,legend);host.replaceChildren(root);
 let closed=false,map=null,years=[],generation=0,controller=null,cells=[];
 const alive=()=>!closed&&!!ownerId&&getOwner()===ownerId;
 year.append(option('Alle jaren',''));year.disabled=true;
 let onlineEnabled=false;
 online.onclick=()=>{if(!alive()||!map)return;onlineEnabled=!onlineEnabled;map.setOnlineTiles(onlineEnabled);
  online.setAttribute('aria-pressed',String(onlineEnabled));online.textContent=onlineEnabled?'Toon lokale wereldkaart':'Toon straatkaart (OpenStreetMap)';};
 const mapReady=mountStravaWorldMap(mapHost,{privateMap:true}).then(m=>{if(!alive()){m.destroy();return null;}map=m;m.setHeat(cells,{fit:true});return m;})
  .catch(()=>{if(alive())mapHost.textContent='De kaart kon niet worden geladen.';return null;});

 async function load(){
  if(!alive())return;
  controller?.abort();controller=new AbortController();const signal=controller.signal,token=++generation;
  const current=()=>alive()&&!signal.aborted&&token===generation;
  refresh.disabled=year.disabled=true;cells=[];map?.setHeat([]);legend.hidden=true;
  status.textContent='Eigen ritten uit de database ophalen…';
  try{
   const services=await getGpsServices?.(ownerId);if(!current())return;
   if(!services?.derived)throw Error('GPS-archief is niet beschikbaar voor dit account.');
   if(!years.length){
    const available=await getYears?.();if(!current())return;
    if(!Array.isArray(available))throw Error('De jaren van je ritarchief konden niet worden opgehaald.');
    years=[...new Set(available.filter(y=>Number.isInteger(y)&&y>=1900&&y<=9999))].sort((a,b)=>b-a);
    year.replaceChildren(option('Alle jaren',''),...years.map(y=>option(String(y),String(y))));
   }
   const chosen=year.value?years.filter(y=>String(y)===year.value):years,parts=[];
   for(let i=0;i<chosen.length;i+=30){
    const result=await services.derived.aggregatePeriod(chosen.slice(i,i+30),{signal,onProgress:p=>{
     if(current())status.textContent=number(p.read||0)+' geïndexeerde ritten gelezen…';
    }});if(!current())return;parts.push(result);
   }
   const coverage=ownerHeatmapCoverage(parts);cells=ownerHeatmapCells(parts);
   await mapReady;if(!current())return;
   map?.setHeat(cells,{fit:true});legend.hidden=!cells.length;
   status.textContent=cells.length?number(coverage.indexedRides)+' eigen GPS-ritten op de kaart.':
    'Geen geïndexeerde eigen GPS-ritten in deze periode.';
   if(coverage.missingIndices||coverage.changedDuringRead)status.textContent+=' '+number(coverage.missingIndices+coverage.changedDuringRead)+' GPS-ritten ontbreken in de actuele tegelindex.';
  }catch(error){if(current())status.textContent=error?.message||'De eigen heatmap kon niet worden geladen.';}
  finally{if(current()){refresh.disabled=false;year.disabled=!years.length;}}
 }
 year.onchange=()=>void load();refresh.onclick=()=>{years=[];void load();};
 status.textContent='Laad de heatmap om je bestaande GPS-index te bekijken.';
 return {destroy(){if(closed)return;closed=true;generation++;controller?.abort();map?.destroy();cells=[];root.remove();}};
}
