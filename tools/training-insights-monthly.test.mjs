import test from 'node:test';
import assert from 'node:assert/strict';
import {monthlyActivityComparison,shiftMonth} from '../assets/training-insights-monthly.mjs';

const ride=(day,type='outdoor',extra={})=>({day,type,movingSeconds:3600,distanceMeters:20000,ascentMeters:100,...extra});
const base={asOfDay:'2026-12-25',scope:{start:'2026-01-01',end:'2027-01-01'},archiveComplete:true};

test('calendar months cross years and respect leap days',()=>{
 assert.equal(shiftMonth('2026-01',-1),'2025-12');assert.equal(shiftMonth('2024-12',2),'2025-02');
 assert.throws(()=>shiftMonth('2026-13',1));
 const m=monthlyActivityComparison({asOfDay:'2024-03-10',scope:{start:'2024-01-01',end:'2024-03-11'},month:'2024-03',archiveComplete:true});
 assert.equal(m.previous,'2024-02');assert.equal(m.previousEnd,'2024-02-29');assert.equal(m.groups[0].points.length,31);
 assert.equal(m.groups[0].points[28].previousDay,'2024-02-29');assert.equal(m.groups[0].points[29].previous,null);
});

test('current cumulative series stops at the selection while previous month runs to its end',()=>{
 const rows=[ride('2026-11-01'),ride('2026-11-30','vride'),ride('2026-12-01'),ride('2026-12-20','indoor'),ride('2026-12-26')];
 const m=monthlyActivityComparison({...base,rows});const all=m.groups[0];
 assert.equal(m.selected,'2026-12');assert.equal(all.totals.time.value,7200);assert.equal(all.priorTotals.time.value,7200);
 assert.equal(all.points[0].current,3600);assert.equal(all.points[24].current,7200);assert.equal(all.points[25].current,null);
 assert.equal(all.points[29].previous,7200);assert.equal(m.groups.find(g=>g.type==='indoor').totals.rides.value,1);
});

test('shared types, partial scope and missing measurements remain distinct',()=>{
 const rows=[ride('2026-12-02'),ride('2026-12-12','outdoor',{movingSeconds:null}),ride('2026-12-15','indoor')];
 const m=monthlyActivityComparison({...base,rows,types:['outdoor'],scope:{start:'2026-12-10',end:'2026-12-21'}}),all=m.groups[0];
 assert.deepEqual(m.groups.map(g=>g.type),['all','outdoor']);assert.equal(m.currentStart,'2026-12-10');assert.equal(m.currentEnd,'2026-12-20');
 assert.equal(all.totals.time.value,null);assert.equal(all.totals.time.complete,false);assert.equal(all.totals.rides.value,1);
 assert.equal(all.points[8].current,null);assert.equal(all.points[9].current,0);assert.equal(all.points[11].current,null);
});

test('incomplete archives and absent sensor values never become measured zero',()=>{
 const m=monthlyActivityComparison({...base,archiveComplete:false,rows:[ride('2026-12-10','outdoor',{ascentMeters:null})],metric:'elevation'});
 assert.equal(m.groups[0].totals.elevation.value,null);assert.equal(m.groups[0].priorTotals.elevation.value,null);
 assert.equal(m.groups[0].totals.rides.value,1);assert.equal(m.groups[0].totals.rides.complete,false);
 assert.equal(m.groups[0].points[9].current,null);
});

test('month selection is clamped to the shared period and invalid scopes fail closed',()=>{
 const m=monthlyActivityComparison({...base,month:'2025-01',scope:{start:'2026-04-15',end:'2026-07-01'}});
 assert.equal(m.selected,'2026-04');assert.deepEqual(m.months,['2026-06','2026-05','2026-04']);
 assert.equal(m.currentStart,'2026-04-15');assert.equal(m.previous,'2026-03');
 assert.throws(()=>monthlyActivityComparison({...base,scope:{start:'2026-02-30',end:'2026-03-01'}}));
});
