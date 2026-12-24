import {analyzeIndiana,indianaMapCells,summarizeIndiana} from './analysis-indiana-model.mjs?v=2';
import {loadIndianaCountryLookup} from './indiana-countries.mjs?v=2';
import {mountGeographicBasemap} from './geo-basemap.mjs';
const el=(tag,cls='',value=null)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==null)n.textContent=String(value);return n;};
const button=(label,fn)=>{const b=el('button','aw-button aw-secondary',label);b.type='button';b.onclick=fn;return b;};
const select=(items,value,change)=>{const s=el('select','aw-list-select');for(const [k,l] of items){const o=el('option','',l);o.value=k;s.append(o);}s.value=value;s.onchange=()=>change(s.value);return s;};
const field=(label,control)=>{const f=el('label','aw-list-field');f.append(el('span','',label),control);return f;};

function overviewTable(title,description,headers,rows,empty,limit=25,moreLabel='Show more'){
 const section=el('section','aw-indiana-summary');if(title)section.append(el('h4','',title));if(description)section.append(el('p','aw-muted',description));
 if(!rows.length){section.append(el('p','aw-empty',empty));return section;}
 const scroll=el('div','aw-indiana-table-scroll'),table=el('table','aw-indiana-table');
 const head=el('thead'),hr=el('tr'),body=el('tbody');for(const h of headers){const th=el('th','',h);th.scope='col';hr.append(th);}head.append(hr);table.append(head,body);scroll.append(table);section.append(scroll);
 let shown=0;const more=button('↓',()=>draw());
 function draw(){
  const end=Math.min(rows.length,shown+limit);
  for(const row of rows.slice(shown,end)){const tr=el('tr');for(const value of row){const td=el('td');if(value instanceof Node)td.append(value);else td.textContent=String(value);tr.append(td);}body.append(tr);}
  shown=end;if(shown>=rows.length)more.remove();else more.textContent=moreLabel+' · '+shown+'/'+rows.length;
 }
 draw();if(shown<rows.length)section.append(more);
 return section;
}

