import test from 'node:test';
import assert from 'node:assert/strict';
import {mountVrideHistory} from '../assets/vride-history-ui.mjs';

class Element {
  constructor(tag='div'){this.tag=tag;this.children=[];this.handlers={};this.textContent='';this.open=false;this.isConnected=true;}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  addEventListener(type,fn){this.handlers[type]=fn;}
  querySelector(key){return this.parts[key]??=new Element();}
  showModal(){this.open=true;}
  close(){this.open=false;this.handlers.close?.();}
}
const ride=(n,extra={})=>({id:'ride-'+String(1700000000000+n),startedAt:new Date(1700000000000+n).toISOString(),
  routeName:'Rit '+n,distanceMeters:1000,durationSeconds:60,samples:[{elapsed:0}],...extra});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('history lists native rides and checkpoints in date order and refreshes owner cloud',async()=>{
  const previous=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};
  try{
    const dialog=new Element();dialog.parts={};let owner='alice',calls=0;
    const a=ride(1),b=ride(2),c=ride(3),strava=ride(4,{source:'strava-export'});
    const ui=mountVrideHistory({dialog,getLocal:()=>[a,strava],getCloud:async uid=>{calls++;assert.equal(uid,'alice');return [b,strava];},
      getCheckpoints:()=>[{ride:c}],getOwner:()=>owner,details:()=>{},exportTcx:async()=>'',sync:async()=>{},remove:()=>{},recover:async()=>{}});
    ui.open();await tick();
    const rows=dialog.querySelector('[data-vrh-list]').children;
    assert.equal(rows.length,3);
    const names=rows.map(row=>row.children[0].children[0].children[0].textContent);
    assert.deepEqual(names,['Rit 3','Rit 2','Rit 1']);
    assert.equal(calls,1);
    owner='bob';ui.render();assert.equal(dialog.querySelector('[data-vrh-list]').children,rows);
    ui.close();assert.equal(dialog.open,false);
  }finally{globalThis.document=previous;}
});
test('late cloud results cannot appear after an account switch',async()=>{
  const previous=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};
  try{
    const dialog=new Element();dialog.parts={};let owner='alice',resolve;
    const ui=mountVrideHistory({dialog,getLocal:()=>[],getCloud:()=>new Promise(r=>resolve=r),getCheckpoints:()=>[],getOwner:()=>owner});
    ui.open();owner='bob';resolve([ride(1)]);await tick();
    assert.equal(dialog.querySelector('[data-vrh-count]').textContent,'0 opgeslagen ritten');
    ui.close();
  }finally{globalThis.document=previous;}
});
test('search filters visible rides without changing saved totals',async()=>{
  const previous=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};
  try{
    const dialog=new Element();dialog.parts={};
    const ui=mountVrideHistory({dialog,getLocal:()=>[ride(1),ride(2)],getCloud:async()=>[],
      getCheckpoints:()=>[],getOwner:()=>null});
    ui.open();
    const search=dialog.querySelector('[data-vrh-search]');
    search.value='RIT 2';search.oninput();
    assert.equal(dialog.querySelector('[data-vrh-list]').children.length,1);
    assert.match(dialog.querySelector('[data-vrh-count]').textContent,/2 opgeslagen ritten.*1 gevonden/);
    search.value='onbekend';search.oninput();
    assert.match(dialog.querySelector('[data-vrh-list]').children[0].textContent,/Geen ritten gevonden/);
    ui.close();
  }finally{globalThis.document=previous;}
});
