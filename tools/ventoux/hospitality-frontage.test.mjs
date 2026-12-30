import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mappedHospitalityFrontages,frontageFacesRoad,hospitalityFrontagePalette} from '../../assets/landscape-objects/hospitality-frontage.mjs';
const box=(id,x=0,z=0,tags={building:'yes'})=>({osmId:id,kind:'building',tags,ring:[[x,z],[x+10,z],[x+10,z+10],[x,z+10],[x,z]]});
const poi=(id,x,z,name='Cafe Test',amenity='cafe')=>({osmId:id,point:[x,z],tags:{name,amenity}});
test('single strictly interior mapped named source point and footprint only',()=>{
 const f=box('10');const original=JSON.stringify(f);
 const map=mappedHospitalityFrontages([f],[poi('11',4,4),poi('12',14,14)]);
 assert.deepEqual(map.get('10'),{buildingId:'10',poiId:'11',kind:'cafe',name:'Cafe Test',point:[4,4]});
 assert.equal(JSON.stringify(f),original);
 for(const p of [poi('13',0,4),poi('13',.05,4),poi('13',4,4,'','cafe'),poi('13',4,4,'Foo','school')])assert.equal(mappedHospitalityFrontages([f],[p]).size,0);
});
test('reject overlapping footprint, multiple source points and conflicting building identity',()=>{
 assert.equal(mappedHospitalityFrontages([box('1'),box('2',2,2)],[poi('3',4,4)]).size,0);
 assert.equal(mappedHospitalityFrontages([box('1'),box('2',2,2)],[poi('3',2.05,4)]).size,0);
 assert.equal(mappedHospitalityFrontages([box('1'),box('2',2,2)],[poi('3',2,4)]).size,0);
 assert.equal(mappedHospitalityFrontages([box('1')],[poi('2',4,4),poi('3',7,7,'Hotel Test')]).size,0);
 assert.equal(mappedHospitalityFrontages([box('1')],[poi('2',4,4),poi('3',7,7,'Mapped school','school')]).size,0);
 for(const tags of [{building:'yes',name:'Actual mapped house'},{building:'yes',amenity:'restaurant'},{building:'church'},{building:'yes',shop:'bakery'}])
  assert.equal(mappedHospitalityFrontages([box('1',0,0,tags)],[poi('2',4,4)]).size,0);
});
test('source points in real Ventoux data recover visible exact named businesses, no invented terrace',()=>{
 const data=JSON.parse(fs.readFileSync(new URL('../../assets/ventoux-runtime/compiled/compiled.json',import.meta.url)));
 const map=mappedHospitalityFrontages(data.features,data.pois);
 for(const [id,poiId,name] of [['83907467','10163864517','Restaurant le Grillon'],['83907552','569624779',"Portail De L'Olivier"],['870538722','13186660642','Le Flandrien']]){
  const m=map.get(id);assert.ok(m,id);assert.equal(m.poiId,poiId);assert.equal(m.name,name);assert.deepEqual(m.point,data.pois.find(p=>p.osmId===poiId).point);
 }
 assert.equal(new Set([...map.values()].map(x=>x.poiId)).size,map.size);
 assert.ok([...map.values()].every(x=>!Object.hasOwn(x,'terrace')&&!Object.hasOwn(x,'outdoor_seating')));
});
test('frontage visible side must face actual road and palette is stable by type',()=>{
 assert.ok(frontageFacesRoad(0,0,1,0,{x:10,z:0,distance:10}));
 assert.ok(!frontageFacesRoad(0,0,-1,0,{x:10,z:0,distance:10}));
 assert.ok(!frontageFacesRoad(0,0,1,0,{x:0,z:30,distance:30}));
 assert.ok(!frontageFacesRoad(0,0,1,0,{x:36,z:0,distance:36}));
 for(const kind of ['restaurant','cafe','bar','hotel'])assert.deepEqual(hospitalityFrontagePalette(kind),hospitalityFrontagePalette(kind));
 assert.notDeepEqual(hospitalityFrontagePalette('restaurant'),hospitalityFrontagePalette('cafe'));
});
