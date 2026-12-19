import test from 'node:test';
import assert from 'node:assert/strict';
import {mountRideHistory} from '../assets/ride-history-ui.js';
class Element {
  children=[]; attributes={}; value=''; hidden=false; classes=new Set();
  classList={add:k=>this.classes.add(k), remove:k=>this.classes.delete(k), toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)};
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
  setAttribute(k,v){this.attributes[k]=v}
  addEventListener(){}
  focus(){}
  showModal(){this.open=true}
  close(){this.open=false}
  querySelector(sel){return this.children.find(x=>sel==='button'?x.type==='button':x.className===sel.slice(1));}
}
test('year shows twelve month grids, month cards open rides and overflow filters the day',()=>{
 const nodes=new Map();
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
 globalThis.document={createElement:()=>new Element(),getElementById:get,addEventListener(){}};
 globalThis.Option=class {};
 globalThis.requestAnimationFrame=fn=>fn();
 const dialog=new Element();dialog.querySelector=id=>get(id.slice(1));
 const now=new Date(), rows=[0,1,2].map(i=>({id:'ride'+i,routeName:'Route '+i,startedAt:new Date(now.getFullYear(),now.getMonth(),8,10+i).toISOString(),distanceMeters:10000}));
 let selected;
 const ui=mountRideHistory({dialog,getRides:()=>rows,openRide:r=>selected=r.id,deleteRide:()=>{},t:s=>s,language:()=> 'nl-NL'});
 ui.open();get('historyYearMode').onclick();
 const year=get('historyCalendarDays');assert.equal(year.children.length,12);
 const month=year.children[now.getMonth()];assert.ok(month.children[1].children.length>=35);assert.ok(month.children[1].children.some(x=>x.className.includes('has-rides')));
 month.onclick();assert.equal(year.children.slice(0,7).every(x=>x.className==='history-day-label'),true);
 const day=year.children.find(x=>x.className?.includes('has-rides'));const [num,first,second,more]=day.children;
 assert.equal(num.textContent,'8');assert.equal(first.className,'history-ride-chip');assert.equal(second.className,'history-ride-chip');assert.equal(more.textContent,'+1');
 first.onclick();assert.equal(selected,'ride2');more.onclick();assert.equal(get('historyClearDay').hidden,false);assert.equal(get('launcherActivityHistory').children.length,3);
});
