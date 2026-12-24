import {test} from 'node:test';import assert from 'node:assert/strict';
import {createWarmupPowerGate} from '../assets/warmup-cockpit.mjs';
const setup=()=>{const gate=createWarmupPowerGate(),connection={};gate.connect(connection);gate.arm(175);return {gate,connection,power:(at,watts,token=connection)=>gate.observe({connection:token,at,watts}),read:(now,token=connection)=>gate.read({connection:token,now})};};
test('one held high packet never auto-starts, regardless of render frame count or stale time',()=>{
 const f=setup();f.power(10,250);for(let t=10;t<=2600;t+=10){const x=f.read(t);assert.equal(x.ready,false);assert.equal(x.watts,250);}assert.deepEqual(f.read(2611),{watts:null,ready:false});
});
test('only advancing confirmed samples spanning 2 seconds qualify, including exact threshold and actual zero',()=>{
 const f=setup();f.power(10,175);f.power(510,180);f.power(1010,190);f.power(1510,175);assert.equal(f.read(2010).ready,false);f.power(2010,175);assert.deepEqual(f.read(2010),{watts:175,ready:true});f.power(2020,0);assert.deepEqual(f.read(2020),{watts:0,ready:false});
});
test('low packet between render frames, stale gap, and changed threshold reset sustained effort',()=>{
 const f=setup();f.power(10,180);f.power(1010,200);f.power(1200,100);f.power(1300,200);f.power(2010,200);assert.equal(f.read(2010).ready,false);f.power(5000,200);assert.equal(f.read(5000).ready,false);f.gate.arm(190);f.power(5050,210);f.power(6050,210);f.power(7050,210);assert.equal(f.read(7050).ready,true);
});
test('disconnect, reconnect, old-token packet and manual disarm cannot qualify stale values',()=>{
 const f=setup();f.power(10,220);f.power(1010,220);f.gate.connect(null);assert.deepEqual(f.read(1011),{watts:null,ready:false});const next={};f.gate.connect(next);f.power(2010,220);assert.deepEqual(f.read(2010,next),{watts:null,ready:false});f.power(2100,220,next);f.power(3100,220,next);assert.equal(f.read(4100,next).ready,false);f.power(4100,220,next);assert.equal(f.read(4100,next).ready,true);f.gate.disarm();assert.deepEqual(f.read(4100,next),{watts:220,ready:false});
});

test('native ride gate ignores old subscription packets, starts only on sustained observed samples, retains manual start wiring',async()=>{
 const {readFileSync}=await import('node:fs');const {runInNewContext}=await import('node:vm');const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const native=html.slice(html.indexOf('const warmupPowerGate=createWarmupPowerGate()'),html.indexOf('let pedalStartThresholdWatts'))+html.slice(html.indexOf('function updatePedalStartThreshold()'),html.indexOf("$('pedalStartNow').addEventListener('click', startActivityNow)"));
 let now=0;const good={gatt:{connected:true}},wrong={gatt:{connected:true}},bike={dev:good},starts=[];
 const fixture=runInNewContext(native+'\n({connect(token){warmupPowerConnection=token;warmupPowerGate.connect(token);},arm(){warmupPowerGate.arm(175);},packet:recordWarmupPower,read:readWarmupPower,tick:updatePedalStartThreshold})',{createWarmupPowerGate,bike,settings:{startPedalWatts:175},waitingForPedalStart:true,pedalStartThresholdWatts:175,performance:{now:()=>now},renderPedalStartPrompt(){},startActivityNow:trigger=>starts.push(trigger)});
 const token={};fixture.connect(token);fixture.arm();fixture.packet(good,token,250,10);now=2010;fixture.tick();assert.deepEqual(starts,[]);now=2700;fixture.tick();assert.equal(fixture.read().watts,null);
 const replacement={};fixture.connect(replacement);fixture.packet(good,token,300,2800);fixture.packet(wrong,replacement,300,2801);now=2801;assert.equal(fixture.read().watts,null);
 for(const t of [3000,3500,4000,4500,5000]){now=t;fixture.packet(good,replacement,200,t);fixture.tick();}
 assert.deepEqual(starts,['pedal-threshold']);assert.match(html,/\$\('pedalStartNow'\)\.addEventListener\('click', startActivityNow\)/);
});
