import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {paginateHudSections, fitHudPanel} from '../assets/ride-hud-pagination.mjs';

test('pages retain every row in order and repeat section headings in the budget',()=>{
  const sections=[{overhead:12,gap:2,rows:[18,18,18]},{overhead:10,gap:2,rows:[20,20]}];
  assert.deepEqual(paginateHudSections(sections,60),[
    [{sectionIndex:0,rowIndex:0},{sectionIndex:0,rowIndex:1}],
    [{sectionIndex:0,rowIndex:2},{sectionIndex:1,rowIndex:0}],
    [{sectionIndex:1,rowIndex:1}]
  ]);
  assert.deepEqual(paginateHudSections([],0),[]);
  assert.equal(paginateHudSections([{overhead:12,gap:0,rows:[20,20]}],0).length,2);
});

// Small layout doubles exercise paging without a browser or graphics device.
class Box {
  constructor(kind, size=0, children=[]) {
    this.kind=kind;this.size=size;this.children=children;this.hidden=false;this.events={};
    const classes=new Set();
    this.classList={add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c),
      toggle:(c,on)=>{if(on)classes.add(c);else classes.delete(c);}};
  }
  getBoundingClientRect(){
    if(this.hidden||this.classList.contains('hud-page-hidden'))return {height:0};
    const gap=this.kind==='list'?2:0;
    return {height:this.size+this.children.filter(n=>!n.hidden&&!n.classList.contains('hud-page-hidden'))
      .reduce((sum,n)=>sum+n.getBoundingClientRect().height,0)+gap*Math.max(0,this.children.length-1)};
  }
  setAttribute(){}
  addEventListener(type,fn){this.events[type]=fn;}
  click(){this.events.click?.();}
  append(node){this.children.push(node);}
  set innerHTML(value){this.children=[new Box('button',22),new Box('span',10),new Box('button',22)];}
  querySelector(selector){
    if(selector==='#pacerRows')return this.children.find(n=>n.kind==='list')||null;
    if(selector.startsWith(':scope > ul'))return this.children.find(n=>n.kind==='list')||null;
    return null;
  }
  querySelectorAll(selector){
    const descendants=this.children.flatMap(n=>[n,...n.querySelectorAll('.hud-page-hidden')]);
    if(selector==='.hud-page-hidden')return descendants.filter(n=>n.classList.contains('hud-page-hidden'));
    return this.children.filter(n=>n.kind==='section'||n.kind==='draft');
  }
}
test('pacer and race panels page, retain navigation, and restore all rows when space returns',()=>{
  const previousDocument=globalThis.document,previousStyle=globalThis.getComputedStyle;
  globalThis.document={createElement:()=>new Box('nav',26)};
  globalThis.getComputedStyle=node=>({display:node.hidden?'none':'block',marginTop:'0',marginBottom:'0',rowGap:node.kind==='list'?'2':'0'});
  try{
    const rows=Array.from({length:6},()=>new Box('row',18));
    const pacer=new Box('panel',30,[new Box('list',0,rows)]),state={index:0,count:1};
    let scheduled=0;
    fitHudPanel(pacer,100,state,()=>scheduled++);
    assert.ok(state.count>1);
    assert.ok(rows.some(r=>r.classList.contains('hud-page-hidden')));
    state.pager.children[2].click();assert.equal(scheduled,1);assert.equal(state.index,1);
    fitHudPanel(pacer,100,state,()=>scheduled++);
    fitHudPanel(pacer,250,state,()=>scheduled++);
    assert.equal(state.count,1);assert.equal(state.pager.hidden,true);
    assert.ok(rows.every(r=>!r.classList.contains('hud-page-hidden')));

    const a=new Box('section',12,[new Box('list',0,Array.from({length:4},()=>new Box('row',18)))]);
    const b=new Box('draft',28),hidden=new Box('draft',28);hidden.hidden=true;
    const race=new Box('panel',50,[a,b,hidden]),raceState={index:0,count:1};
    fitHudPanel(race,110,raceState,()=>{});
    assert.ok(raceState.count>1);assert.equal(hidden.hidden,true);
    fitHudPanel(race,300,raceState,()=>{});
    assert.equal(raceState.count,1);assert.equal(hidden.hidden,true);
    assert.ok(!a.classList.contains('hud-page-hidden')&&!b.classList.contains('hud-page-hidden'));
  }finally{globalThis.document=previousDocument;globalThis.getComputedStyle=previousStyle;}
});

test('dock and offline shell use the paged layout without nested panel scrolling',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const css=read('assets/ride-hud-layout.css'),js=read('assets/ride-hud-layout.js'),sw=read('sw.js'),html=read('ride.html');
  assert.match(css,/#rideHudDock :is\(#pacerPanel, \.race-hud\)\s*\{[^}]*overflow: visible !important/);
  assert.match(js,/fitHudPanel\(panel,available,state,scheduleFit\)/);
  assert.ok(js.includes('./ride-hud-pagination.mjs?v=1')&&sw.includes('/assets/ride-hud-pagination.mjs?v=1'));
  assert.ok(html.includes('/assets/ride-hud-layout.js?v=10')&&sw.includes('/assets/ride-hud-layout.js?v=10'));
});
