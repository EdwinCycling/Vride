import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeQuickPacers,quickPacerMarkup,readQuickPacers,changeQuickPacers} from '../assets/quick-pacers.mjs';

test('quick profiles are bounded, unique and safely escaped',()=>{
  const rows=normalizeQuickPacers([{id:'a',name:'<Jan>',watts:900,scale:2},{id:'a',name:'Piet',watts:10}]);
  assert.deepEqual(rows.map(p=>p.watts),[800,50]);
  assert.equal(rows[0].scale,1.35);
  assert.notEqual(rows[0].id,rows[1].id);
  const html=quickPacerMarkup(rows,{open:true,disabled:true});
  assert.match(html,/&lt;Jan&gt;/);assert.match(html,/<fieldset disabled>/);assert.match(html,/<details[^>]+ open>/);
});

test('quick editor preserves scale and supports adding and removing up to five',()=>{
  const row={dataset:{quickPacerId:'a',scale:'1.2'},querySelector:s=>({checked:true,value:s.includes('name')?'Jan':'170'})};
  const profiles=readQuickPacers({querySelectorAll:()=>[row]});
  assert.equal(profiles[0].scale,1.2);assert.equal(profiles[0].watts,170);
  const add={matches:s=>s.includes('add')},remove={matches:s=>s.includes('remove'),dataset:{quickPacerRemove:'a'}};
  const two=changeQuickPacers(add,profiles,()=> 'b');assert.equal(two.length,2);
  assert.deepEqual(changeQuickPacers(remove,two).map(p=>p.id),['b']);
  assert.equal(changeQuickPacers(add,Array.from({length:5},(_,i)=>({id:'p'+i}))).length,5);
});
