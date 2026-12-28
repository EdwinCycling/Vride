import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {filterLibraryRoutes,routeCollectionRows} from '../assets/route-library-data.mjs';
import {matchesRouteCountry} from '../assets/route-countries.mjs';

test('regional collections and remaining world rounds use the same filtered catalogue',()=>{
 const routes=[
  {id:'sim-sellaronda-forward',betaPackage:'sellaronda'},
  {id:'sim-marmotte-glandon',betaPackage:'france'},
  {id:'sim-galibier-north',betaPackage:'france'},
  {id:'sim-coast-north',betaPackage:'coast'},
  {id:'flanders-loop',originKey:'world-circuit',type:'circuit'},
  {id:'border-combo',originKey:'world-circuit',type:'collection'},
  {id:'time',originKey:'time-trial',type:'time-trial'}
 ];
 assert.deepEqual(filterLibraryRoutes(routes,{collection:'marmotte'}),[routes[1]]);
 assert.deepEqual(filterLibraryRoutes(routes,{collection:'france'}),[routes[0],routes[1],routes[2]]);
 assert.deepEqual(filterLibraryRoutes(routes,{collection:'alps'}),[routes[0],routes[1],routes[2]]);
 assert.deepEqual(filterLibraryRoutes(routes,{collection:'sellaronda'}),[routes[0]]);
 assert.deepEqual(filterLibraryRoutes(routes,{collection:'world'}),[routes[4],routes[5]]);
 assert.equal(routeCollectionRows(routes,{collection:'world'}).find(g=>g.id==='world').count,2);
 assert.deepEqual(routes.filter(r=>matchesRouteCountry(r,'world-tour')),[routes[4],routes[5],routes[6]]);
 assert.equal(matchesRouteCountry(routes[4],'NL'),false);
});

test('the picker fills the viewport and aligns search and country when space permits',async()=>{
 const css=await readFile(new URL('../assets/route-library.css',import.meta.url),'utf8');
 assert.match(css,/#routeLibraryDialog\{position:fixed;inset:0;[^}]*width:100vw;[^}]*height:100dvh/);
 assert.match(css,/\.route-library \.rl-toolbar\{grid-template-columns:minmax\(0,1fr\) minmax\(180px,260px\)/);
 assert.match(css,/@media\(max-width:680px\)\{[\s\S]*?\.route-library \.rl-toolbar\{grid-template-columns:minmax\(0,1fr\)/);
});
