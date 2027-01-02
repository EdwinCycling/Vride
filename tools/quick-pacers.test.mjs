import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeQuickPacers,quickPacerMarkup,readQuickPacers,changeQuickPacers,quickPacerPreset,focusQuickPacerAction} from '../assets/quick-pacers.mjs';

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

test('editor follows visual keyboard order and preset and focus survive rerendering',()=>{
  const html=quickPacerMarkup(quickPacerPreset());
  const fields=['data-quick-pacer-field="name"','data-quick-pacer-field="watts"','data-quick-pacer-remove=','data-quick-pacer-field="enabled"','data-quick-pacer-field="buddy"'];
  assert(fields.every(field=>html.includes(field)));
  assert.deepEqual(fields.map(field=>html.indexOf(field)),fields.map(field=>html.indexOf(field)).sort((a,b)=>a-b));
  assert.deepEqual(quickPacerPreset().map(p=>p.watts),[160,170,180]);
  let focused='';
  const element=name=>({focus:()=>{focused=name;}});
  const host={querySelectorAll:s=>s.includes('remove')?[element('remove-first'),element('remove-last')]:[element('first'),element('last')],querySelector:s=>element(s.includes('preset')?'preset':'add')};
  for(const [action,expected] of [['add','last'],['remove','remove-last'],['preset','preset']]){
    focusQuickPacerAction(host,action,1);assert.equal(focused,expected);
  }
  focusQuickPacerAction({...host,querySelectorAll:()=>[]},'remove');assert.equal(focused,'add');
});
