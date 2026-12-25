import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ATLAS_STANDALONE_COURSES, atlasStandaloneSearch, readAtlasStandalone, FEATURED_WORLD_ROUTES} from '../assets/world-atlas-picker.js';

test('Atlas standalone shortcuts are explicitly separate from Tidefold network geometry',()=>{
  assert.deepEqual(ATLAS_STANDALONE_COURSES.map(c=>c.id),[]);
  for (const course of ATLAS_STANDALONE_COURSES) {
    assert.equal(readAtlasStandalone(atlasStandaloneSearch(course.id)),course);
    assert.ok(!FEATURED_WORLD_ROUTES.some(entry=>entry.id===course.id));
    assert.match(course.tag,/^Standalone /);
  }
  assert.equal(atlasStandaloneSearch('gardena'),null);
  assert.equal(readAtlasStandalone('?course=world&via=atlas&direction=reverse'),null);
  assert.equal(readAtlasStandalone('?course=leckhampton'),null);
  assert.equal(readAtlasStandalone('?course=valley&via=elsewhere'),null);
  assert.ok(FEATURED_WORLD_ROUTES.some(entry=>entry.id==='alpine-valley'));
  assert.equal(atlasStandaloneSearch('valley'),null);
  assert.ok(FEATURED_WORLD_ROUTES.some(entry=>entry.id==='leckhampton'));
  assert.equal(atlasStandaloneSearch('leckhampton'),null);
});

test('Atlas entry keeps native route selection, normal start and no standalone graph or legacy tile removal',()=>{
  const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
  assert.match(html,/data-route=""[\s\S]{0,150}<strong>Alpine Valley<\/strong>/);
  assert.match(html,/data-route="leckhampton"/);
  assert.match(html,/data-route="gardena"/);
  assert.match(html,/return keepLocalTestTrainer\(atlas\)/);
  assert.match(html,/else if\(readAtlasStandalone\(location.search\)\?\.id===selectedAtlasStandalone\) openWorldMapDialog/);
});

test('connected featured circuits are labelled as world circuits, not standalone rides',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(html,/<h3 id="worldFeaturedTitle" data-i18n="Choose a world circuit">Choose a world circuit<\/h3>/);
 assert.match(html,/<strong>Alpine Valley<\/strong><span>Standalone 3D demo course<\/span><span>Free ride \(not connected to the World Map\)<\/span>/);
 assert.match(html,/id="indoorExtraRoutesDialog"[\s\S]{0,800}Losse GPX- en terreinritten zijn niet aangesloten op de Wereldkaart/);
 assert.doesNotMatch(html,/libraryRows=\[[^\]]*\bvalley\b[^\]]*\]/);
 assert.match(html,/Niet de volledige Sellaronda\./);
 assert.match(html,/const french=QA_SECTIONS\?/);
});