function renderOverviews({data,history,t,n,language,panel,openRide,countryRetry}){
 const summaries=summarizeIndiana(data,history),box=panel(t('Indiana Jones-overzichten','Indiana Jones overviews'),
  t('Alle overzichten volgen de gekozen periode en rittypen. Nieuwe tegels worden bepaald aan de hand van de volledige beschikbare GPS-geschiedenis.','All overviews follow the selected period and ride types. New tiles use the full available GPS history.'));
 const grid=el('div','aw-indiana-summary-grid'),empty=t('Geen gegevens voor deze selectie.','No data for this selection.');
 const points=b=>b.scored?n(b.knownTenths/10,1)+' pt':'—';
 const coverage=b=>n(b.scored)+'/'+n(b.rides);
 const monthName=key=>new Intl.DateTimeFormat(language,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(key+'-15T12:00:00Z'));
 const rideLink=b=>{
  if(!b.best)return '—';
  const link=el('button','aw-ride-link',b.best.name||b.best.day);link.type='button';link.onclick=()=>openRide(b.best.id);
  const wrap=el('span','aw-indiana-best');wrap.append(link,el('small','',b.best.day+' · '+n(b.best.points,1)+' pt'+(b.bestTies>1?' · '+b.bestTies+' '+t('gedeeld','tied'):'')));return wrap;
 };
 const more=t('Meer tonen','Show more'),add=(...args)=>grid.append(overviewTable(...args,25,more));
 add(t('Totaal tegels per jaar','Total tiles per year'),t('Uniek bezocht in het jaar en cumulatief binnen de selectie.','Unique tiles visited in each year and cumulatively within the selection.'),
  [t('Jaar','Year'),t('Uniek','Unique'),t('Cumulatief','Cumulative')],summaries.years.map(b=>[b.key,n(b.uniqueTiles),n(b.cumulativeTiles)]),empty);
 add(t('Nieuwe tegels per jaar','New tiles per year'),t('Tegels die in de beschikbare geschiedenis voor het eerst in dit jaar zijn bezocht.','Tiles first visited in this year in the available history.'),
  [t('Jaar','Year'),t('Nieuw','New')],summaries.years.map(b=>[b.key,n(b.newTiles)]),empty);
 add(t('Explorerpunten per jaar','Explorer points per year'),t('Bekende punten en aantal ritten met een berekenbare score.','Known points and number of rides with a calculable score.'),
  [t('Jaar','Year'),t('Punten','Points'),t('Ritten met score','Scored rides')],summaries.years.map(b=>[b.key,points(b),coverage(b)]),empty);
 add(t('Beste rit per jaar','Best ride per year'),t('Hoogste berekende explorerpunten per rit.','Highest calculated explorer points per ride.'),
  [t('Jaar','Year'),t('Rit','Ride')],summaries.years.map(b=>[b.key,rideLink(b)]),empty);
 const adventurous=summaries.mostAdventurous;
 add(t('Avontuurlijkste maand','Most adventurous month'),t('Maand met de meeste bekende explorerpunten. Bij ontbrekende scores is de rangschikking voorlopig.','Month with the most known explorer points. Missing scores make the ranking provisional.'),
  [t('Maand','Month'),t('Punten','Points'),t('Ritten met score','Scored rides')],adventurous.map(b=>[monthName(b.key),points(b),coverage(b)]),empty);
 add(t('Beste rit per maand','Best ride per month'),t('De hoogst scorende rit van iedere kalendermaand.','Highest-scoring ride in each calendar month.'),
  [t('Maand','Month'),t('Rit','Ride')],summaries.months.map(b=>[monthName(b.key),rideLink(b)]),empty);
 const days=Array.from({length:7},(_,i)=>new Intl.DateTimeFormat(language,{weekday:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2024,0,1+i,12))));
 add(t('Punten per weekdag','Points by weekday'),t('Punten van ritten op de lokale weekdag.','Points from rides on the local weekday.'),
  [t('Weekdag','Weekday'),t('Punten','Points'),t('Ritten met score','Scored rides')],summaries.weekdays.map((b,i)=>[days[i],b.rides?points(b):n(0)+' pt',coverage(b)]),empty);
 const countrySection=el('section','aw-indiana-summary');countrySection.append(el('h4','',t('Punten per land','Points by country')),
  el('p','aw-muted',t('Lokale, vereenvoudigde landsgrenzen. Tegels bij een grens of kust blijven onverdeeld.','Local generalized country boundaries. Tiles near a border or coast remain unassigned.')));
 if(data.countryPoints===null){countrySection.append(el('p','aw-empty',t('Landsgrenzen konden niet worden geladen.','Country boundaries could not be loaded.')),button(t('Probeer opnieuw','Try again'),countryRetry));}
 else if(!data.scored)countrySection.append(el('p','aw-empty',t('Geen ritten met een berekenbare score.','No rides have a calculable score.')));
 else{
  let names;try{names=new Intl.DisplayNames([language],{type:'region'});}catch{}
  const rows=[...data.countryPoints].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([code,score])=>[names?.of(code)??code,n(score,1)+' pt']);
  if(data.unassignedCountryPoints>0)rows.push([t('Onbekend / grens of kust','Unknown / border or coast'),n(data.unassignedCountryPoints,1)+' pt']);
  const table=overviewTable('','',[t('Land','Country'),t('Punten','Points')],rows,empty,25,more);countrySection.append(table);
 }
 grid.append(countrySection);box.append(grid);return box;
}

