import { mountGeographicBasemap } from './geo-basemap.mjs';
import { buildStravaMapLayers } from './strava-map-geometry.mjs';

const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const number=n=>new Intl.NumberFormat('nl-NL').format(n);
const words={'Routes':'Routes','Visited tiles':'Bezochte tegels','New tiles at the time':'Nieuwe tegels in selectie',
  'Heatmap':'Heatmap','Fit my rides':'Zoom naar ritten','Map source':'Kaartbron',
  'PDOK topographic map (Netherlands)':'PDOK Nederland','OpenStreetMap (world)':'OpenStreetMap wereld',
  'Allow online street tiles':'Stratenkaart online aanzetten','Turn off online street tiles':'Stratenkaart online uitzetten',
  'Your ride map starts without remote tiles. Turning on online street tiles shares the approximate visible map area with the selected provider, not your actual ride points.':'Een online stratenkaart deelt het zichtbare kaartgebied bij benadering met de gekozen aanbieder. Je ritpunten worden niet verstuurd.',
  'Private route · online street map':'Rittenkaart met online straten','Private route · offline overlay':'Rittenkaart zonder online straten',
  'Route · Visited grid · New tiles · Heatmap':'Routes · Bezochte tegels · Nieuwe tegels · Heatmap',
  'Loading map tiles…':'Kaarttegels laden…','Map tiles loaded':'Kaarttegels geladen',
  'Street tiles unavailable; try another provider.':'Stratenkaart niet beschikbaar. Kies een andere aanbieder.',
  'Some street tiles unavailable':'Sommige kaarttegels zijn niet beschikbaar'};
const tr=x=>words[x]||x;

