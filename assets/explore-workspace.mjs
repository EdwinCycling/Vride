import {analyzeStatsTileSequence,previewStatsTileRide,planStatsSquare,STATS_TILE_SOURCE} from './analytics-stats-tiles.mjs';
import {scoreExplorerSequence,scoreExplorerRide,largestSnake,SYNTHETIC_TILE_SOURCE} from './analytics-explorer.mjs';
const W=20,H=15;
const cells=(a,b)=>{const [x,y]=a,[x2,y2]=b;if(x!==x2&&y!==y2)throw Error('Synthetic path must use cardinal segments');return Array.from({length:Math.abs(x2-x)+Math.abs(y2-y)+1},(_,i)=>[x+Math.sign(x2-x)*i,y+Math.sign(y2-y)*i]);};
const path=points=>points.slice(1).flatMap((b,i)=>cells(points[i],b));
const DEMO=[
 ['Duinlus',[[2,11],[2,4],[12,4],[12,11],[2,11]],1],
 ['Bosroute',[[4,2],[4,10],[14,10],[14,2],[4,2]],2],
 ['Dalronde',[[6,3],[6,12],[11,12],[11,3],[6,3]],1],
 ...[5,6,7,8,9].map(y=>['Middenlus '+y,[[4,y],[12,y]],1]),
 ['Merenroute',[[2,7],[17,7],[17,13],[10,13]],1]
];
const PLANS=[
 ['Ontdek de noordrand','Vul ontbrekende vakken aan',[[3,3],[15,3],[15,9],[13,9]]],
 ['Verbind de oostelijke lus','Verleng het verbonden gebied',[[13,10],[18,10],[18,5],[15,5]]],
 ['Maak het plein compleet','Vul dwarsverbindingen',[[5,4],[5,11],[10,11],[10,4]]]
];
function tileId(grid,[x,y]){return grid==='standard'? 'Z14:'+String(100+x)+':'+String(100+y) : 'T:'+y+':'+x;}
function xy(id,grid){const [,a,b]=id.split(':').map((v,i)=>i?Number(v):v);return grid==='standard'?[a-100,b-100]:[b,a];}
export function exploreSyntheticState({grid='standard',rideCount=DEMO.length,planIndex=0}={}){
 if(!['standard','legacy'].includes(grid)||!Number.isInteger(rideCount)||rideCount<0||rideCount>DEMO.length||!Number.isInteger(planIndex)||planIndex<0||planIndex>=PLANS.length)throw Error('Invalid synthetic view');
 const rides=DEMO.slice(0,rideCount).map(([name,points,groupSize],i)=>({id:'demo-'+i,sequence:i,groupSize,name,tileIds:path(points).map(p=>tileId(grid,p))}));
 const plans=PLANS.map(([name,description,points])=>({name,description,points,tileIds:path(points).map(p=>tileId(grid,p))}));
 const plan=plans[planIndex];let visits,stats,preview,history,squarePlan=null,snake=null;
 if(grid==='standard'){
 const result=analyzeStatsTileSequence(rides,{sourceKind:STATS_TILE_SOURCE});visits=result.visits;stats=result.stats;history=result.rides;
 preview=previewStatsTileRide([...visits.keys()],plan.tileIds,{sourceKind:STATS_TILE_SOURCE});
 const target=stats.maxSquare.topLeftTileId||tileId(grid,[4,4]);
 const [x,y]=xy(target,grid);squarePlan=planStatsSquare([...visits.keys()],{sourceKind:STATS_TILE_SOURCE,topLeftTileId:tileId(grid,[x,y]),sideLength:Math.min(stats.maxSquare.sideLength+1,W-x,H-y)});
 }else{
 const result=scoreExplorerSequence(rides,{sourceKind:SYNTHETIC_TILE_SOURCE});visits=result.visits;history=result.rides;snake=largestSnake([...visits.keys()],{sourceKind:SYNTHETIC_TILE_SOURCE});stats={...result,snake};
 const projected=scoreExplorerRide({tileIds:plan.tileIds,groupSize:1,priorVisits:visits,sourceKind:SYNTHETIC_TILE_SOURCE});
 preview={newTiles:projected.newTiles,newTileIds:[...projected.nextVisits.keys()].filter(id=>!visits.has(id)),points:projected.points,projectedSnake:largestSnake([...projected.nextVisits.keys()],{sourceKind:SYNTHETIC_TILE_SOURCE}),committed:false};
 }
 return {grid,rides,plans,plan,visits,stats,preview,history,squarePlan,snake,rideCount};
}
export const demoRideCount=DEMO.length;
const num=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:1}).format(n);
const el=(tag,attrs={},children=[])=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else e.setAttribute(k,v)}for(const child of children)e.append(child);return e;};
const svg=(tag,attrs={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
function mapView(state,opts,onCell){
 const s=svg('svg',{viewBox:'0 0 800 600',role:'group','aria-label':'Schematische fictieve tegelkaart'});
 s.append(svg('rect',{width:800,height:600,fill:'#142e36'}));
 const terrain=[['M0 0H415L380 100 310 134 268 230 130 260 0 200Z','#1d4144'],['M550 0H800V600H655L590 520 580 390 680 280 638 185Z','#253f3b'],['M0 410L160 365 260 470 390 600H0Z','#28483d'],['M570 80Q480 90 500 180T560 270Q650 220 650 140T570 80Z','#27566a'],['M0 325Q145 276 225 345T390 390Q455 410 515 600','#2a596a']];
 terrain.forEach(([d,fill],i)=>s.append(svg('path',{d,fill:i===4?'none':fill,stroke:i===4?fill:'none','stroke-width':i===4?30:0})));
 // Schematic contours and roads are decorative, not geographical.
 for(let i=0;i<5;i++)s.append(svg('path',{d:'M'+(20+i*19)+' 10 Q'+(170+i*12)+' 75 '+(110+i*34)+' 200 T'+(300+i*12)+' 280',fill:'none',stroke:'#39605b','stroke-width':1,opacity:.6}));
 for(let i=0;i<4;i++)s.append(svg('path',{d:'M'+(670+i*25)+' 20 Q'+(700+i*12)+' 180 '+(610+i*30)+' 294 T'+(750+i*35)+' 580',fill:'none',stroke:'#4c6352','stroke-width':1,opacity:.55}));
 const idsIn=new Set(state.grid==='standard'?state.stats.maxCluster.tileIds:state.snake.largestTileIds);
 const touching=new Set(state.grid==='standard'?state.stats.maxTouching.tileIds:[]);
 const newIds=new Set(state.preview.newTileIds);
 const missing=new Set(state.squarePlan?.missingTileIds||[]);
 const maxVisit=Math.max(1,...state.visits.values());
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const id=tileId(state.grid,[x,y]),v=state.visits.get(id)||0;
  let fill='transparent',stroke='#6e9a9d',sw=.6,opacity=.22;
  if(v){fill=opts.heatmap?'#f0a74a':'#55b6a8';opacity=opts.heatmap?.24+.67*Math.log1p(v)/Math.log1p(maxVisit):.52;}
  const rect=svg('rect',{x:x*40+1,y:y*40+1,width:38,height:38,fill,'fill-opacity':v?opacity:0,stroke,'stroke-opacity':.26,'stroke-width':sw,'data-tile':id,tabindex:x===0&&y===0?'0':'-1',role:'button','aria-label':'Fictieve tegel '+(x+1)+' / '+(y+1)+', '+v+' bezoeken'});
  s.append(rect);
  if(opts.cluster&&idsIn.has(id))s.append(svg('rect',{x:x*40+5,y:y*40+5,width:30,height:30,fill:'none',stroke:'#62f1df','stroke-width':1.7,'stroke-opacity':.8,'pointer-events':'none'}));
  if(opts.touching&&touching.has(id))s.append(svg('rect',{x:x*40+2,y:y*40+2,width:36,height:36,fill:'none',stroke:'#8bc8ff','stroke-width':1.4,'stroke-dasharray':'4 3','pointer-events':'none'}));
  if(opts.square&&missing.has(id))s.append(svg('rect',{x:x*40+6,y:y*40+6,width:28,height:28,fill:'#ffec91','fill-opacity':.18,stroke:'#ffec91','stroke-width':2,'stroke-dasharray':'3 3','pointer-events':'none'}));
  if(opts.route&&newIds.has(id))s.append(svg('rect',{x:x*40+6,y:y*40+6,width:28,height:28,fill:'#ffe58c','fill-opacity':.3,stroke:'#ffdb65','stroke-width':2,'pointer-events':'none'}));
  const inspect=()=>onCell({x,y,v,newTile:newIds.has(id),cluster:idsIn.has(id)});rect.addEventListener('click',inspect);rect.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect();return;}const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!move)return;e.preventDefault();const nx=Math.max(0,Math.min(W-1,x+move[0])),ny=Math.max(0,Math.min(H-1,y+move[1]));const next=s.querySelector('[data-tile='+String.fromCharCode(34)+tileId(state.grid,[nx,ny])+String.fromCharCode(34)+']');if(next){rect.setAttribute('tabindex','-1');next.setAttribute('tabindex','0');next.focus();}});
 }
 if(opts.square&&state.grid==='standard'&&state.stats.maxSquare.sideLength){
  const [x,y]=xy(state.stats.maxSquare.topLeftTileId,state.grid),n=state.stats.maxSquare.sideLength;
  s.append(svg('rect',{x:x*40+2,y:y*40+2,width:n*40-4,height:n*40-4,fill:'none',stroke:'#c4f271','stroke-width':4,'pointer-events':'none'}));
 }
 if(opts.route){
  const d=state.plan.points.map(([x,y],i)=>(i?'L':'M')+(x*40+20)+' '+(y*40+20)).join(' ');
  s.append(svg('path',{d,stroke:'#0b2228','stroke-width':9,fill:'none','stroke-linejoin':'round','stroke-linecap':'round','pointer-events':'none'}));
  s.append(svg('path',{d,stroke:'#ffd76b','stroke-width':4,fill:'none','stroke-linejoin':'round','stroke-linecap':'round','pointer-events':'none'}));
  for(const [x,y] of [state.plan.points[0],state.plan.points.at(-1)])s.append(svg('circle',{cx:x*40+20,cy:y*40+20,r:8,fill:'#ffd76b',stroke:'#193038','stroke-width':3,'pointer-events':'none'}));
 }
 return s;
}
export function mountExploreWorkspace(container,{demo=false,onClose}={}){
 if(!container?.replaceChildren)throw TypeError('Expected workspace container');let active=Boolean(demo),grid='standard',rideCount=DEMO.length,planIndex=0;
 const opts={heatmap:true,square:true,cluster:true,touching:false,route:true};
 const root=el('section',{class:'vr-explore'});container.replaceChildren(root);
 function render(){
  const state=active?exploreSyntheticState({grid,rideCount,planIndex}):null;
  const header=el('header',{class:'vx-header'},[el('div',{},[el('span',{class:'vx-eyebrow',text:'VRIDE / ONTDEKKEN'}),el('h1',{text:'Ontdekken & Routeplanner'}),el('p',{text:'Nieuwe gebieden, verbonden tegels en je volgende ontdekking.'})]),el('div',{class:'vx-actions'},[el('span',{class:'vx-chip',text:active?'Fictieve voorbeeldgegevens':'Geen locatiegegevens'}),...(typeof onClose==='function'?[el('button',{class:'vx-button','data-action':'close',text:'Terug'})]:[])])]);
  const content=[];
  if(!active){const empty=el('div',{class:'vx-empty'},[el('div',{class:'vx-empty-art',text:'◇ ▦ ◇'}),el('h2',{text:'Jouw ontdekkingskaart wacht op gegevens'}),el('p',{text:'Er zijn nog geen toegestane eigen locatiegegevens aangesloten. Samenvattingsritten zijn onvoldoende voor tegels of een echte route. Bekijk de interactieve voorbeeldwereld zonder je ritarchief te wijzigen.'}),el('button',{class:'vx-button vx-primary','data-action':'demo',text:'Bekijk de fictieve voorbeeldwereld'})]);content.push(empty);}
  else{
   const tabs=el('div',{class:'vx-toolbar'},[el('div',{class:'vx-tabs',role:'group','aria-label':'Rastertype'},['standard','legacy'].map(g=>el('button',{class:'vx-tab','data-grid':g,'aria-pressed':String(grid===g),text:g==='standard'?'Explorer · z14':'Indiana Jones · 0,05°'}))),el('button',{class:'vx-button','data-action':'empty',text:'Verberg voorbeeld'})]);
   const metrics=grid==='standard'?[['Unieke tegels',state.stats.uniqueTiles,'bezocht'],['Grootste vierkant',state.stats.maxSquare.sideLength+' × '+state.stats.maxSquare.sideLength,'volledig gevuld'],['Grootste cluster',state.stats.maxCluster.size,'vier buren bezocht'],['Verbonden gebied',state.stats.maxTouching.size,'aangrenzende tegels']]:[['Unieke tegels',state.stats.totalUniqueTiles,'bezocht'],['Indiana Jones',state.stats.totalPoints===null?'—':num(state.stats.totalPoints),'historische punten'],['Grootste Snake',state.snake.largestSize,'verbonden tegels'],['Scoredekking',state.stats.scoredRides+'/'+state.rides.length,'ritten gescoord']];
   const m=el('div',{class:'vx-metrics'},metrics.map(([label,val,desc])=>el('article',{class:'vx-metric'},[el('span',{text:label}),el('strong',{text:String(val)}),el('small',{text:desc})])));
   const inspect=el('p',{class:'vx-inspect','aria-live':'polite',text:'Klik een tegel aan, of gebruik pijltjestoetsen en Enter, voor het aantal bezoeken.'});
   const layers=el('div',{class:'vx-layers'},[['heatmap','Heatmap'],['square','Vierkant'],['cluster',grid==='standard'?'Cluster':'Snake'],['touching','Verbonden'],['route','Routevoorstel']].filter(([k])=>grid==='standard'||!['square','touching'].includes(k)).map(([k,label])=>el('button',{class:'vx-layer','data-layer':k,'aria-pressed':String(opts[k]),text:label})));
   const map=el('article',{class:'vx-panel vx-map'},[el('div',{class:'vx-panel-head'},[el('h2',{text:'Ontdekkingskaart'}),el('span',{class:'vx-muted',text:'Schematisch • niet geografisch'})]),layers,mapView(state,opts,c=>inspect.textContent='Tegel '+(c.x+1)+' / '+(c.y+1)+' · '+c.v+' bezoeken'+(c.cluster?' · verbonden kern':'')+(c.newTile?' · nieuw in voorstel':'')),el('div',{class:'vx-legend'},['Bezocht','Vaak bezocht','Cluster / Snake','Nieuw in voorstel'].map((t,i)=>el('span',{class:'vx-key k'+i,text:t}))),inspect]);
   const planCards=el('div',{class:'vx-plan-list'},state.plans.map((p,i)=>el('button',{class:'vx-plan','data-plan':String(i),'aria-pressed':String(i===planIndex)},[el('strong',{text:p.name}),el('span',{text:p.description})])));
   const results=grid==='standard'?[['Nieuwe tegels','+'+state.preview.newTiles],['Vierkant','+'+state.preview.delta.squareSide],['Cluster','+'+state.preview.delta.clusterSize],['Verbonden','+'+state.preview.delta.touchingSize]]:[['Nieuwe tegels','+'+state.preview.newTiles],['Indiana Jones','+'+num(state.preview.points??0)],['Snake','+'+(state.preview.projectedSnake.largestSize-state.snake.largestSize)]];
   const aside=el('aside',{class:'vx-panel vx-planner'},[el('span',{class:'vx-eyebrow',text:'ROUTEVOORSTEL'}),el('h2',{text:'Wat ontdek je hierna?'}),el('p',{class:'vx-muted',text:'Kies een fictieve route om het verschil te berekenen. Het archief verandert niet.'}),planCards,el('div',{class:'vx-delta'},results.map(([name,val])=>el('div',{},[el('span',{text:name}),el('strong',{text:val})]))),el('p',{class:'vx-note',text:'Geen echte routeplanning, navigatie of GPS-export. Er wordt niets opgeslagen.'})]);
   const slider=el('input',{type:'range',min:'0',max:String(DEMO.length),value:String(rideCount),'aria-label':'Aantal voorbeeldritten','data-history':'true'});
   const history=el('article',{class:'vx-panel vx-history'},[el('div',{class:'vx-panel-head'},[el('h2',{text:'Ontdekkingen door de tijd'}),el('span',{class:'vx-muted',text:rideCount+' / '+DEMO.length+' voorbeeldritten'})]),slider,el('div',{class:'vx-history-list'},state.rides.slice().reverse().map(r=>{const h=state.history.find(x=>x.id===r.id);return el('div',{class:'vx-history-row'},[el('strong',{text:r.name}),el('span',{text:(h.newTiles??0)+' nieuwe tegels'}),el('span',{text:h.cumulativeUniqueTiles+' totaal'})])}))]);
   content.push(tabs,m,el('div',{class:'vx-main'},[map,aside]),history);
  }
  root.replaceChildren(header,...content);
  root.querySelector('[data-action="close"]')?.addEventListener('click',onClose);
  root.querySelector('[data-action="demo"]')?.addEventListener('click',()=>{active=true;render()});
  root.querySelector('[data-action="empty"]')?.addEventListener('click',()=>{active=false;render()});
  root.querySelectorAll('[data-grid]').forEach(b=>b.onclick=()=>{grid=b.dataset.grid;render()});
  root.querySelectorAll('[data-layer]').forEach(b=>b.onclick=()=>{opts[b.dataset.layer]=!opts[b.dataset.layer];render()});
  root.querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>{planIndex=Number(b.dataset.plan);render()});
  root.querySelector('[data-history]')?.addEventListener('change',e=>{rideCount=Number(e.target.value);render()});
 }
 render();return {destroy(){root.remove()}};
}
