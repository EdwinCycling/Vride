import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeClimbDetail, climbGradeBand, routePolylineElevation, climbForecastEnd, climbDetailScale, climbDetailY } from '../assets/ride-climb-detail.js';

test('fixed window and current marker with climb and descent colors', () => {
  const d=makeClimbDetail({progress:50,elevationAt: s=>s<=50 ? 50-s*.04 : 48+(s-50)*.07});
  assert.equal(d.points[0].offset,-25);
  assert.equal(d.points.at(-1).offset,100);
  assert.equal(d.points.find(p=>p.offset===0).delta,0);
  assert.equal(climbGradeBand(d.segments[0].grade).key,'grade--4');
  assert.equal(climbGradeBand(d.segments.at(-1).grade).key,'grade-7');
  assert.equal(Math.round(d.gradeAhead),7);
  assert.equal(d.ahead,100);
});
test('start and finish clip without phantom distance or sampling outside route', () => {
  const bounds={end:60,elevationAt:s=>{assert.ok(s>=0 && s<=60);return s*.06;}};
  const first=makeClimbDetail({...bounds,progress:0});
  assert.equal(first.points[0].offset,0);
  assert.equal(first.points.at(-1).offset,60);
  const last=makeClimbDetail({...bounds,progress:60});
  assert.equal(last.points[0].offset,-25);
  assert.equal(last.points.at(-1).offset,0);
  assert.equal(last.gradeAhead,null);
});
test('loop seam wraps height correctly and leaves room for the full look-ahead',()=>{
  const points=[{y:0},{y:10},{y:20},{y:10}];
  const elevationAt=distance=>routePolylineElevation(points,400,distance,true);
  assert.ok(Math.abs(elevationAt(-20)-2)<1e-10);
  assert.ok(Math.abs(elevationAt(420)-2)<1e-10);
  assert.equal(routePolylineElevation(points,400,400,false),10);
  const d=makeClimbDetail({progress:398,start:-Infinity,elevationAt});
  assert.equal(d.points[0].offset,-25);
  assert.equal(d.ahead,100);
  assert.ok(d.segments.some(s=>s.grade<0));
  assert.ok(d.segments.some(s=>s.grade>0));
});
test('unselected open-road branch does not guess beyond junction; known itinerary continues',()=>{
  const state={progressMeters:903,segmentProgressMeters:403,segmentLengthMeters:437,junction:{choices:[{},{}]}};
  assert.equal(climbForecastEnd(state),937);
  assert.equal(climbForecastEnd({...state,junction:{...state.junction,chosenBranch:{edgeId:'left'}}}),Infinity);
  assert.equal(climbForecastEnd({...state,routeDistanceMeters:950}),950);
  assert.equal(climbForecastEnd({...state,junction:{choices:[]}}),Infinity);
});
test('missing elevations stay missing, not a fictional flat road',()=>{
  assert.equal(makeClimbDetail({progress:30,elevationAt:()=>null}),null);
  const d=makeClimbDetail({progress:30,elevationAt:s=>s<=40?150:null});
  assert.equal(d.segments.some(s=>s.to.offset>10),false);
  assert.equal(d.gradeAhead,null);
});

test('every whole grade has its own colour, from blue through green to purple',()=> {
  const colors=Array.from({length:31},(_,i)=>climbGradeBand(i-15).color);
  assert.equal(new Set(colors).size,31);
  assert.equal(colors[0],'#10195f');assert.equal(colors[15],'#4bd36b');assert.equal(colors[30],'#48066d');
  assert.equal(climbGradeBand(-30).color,colors[0]);assert.equal(climbGradeBand(30).color,colors[30]);
  assert.equal(climbGradeBand(null).key,'unknown');
});

test('current grade describes the road under the rider, independently of the 100 m forecast',()=>{
 const d=makeClimbDetail({progress:50,elevationAt:s=>s<=50?s*.1:5+(s-50)*.02});
 assert.ok(Math.abs(d.currentGrade-6)<1e-8);assert.ok(Math.abs(d.gradeAhead-2)<1e-8);
});

test('vertical scale follows the next 100 m and reveals shallow slopes in both directions', () => {
 const profile = grade => makeClimbDetail({progress:50,elevationAt:s=>(s-50)*grade/100});
 for (const grade of [.5, -.5, 2, -2, 15, -15, 30]) {
   const detail=profile(grade), scale=climbDetailScale(detail), delta=detail.points.at(-1).delta;
   assert.ok(scale > Math.abs(delta));
   assert.ok(Math.abs(climbDetailY(delta,65,scale)-climbDetailY(0,65,scale)) > 12);
 }
 assert.ok(climbDetailScale(profile(.5)) < climbDetailScale(profile(10)));
 assert.equal(climbDetailScale({points:[{offset:-25,delta:200},{offset:0,delta:0},{offset:100,delta:0}]}),.25);
 assert.equal(climbDetailScale({points:[{offset:0,delta:0},{offset:50,delta:-3},{offset:100,delta:0}]}),4);
});