export function mountStravaRideMap(host,{ownerId,getOwner,feed,connect,checkStatus}){
  const root=el('section','vr-explore vp-explore vs-ride-map'),head=el('header','vx-header');
  const title=el('div');title.append(el('span','vx-eyebrow','VRIDE / STRAVA'),el('h1','','Strava-rittenkaart'),
    el('p','','Je eigen buitenritten op de kaart. Routes worden automatisch uit Strava bijgewerkt.'));
  head.append(title);
  const status=el('p','vs-map-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const actions=el('div','vs-map-actions'),help=el('p','vs-map-help'),controls=el('div','vs-map-controls');
  const search=el('input');search.type='search';search.placeholder='Zoek een rit';search.setAttribute('aria-label','Zoek een Strava-rit');
  const year=el('select');year.setAttribute('aria-label','Jaar van Strava-ritten');
  const ride=el('select');ride.setAttribute('aria-label','Kies een Strava-rit');
  for(const [label,input] of [['Zoek rit',search],['Jaar',year],['Rit op kaart',ride]]){
    const wrap=el('label');wrap.append(el('span','',label),input);controls.append(wrap);
  }
  const mapHost=el('div','vp-geo-host'),note=el('p','vs-map-help');
  root.append(head,status,actions,help,controls,mapHost,note);host.replaceChildren(root);
  let disposed=false,geo=null,geoPromise=null,geoGeneration=0,latest=null,selected='',selectedYear='',cache=new Map(),lastRevision=-1,
    renderedRevision=-1,viewReady=false,renderTimer=null,busy=false,focusSelected=false;
  const alive=()=>!disposed&&getOwner()===ownerId;
  const button=(label,action)=>{const b=el('button','vs-map-button',label);b.type='button';b.onclick=async()=>{
    if(busy||!alive())return;busy=true;b.disabled=true;
    try{await action();}catch(e){if(alive())help.textContent=e?.message||'Actie kon niet worden uitgevoerd.';}
    finally{busy=false;b.disabled=false;}
  };return b;};
  function option(value,label){const o=el('option','',label);o.value=value;return o;}
  function matching(){
    const q=search.value.trim().toLocaleLowerCase('nl-NL');
    return (latest?.rides||[]).filter(r=>(!selectedYear||r.startedAt.slice(0,4)===selectedYear)&&
      (!q||r.name.toLocaleLowerCase('nl-NL').includes(q))).sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
  }
  function selectors(){
    const years=[...new Set((latest?.rides||[]).map(r=>r.startedAt.slice(0,4)))].sort().reverse();
    if(selectedYear&&!years.includes(selectedYear))selectedYear='';
    year.replaceChildren(option('','Alle jaren'),...years.map(y=>option(y,y)));year.value=selectedYear;
    const rows=matching();if(selected&&!rows.some(r=>r.id===selected))selected='';
    ride.replaceChildren(option('','Alle gevonden ritten'),...rows.map(r=>option(r.id,r.startedAt.slice(0,10)+' · '+r.name)));
    ride.value=selected;
  }
  function draw({focus=false}={}){
    if(!alive()||!geo||!latest)return;
    const rows=matching(),layers=buildStravaMapLayers(rows,{selectedId:selected,cache});cache=layers.cache;
    const ids=new Set((latest.rides||[]).map(r=>r.id));for(const id of cache.keys())if(!ids.has(id))cache.delete(id);
    geo.setData(layers,{fitView:!viewReady});
    if(layers.usable&&!viewReady)viewReady=true;
    if(focus&&selected){const route=layers.routes.find(r=>r.id===selected);if(route)geo.fitPoints(route.points);}
    else if(focus)geo.fit();
    note.textContent=number(layers.usable)+(layers.usable===1?' rit':' ritten')+' met een Strava-routevorm in deze selectie. '+
      'De vorm kan vereenvoudigd of door Strava afgeschermd zijn. '+
      'Tegels zijn gebaseerd op de teruggegeven routepunten. Nieuwe tegels worden vergeleken met eerdere ritten in de selectie. '+
      (layers.heatZoom<17?'De heatmap gebruikt grotere tegels voor dit kaartbereik. ':'')+
      (layers.omitted.visited||layers.omitted.heat?'De laag bezochte tegels is te groot voor deze selectie. Kies een jaar.':'');
    renderedRevision=latest.revision;
  }
  function ensureGeo(){
    if(geo||geoPromise||!alive())return;
    const generation=geoGeneration,target=el('div');mapHost.replaceChildren(target);
    geoPromise=mountGeographicBasemap({container:target,getOwner,t:tr,initialMode:'private',compact:true,
      defaultLayers:['routes','heat']}).then(m=>{
        if(!alive()||generation!==geoGeneration){m.destroy();return;}geo=m;draw({focus:focusSelected});focusSelected=false;
      }).catch(()=>{if(alive()&&generation===geoGeneration){geoPromise=null;note.textContent='Kaartbibliotheek kon niet worden geladen.';}});
  }
  function clearGeo(){
    geoGeneration++;geo?.destroy();geo=null;geoPromise=null;mapHost.replaceChildren();
  }
  function render(s){
    if(!alive())return;latest=s;const has=s.rides.length>0;
    controls.hidden=!has;mapHost.hidden=!has;note.hidden=!has;
    actions.replaceChildren();help.textContent='';
    if(s.phase==='checking')status.textContent='Strava-koppeling controleren…';
    else if(s.phase==='unavailable'){
      status.textContent=s.localRuntime?'De lokale server ondersteunt de Strava-kaart niet.':'Strava-koppeling kan hier niet worden gecontroleerd.';
      actions.append(button('Controleer koppeling',checkStatus));
      help.textContent=s.localRuntime?'Start de app met Netlify Dev en controleer de Strava-koppeling opnieuw.':'Meld je aan bij vRide en controleer de Strava-koppeling in Instellingen.';
    }else if(s.phase==='connect'){
      status.textContent='Koppel Strava om je eigen buitenritten automatisch op de kaart te zien.';
      actions.append(button('Koppel Strava en activeer kaart',connect));
      help.textContent='Strava vraagt toestemming om je ritten en routevormen te lezen. Zolang de app open is controleert vRide elke 15 minuten op nieuwe ritten en werkt het je archief en kaart bij.';
    }else if(s.phase==='consent'){
      status.textContent='Je Strava-ritten zijn gekoppeld. Activeer de routekaart één keer.';
      actions.append(button('Automatisch bijwerken inschakelen',()=>feed.setEnabled(true)));
      help.textContent='Elke 15 minuten controleert vRide zolang de app open is op nieuwe Strava-ritten, voegt ze toe aan je archief en werkt de kaart bij. Je kunt dit hier uitzetten.';
    }else{
      status.textContent=(s.phase==='loading'?'Bezig met bijwerken':s.phase==='waiting'?'Gepauzeerd tot '+new Date(s.retryAt).toLocaleString('nl-NL'):
        s.phase==='error'||s.phase==='access'?'Bijwerken niet gelukt':'Kaart bijgewerkt')+
        ' · '+number(s.loaded)+' routes op kaart · '+number(s.archiveCount)+' eigen buitenritten in archief';
      if(s.phase==='loading'||s.phase==='waiting')help.textContent=s.message;
      if(s.phase==='error'||s.phase==='access'){help.textContent=s.message;actions.append(button(s.phase==='access'?'Koppel Strava opnieuw':'Probeer opnieuw',s.phase==='access'?connect:()=>feed.refresh()));}
      if(s.phase==='ready')actions.append(button('Vernieuw kaart',()=>feed.refresh({full:true})));
      if(s.phase!=='access')actions.append(button('Stop achtergrondupdates',()=>feed.setEnabled(false)));
      if(s.phase==='ready'&&s.archiveCount>s.loaded)help.textContent='Voor '+number(s.archiveCount-s.loaded)+' archiefritten is geen bruikbare Strava-routevorm beschikbaar of opgehaald.';
    }
    if(has){ensureGeo();if(s.revision!==lastRevision){selectors();lastRevision=s.revision;}
      if(renderedRevision!==s.revision&&!renderTimer)renderTimer=setTimeout(()=>{renderTimer=null;draw();},s.phase==='ready'?0:1200);
    }else{viewReady=false;lastRevision=renderedRevision=-1;cache.clear();clearGeo();}
  }
  search.oninput=()=>{selectors();viewReady=false;draw({focus:true});};
  year.onchange=()=>{selectedYear=year.value;selected='';selectors();viewReady=false;draw({focus:true});};
  ride.onchange=()=>{selected=ride.value;draw({focus:true});};
  const unsubscribe=feed.subscribe(render);
  return {
    showRide(id){
      if(!alive()||!latest?.rides?.some(r=>r.id===id))return false;
      search.value='';selectedYear='';selected=id;selectors();viewReady=false;focusSelected=!geo;
      ensureGeo();draw({focus:true});return true;
    },
    destroy(){disposed=true;unsubscribe();if(renderTimer)clearTimeout(renderTimer);clearGeo();cache.clear();root.remove();}
  };
}
