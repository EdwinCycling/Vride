import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createIndianaCountryLookup} from '../assets/indiana-countries.mjs';

const square=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];

test('country lookup excludes borders, holes, oceans and overlapping shapes',()=>{
 const lookup=createIndianaCountryLookup([
  ['NL',[[square(0,0,2,2),square(.7,.7,.6,.6)]]],
  ['BE',[[square(1.4,1.4,.5,.5)]]]
 ]);
 assert.equal(lookup('T:4:4'),'NL');
 assert.equal(lookup('T:0:0'),null);
 assert.equal(lookup('T:20:20'),null);
 assert.equal(lookup('T:33:33'),null);
 assert.equal(lookup('T:80:80'),null);
 assert.equal(lookup('not-a-tile'),null);
});

test('country lookup handles boundaries across the antimeridian',()=>{
 const ring=[[179,10],[-179,10],[-179,12],[179,12],[179,10]];
 const lookup=createIndianaCountryLookup([['FJ',[[ring]]]]);
 assert.equal(lookup('T:220:3590'),'FJ');
 assert.equal(lookup('T:220:-3590'),'FJ');
 assert.equal(lookup('T:220:0'),null);
});

test('bundled Natural Earth data identifies inland tiles without network access',()=>{
 const data=JSON.parse(readFileSync(new URL('../assets/geo-public/ne-countries-50m-v1.json',import.meta.url),'utf8'));
 const lookup=createIndianaCountryLookup(data.countries);
 assert.equal(lookup('T:1041:102'),'NL');
 assert.equal(lookup('T:1050:268'),'DE');
 assert.equal(lookup('T:1000:0'),null);
});