/** A local, geographic grid view. No map tiles, requests or location persistence. */
function drawGrid(canvas,data,layer,inspect,t){
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const W=canvas.width,H=canvas.height;ctx.fillStyle='#153830';ctx.fillRect(0,0,W,H);
 const cells=[...data.visits].filter(([id,count])=>layer==='new'?data.newTiles.has(id):layer==='once'?count===1:layer==='snake'?data.snake.has(id):true)
  .map(([id,count])=>{const [,r,c]=id.split(':').map(Number);return {id,r,c,count};});
 if(!cells.length){ctx.fillStyle='#d5eee0';ctx.font='20px system-ui';ctx.textAlign='center';ctx.fillText(t('Geen tegels in deze laag','No tiles in this layer'),W/2,H/2);return;}
 // Cut the longitude circle at its largest empty gap, including the antimeridian.
 const cols=[...new Set(cells.map(c=>c.c))].sort((a,b)=>a-b);let cut=cols[0],gap=-1;
 for(let i=0;i<cols.length;i++){const next=i+1<cols.length?cols[i+1]:cols[0]+7200,d=next-cols[i];if(d>gap){gap=d;cut=next>=3600?next-7200:next;}}
 const unwrap=c=>c<cut?c+7200:c;
 let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity,max=1;
 for(const c of cells){c.x=unwrap(c.c);c.y=-c.r;loX=Math.min(loX,c.x);hiX=Math.max(hiX,c.x+1);loY=Math.min(loY,c.y-1);hiY=Math.max(hiY,c.y);max=Math.max(max,c.count);}
 const cos=Math.max(.15,Math.cos((-(loY+hiY)/2+.5)/20*Math.PI/180));
 const scale=Math.min((W-60)/Math.max(1,(hiX-loX)*cos),(H-58)/Math.max(1,hiY-loY));
 const dx=(W-(hiX-loX)*cos*scale)/2,dy=(H-(hiY-loY)*scale)/2;
 const cw=cos*scale,ch=scale,hit=[];
 ctx.strokeStyle='#ffffff18';ctx.lineWidth=1;
 for(let x=0;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
 for(let y=0;y<H;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
 for(const c of cells){
  const x=dx+(c.x-loX)*cw,y=dy+(c.y-1-loY)*ch,alpha=.35+.6*Math.log1p(c.count)/Math.log1p(max);
  ctx.fillStyle=layer==='new'?'#f2b34e':layer==='snake'?'#ef9b57':`rgba(79,211,172,${alpha})`;
  ctx.fillRect(x,y,Math.max(1,cw-.6),Math.max(1,ch-.6));hit.push({x,y,c});
 }
 ctx.fillStyle='#e2f6e8';ctx.font='bold 17px system-ui';ctx.textAlign='right';ctx.fillText('N ↑',W-14,22);
 ctx.textAlign='left';ctx.font='13px system-ui';ctx.fillText('0,05° · WGS84',12,H-10);
 canvas.onclick=e=>{const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*W/rect.width,y=(e.clientY-rect.top)*H/rect.height;
  const found=hit.find(h=>x>=h.x&&x<=h.x+Math.max(1,cw)&&y>=h.y&&y<=h.y+Math.max(1,ch));
  inspect.textContent=found?`${found.c.id} · ${found.c.count} ${t('bezoeken in selectie','visits in selection')}`:t('Geen tegel geselecteerd.','No tile selected.');};
}

export function mountIndiana({host,rows,period,state,language='en',panel,openRide,loadHistory,getOwner}){
 const t=(nl,en)=>language.startsWith('nl')?nl:en,n=(v,d=0)=>v==null?'—':new Intl.NumberFormat(language,{maximumFractionDigits:d}).format(v);
 const mapLabels={
  'Geographic map':'Geografische kaart','Real streets and places, with your ride overlays shown locally.':'Echte straten en plaatsen; ritgegevens worden lokaal getekend.',
  'Public overview':'Openbaar overzicht','Public map':'Openbare kaart','My ride map':'Mijn ritkaart','Fit my rides':'Zoom naar mijn ritten',
  'Visited grid · New tiles · Heatmap':'Bezochte tegels · Nieuwe tegels · Warmtekaart','Map source':'Kaartbron','Routes':'Routes','Visited tiles':'Bezochte tegels','New tiles at the time':'Toen nieuwe tegels','Heatmap':'Warmtekaart',
  'Your ride map starts without remote tiles. Turning on online street tiles shares the approximate visible map area with the selected provider, not your actual ride points.':'Je ritkaart start zonder online kaarttegels. Met een online straatlaag ontvangt de gekozen aanbieder het zichtbare kaartgebied. Je ritpunten blijven lokaal.',
  'Allow online street tiles':'Online kaarttegels toestaan','Turn off online street tiles':'Online kaarttegels uitzetten',
  'Private route · offline overlay':'Eigen ritten · offline kaart','Private route · online street map':'Eigen ritten · online kaart',
  'Loading map tiles…':'Kaarttegels laden…','Street tiles unavailable; try another provider.':'Kaarttegels niet beschikbaar. Probeer een andere aanbieder.'
 };
 let disposed=false,mapHandle=null,mapGeneration=0;
 function clearMap(){mapGeneration++;mapHandle?.destroy();mapHandle=null;}
 const box=panel('Indiana Jones',t('Eigen GPS-ritten op een raster van 0,05°. Bezoeken worden per rit één keer geteld.','Own GPS rides on a 0.05° grid. Each tile is counted once per ride.'));
 host.append(box);
 const notice=el('p','aw-muted',t('De score gebruikt eerder bewaarde GPS-ritten. Ontbrekende eerdere routes beïnvloeden de uitkomst. GPS blijft in je eigen account.','Scores use earlier saved GPS rides. Missing earlier routes affect the result. GPS stays in your own account.'));
 box.append(notice);
 const status=el('p','aw-muted');status.setAttribute('role','status');
 const output=el('div'),action=button(t('Bereken uit eigen GPS-archief','Calculate from own GPS archive'),async()=>{
  const uid=getOwner();if(!uid)return;action.disabled=true;status.textContent=t('GPS-indices controleren…','Checking GPS indices…');
  try{const history=await loadHistory(progress=>{if(box.isConnected&&getOwner()===uid)status.textContent=`${n(progress.indexed)} / ${n(progress.gpsRides)} ${t('GPS-ritten gecontroleerd','GPS rides checked')}`;},()=>box.isConnected);
   if(!box.isConnected||getOwner()!==uid)return;state.history=history;state.until=period.end;
   await getCountries(uid);
   if(!box.isConnected||getOwner()!==uid)return;status.textContent='';render();
  }catch{if(box.isConnected&&getOwner()===uid)status.textContent=t('Het GPS-archief kon niet volledig worden gelezen. Probeer opnieuw.','The GPS archive could not be fully read. Try again.');}
  finally{action.disabled=false;}
 });
 box.append(action,status,el('p','aw-muted',t('Berekenen leest de compacte tegelindices van bewaarde buitenritten tot het einde van de selectie. Bewaar ontbrekende originele bestanden via Ontdekken & Routeplanner → Mijn GPS-historie.','Calculation reads compact tile indices for saved outdoor rides through the selected period. Save original files in Explore & Route planner → My GPS history.')),output);
 async function getCountries(uid){
  try{const lookup=await loadIndianaCountryLookup();if(box.isConnected&&getOwner()===uid)state.countryLookup=lookup;}
  catch{if(box.isConnected&&getOwner()===uid)state.countryLookup=null;}
 }
 async function retryCountries(){
  const uid=getOwner();if(!uid)return;
  status.textContent=t('Landsgrenzen laden…','Loading country boundaries…');
  await getCountries(uid);
  if(box.isConnected&&getOwner()===uid){status.textContent='';render();}
 }
 function render(){
  clearMap();output.replaceChildren();
  if(!state.history||state.until<period.end){output.append(el('p','aw-empty',t('Bereken eerst de GPS-historie voor deze periode.','Calculate GPS history for this period first.')));return;}
  const coverage=state.history.coverage;
  if(coverage.missing||coverage.unavailable)output.append(el('p','aw-muted',t('De geschiedenis is onvolledig. Scores en nieuwe tegels zijn voorlopig.','History is incomplete. Scores and new tiles are provisional.')));
  output.append(el('p','aw-muted',`${n(coverage.indexed)}/${n(coverage.gpsRides)} ${t('bewaarde GPS-ritten geïndexeerd','saved GPS rides indexed')} · ${n(coverage.missing)} ${t('zonder index','without index')} · ${n(coverage.unavailable)} ${t('niet beschikbaar','unavailable')}`));
  const controls=el('div','aw-list-controls');
  const groupOptions=[['',t('Onbekend','Unknown')],['1',t('Solo','Solo')],['2',t('Groep','Group')]];
  controls.append(field(t('Aanname voor ontbrekende groepsgrootte','Assumption for missing group size'),select(groupOptions,state.defaultGroup==null?'':String(state.defaultGroup),v=>{state.defaultGroup=v?Number(v):null;render();})),
   field(t('Puntenregels','Scoring rules'),select([['script',t('Apps Script','Apps Script')],['sheet',t('Tabel in werkblad','Sheet table')]],state.variant,v=>{state.variant=v;render();})));
  output.append(controls,el('p','aw-muted',t('Apps Script kent bij solo vanaf bezoek 8 0,1 punt toe. De tabel in het werkblad noemt voor bezoek 7–9 één punt. De gekozen definitie bepaalt de score. Aannames blijven alleen in deze sessie.','Apps Script awards 0.1 points from solo visit 8. The sheet table specifies one point for visits 7–9. The selected definition controls the score. Assumptions last only for this session.')));
  output.append(el('p','aw-muted',t('Vride telt ook tegels tussen originele GPS-punten. OrangeStats gebruikt de punten uit de Strava-polyline. Daardoor kunnen aantallen en scores afwijken.','Vride also counts tiles crossed between original GPS points. OrangeStats uses points from the Strava polyline, so counts and scores may differ.')));
  const meta=new Map(rows.map(r=>[r.id,r]));let data;
  try{data=analyzeIndiana(state.history.rides,{start:period.start,end:period.end,selectedIds:new Set(rows.filter(r=>r.type==='outdoor').map(r=>r.id)),metadata:meta,overrides:state.overrides,defaultGroup:state.defaultGroup,variant:state.variant,countryForTile:state.countryLookup??null});}
  catch{output.append(el('p','aw-empty',t('De selectie overschrijdt de veilige rasterlimiet. Kies een kleinere periode.','The selection exceeds the supported grid limit. Choose a smaller period.')));return;}
  const cards=el('div','aw-type-breakdown');for(const [label,value] of [[t('Unieke tegels','Unique tiles'),n(data.uniqueTiles)],[t('Nieuwe tegels','New tiles'),n(data.newTiles.size)],[t('Grootste snake','Largest snake'),n(data.snake.size)],[t('Bekende punten','Known points'),n(data.knownPoints,1)]]){
   const card=el('article','aw-type-card');card.append(el('span','',label),el('strong','',value));cards.append(card);}
  output.append(cards,el('p','aw-muted',`${n(data.scored)}/${n(data.rides.length)} ${t('ritten met score','rides scored')} · ${n(data.components)} ${data.components===1?t('verbonden gebied','connected area'):t('verbonden gebieden','connected areas')}`));
  output.append(el('p','aw-muted',`${n(data.rides.length)}/${n(rows.filter(r=>r.type==='outdoor').length)} ${t('geselecteerde buitenritten hebben geïndexeerde GPS. Ritten zonder GPS tellen hier niet mee.','selected outdoor rides have indexed GPS. Rides without GPS are excluded here.')}`));
  if(!data.rides.length){output.append(el('p','aw-empty',t('Geen gekoppelde buitenritten met geïndexeerde GPS in deze selectie.','No selected outdoor rides have an indexed GPS route.')));return;}
  output.append(renderOverviews({data,history:state.history.rides,t,n,language,panel,openRide,countryRetry:retryCountries}));
  const geoPanel=panel(t('Geografische kaart','Geographic map'),t('Bekijk bezochte en nieuwe tegels op een lokale kaart. Een online straatlaag vereist afzonderlijke toestemming.','View visited and new tiles on a local map. Online street tiles require separate consent.'));
  const mapHost=el('div'),mapStatus=el('p','aw-muted');mapStatus.setAttribute('role','status');
  const openMap=button(t('Open geografische kaart','Open geographic map'),async()=>{
   const uid=getOwner();if(!uid||disposed)return;clearMap();const gen=mapGeneration;openMap.disabled=true;
   try{const handle=await mountGeographicBasemap({container:mapHost,getOwner,t:x=>t(mapLabels[x]??x,x),initialMode:'private',availableLayers:['grid','new','heat']});
    if(disposed||gen!==mapGeneration||!box.isConnected||getOwner()!==uid){handle.destroy();return;}
    mapHandle=handle;
    const mapped=indianaMapCells(data.visits,data.newTiles);
    handle.setData(mapped);mapStatus.textContent=mapped.total>mapped.cells.length?`${n(mapped.cells.length)}/${n(mapped.total)} ${t('tegels op kaart, meest bezochte eerst. Verklein de periode voor meer detail.','tiles on map, most visited first. Narrow the period for more detail.')}`:'';
   }catch{if(!disposed&&gen===mapGeneration)mapStatus.textContent=t('De kaart kon niet worden geopend.','The map could not be opened.');}
   finally{if(!disposed&&gen===mapGeneration)openMap.disabled=false;}
  });
  geoPanel.append(openMap,mapStatus,mapHost);output.append(geoPanel);
  const mapPanel=panel(t('Indiana-raster','Indiana grid'),t('Lokale rasterweergave zonder externe kaartlaag. De snake gebruikt noord, zuid, oost en west.','Local grid view without an external basemap. The snake uses north, south, east and west.'));
  const canvas=el('canvas','aw-indiana-map');canvas.width=1100;canvas.height=480;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',t('Geografisch tegelraster','Geographic tile grid'));
  const inspect=el('p','aw-muted',t('Selecteer een tegel voor het aantal bezoeken.','Select a tile to inspect its visit count.'));
  const layer=select([['visits',t('Bezoeken','Visits')],['new',t('Nieuwe tegels','New tiles')],['once',t('Eenmaal bezocht','Visited once')],['snake','Snake']],state.layer,v=>{state.layer=v;inspect.textContent='';drawGrid(canvas,data,v,inspect,t);});
  mapPanel.append(field(t('Kaartlaag','Map layer'),layer),canvas,inspect);output.append(mapPanel);drawGrid(canvas,data,state.layer,inspect,t);
  const list=panel(t('Ritten en punten','Rides and points'),t('De groepsgrootte kun je per rit aanpassen. Gelijke starttijden met overlappende tegels krijgen geen punten.','Adjust group size per ride. Equal-start rides sharing tiles receive no points.'));
  const listBody=el('div');let sort='recent',page=0;
  const sortPick=select([['recent',t('Nieuwste eerst','Newest first')],['points',t('Meeste punten','Most points')],['new',t('Meeste nieuwe tegels','Most new tiles')]],sort,v=>{sort=v;page=0;drawList();});
  list.append(field(t('Sorteer','Sort'),sortPick),listBody);output.append(list);
  function drawList(){
   listBody.replaceChildren();const sorted=data.rides.slice().sort((a,b)=>sort==='points'?(b.points??-1)-(a.points??-1)||b.startEpochMs-a.startEpochMs:sort==='new'?(b.newTiles??-1)-(a.newTiles??-1)||b.startEpochMs-a.startEpochMs:b.startEpochMs-a.startEpochMs);
   const pages=Math.ceil(sorted.length/25);page=Math.min(page,pages-1);
   for(const r of sorted.slice(page*25,(page+1)*25)){
    const line=el('div','aw-indiana-row'),link=el('button','aw-ride-link',r.name||r.day);link.type='button';link.onclick=()=>openRide(r.id);
    const chosen=state.overrides.has(r.id)?state.overrides.get(r.id):(r.recordedGroup??state.defaultGroup);
    const group=select(groupOptions,chosen==null?'':chosen===1?'1':'2',v=>{state.overrides.set(r.id,v?Number(v):null);render();});
    group.setAttribute('aria-label',t('Groepsgrootte voor rit','Group size for ride')+' '+r.day);
    line.append(link,el('span','aw-muted',r.day),el('span','',`${n(r.tileCount)} / ${n(r.newTiles)} ${t('tegels / nieuw','tiles / new')}`),el('strong','',n(r.points,1)+' pt'),group);listBody.append(line);
   }
   if(pages>1){const nav=el('div','aw-pagination'),a=button(t('Vorige','Previous'),()=>{page--;drawList();}),b=button(t('Volgende','Next'),()=>{page++;drawList();});a.disabled=!page;b.disabled=page===pages-1;nav.append(a,el('span','',`${page+1}/${pages}`),b);listBody.append(nav);}
  }drawList();
 }
 render();return ()=>{disposed=true;clearMap();};
}
