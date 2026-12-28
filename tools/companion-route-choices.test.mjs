import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompanionRouteChoices} from '../firebase/companion-route-choices.mjs';
test('all junction choices remain reachable through three companion buttons',()=>{
 const menu=createCompanionRouteChoices(),junction={id:'coast-start',choices:
  Array.from({length:6},(_,i)=>({choiceId:'edge-'+i,direction:i%2?'left':'right',label:'Road '+i,default:i===0}))};
 const reached=new Set();
 for(let page=0;page<3;page++){
  const labels=menu.describe(junction);
  for(const side of ['left','straight']){
   assert.ok(labels[side]);assert.ok(menu.choose(side,id=>{reached.add(id);return true;}));
  }
  assert.match(labels.right,/Meer afslagen/);assert.equal(menu.choose('right',()=>false),'page');
 }
 assert.equal(reached.size,6);
 assert.match(menu.describe(junction).right,/1\/3/);
 menu.describe({...junction,id:'other'});assert.match(menu.describe({...junction,id:'other'}).right,/1\/3/);
});
test('legacy direction choices keep their original commands',()=>{
 const menu=createCompanionRouteChoices(),labels=menu.describe({id:'j',choices:[{direction:'right',label:'Road'}]});
 assert.equal(labels.right,'Road');assert.ok(menu.choose('right',id=>id==='right'));
 assert.equal(menu.choose('left',()=>true),false);
});
