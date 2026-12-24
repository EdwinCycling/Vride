import test from 'node:test';
import assert from 'node:assert/strict';
import {mountRideHistory} from '../assets/ride-history-ui.js';
class Element {
 children=[];attributes={};value='';hidden=false;classes=new Set();
 classList={add:k=>this.classes.add(k),remove:k=>this.classes.delete(k),toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)};
 append(...n){this.children.push(...n)} replaceChildren(...n){this.children=n} setAttribute(k,v){this.attributes[k]=v} addEventListener(){} focus(){} showModal(){this.open=true} close(){this.open=false}
 querySelector(sel){return this.children.find(x=>sel==='button'?x.type==='button':x.className===sel.slice(1))}
}
test('calendar year selection keeps current and prior summary totals and period links valid',()=>{
 const nodes=new Map(), get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
 globalThis.document={createElement:()=>new Element(),getElementById:get,addEventListener(){}};
 globalThis.Option=class{};globalThis.requestAnimationFrame=fn=>fn();
 const dialog=new Element();dialog.querySelector=id=>get(id.slice(1));const now=new Date(), y=now.getFullYear();
 const rows=[{id:'ride-current',routeName:'Current',startedAt:new Date(y,0,10,12).toISOString(),distanceMeters:10000,durationSeconds:1200},{id:'strava-export-1',source:'strava-export',rideType:'indoor',routeName:'Past',startedAt:new Date(y-1,0,10,12).toISOString(),distanceMeters:30000,durationSeconds:3600}];
 const tr=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 const ui=mountRideHistory({dialog,getRides:()=>rows,openRide:()=>{},deleteRide:()=>{},t:tr,language:()=> 'en-US'});ui.open();
 get('historyYearSelect').value=String(y);get('historyYearSelect').onchange();
 const cards=get('historyTotals').children;
 assert.equal(cards[3].children[1].textContent,'30.0 km');
 cards[3].onclick();
 assert.equal(get('historyYearSelect').value,'');
 assert.equal(get('historyPeriod').value,'previousYear');
 assert.equal(get('launcherActivityHistory').children.length,1);
});
