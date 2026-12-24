import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {runInNewContext} from 'node:vm';import {encodeTacxTrackResistance,encodeTacxUserConfiguration} from '../assets/tacx-fec.mjs';import {trainerGradeTarget,nextTrainerGrade} from '../assets/ride-load-transition.js';import {aerodynamicDragForceN} from '../assets/cycling-physics.js';
const src=await readFile(new URL('../ride.html',import.meta.url),'utf8'),sim=runInNewContext(src.match(/function simParams\([^\n]*\) \{[\s\S]*?\n\}/)[0]+'\nsimParams',{OP_SIM:0x11});
function decodeCfg(b){return {riderKg:(b[5]+256*b[6])*.01,bikeKg:((b[8]>>4)+(b[9]<<4))*.05,wheelMm:b[10]*10+(b[8]&15),offset:b[8]&15};}
test('steady quoted 10 percent, FTMS and Tacx track command encode matching grade, no double scaling',()=>{for(const [g,h,expected] of [[10,1,10],[6,1,6],[10,.8,8],[10,.5,5]]){const target=trainerGradeTarget(g,h),a=sim(target,{crr:.004},0),f=encodeTacxTrackResistance(target,.004);assert.equal(a.getInt16(3,true)/100,expected);assert.equal((f[9]+256*f[10]-20000)/100,expected);assert.equal(a.getUint8(5)*.0001,.004);assert.equal(a.getUint8(6),19);assert.equal(a.getInt16(1,true),0);} });
test('ascent slew does not overshoot 6 to 10; falling from 14 produces transient actual > displayed10',()=>{let sent=6,ack=0;for(let i=1;i<=12;i++){sent=nextTrainerGrade({target:10,sent,acknowledgedAt:ack,now:i*250,active:true});ack=i*250;assert(sent<=10);}assert.equal(sent,10);sent=14;ack=0;sent=nextTrainerGrade({target:10,sent,acknowledgedAt:ack,now:250,active:true});assert.equal(sent,13.55);for(let i=2;i<=10;i++){sent=nextTrainerGrade({target:10,sent,acknowledgedAt:(i-1)*250,now:i*250,active:true});}assert.equal(sent,10);});
test('FE-C wheel offset never carries/borrows into neighboring bike-weight nibble',()=>{for(const kg of [5,8,10,12.35])for(const circumference of [1900,2000,2050,2100,2130,2160,2200,2300,2540]){const decoded=decodeCfg(encodeTacxUserConfiguration({riderWeightKg:75,bicycleWeightKg:kg,wheelCircumferenceMm:circumference}));assert.ok(decoded.offset>=0&&decoded.offset<=9,JSON.stringify(decoded));assert.ok(Math.abs(decoded.bikeKg-kg)<.051,JSON.stringify(decoded));assert.ok(Math.abs(decoded.wheelMm-Math.round(circumference/Math.PI))<=1,JSON.stringify(decoded));assert.equal(decoded.riderKg,75);}});
test('physics comparison illustrative at same speed: wind and mass can add resistance without changing grade',()=>{const v=10/3.6,m=83,g=9.81,slope=Math.sin(Math.atan(.1)),p=(kg,wind,crr=.004)=>(kg*g*(slope+crr)+aerodynamicDragForceN(v,wind,0))*v;assert.ok(p(m,5)>p(m,0));assert.ok(p(95,0)>p(m,0));console.log(JSON.stringify({reference:'synthetic 83kg total,10km/h,10% asphalt',noWindWatts:p(m,0),headwind5Watts:p(m,5),headwind10Watts:p(m,10),mass95Watts:p(95,0),gravelWatts:p(m,0,.012),sandWatts:p(m,0,.025)}));});

test('new riders start on 80% grade and 1 Bft; existing explicit Off and saved choices are not overwritten',()=>{
 const store=s=>({getItem:()=>s});
 const h=src.match(/const HILLS_KEY = [\s\S]*?\n\}\)\(\);/)[0];
 const hills=(stored,search='')=>runInNewContext(h+'\nHILLS',{localStorage:store(stored),location:{search},URLSearchParams});
 assert.equal(hills(null),.8);assert.equal(hills(''),.8);assert.equal(hills('invalid'),.8);
 assert.equal(hills('0'),0);assert.equal(hills('100'),1);assert.equal(hills('70'),.7);
 assert.equal(hills('70','?hills=50'),.5);assert.equal(hills('80','?hills=0'),0);
 const settings=src.slice(src.indexOf('const DEFAULT_SETTINGS ='),src.indexOf('let settings = loadSettings();'));
 const wind=stored=>runInNewContext(settings+'\nloadSettings().windBeaufort',{DEFAULT_GRAPHICS_DETAIL:80,HARDWARE_PROFILE:{},migrateGraphicsDetail:()=>80,localStorage:store(stored)});
 assert.equal(wind(null),1);assert.equal(wind('{"windBeaufort":0}'),0);assert.equal(wind('{"windBeaufort":4}'),4);
 assert.match(src,/id="landingHillsValue">80%/);assert.match(src,/id="hillsSettingValue">80%/);
 assert.match(src,/id="landingWindLevel"><option value="0">Off<\/option><option value="1" selected>/);
 assert.match(src,/id="windLevel"><option value="0">Off<\/option><option value="1" selected>/);
});
