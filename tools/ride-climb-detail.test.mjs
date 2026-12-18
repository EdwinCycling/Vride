import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeClimbDetail, climbGradeBand, routePolylineElevation, climbForecastEnd } from '../assets/ride-climb-detail.js';

test('fixed window and current marker with climb and descent colors', () => {
  const d=makeClimbDetail({progress:50,elevationAt: s=>s<=50 ? 50-s*.04 : 48+(s-50)*.07});
  assert.equal(d.points[0].offset,-25);
  assert.equal(d.points.at(-1).offset,100);
  assert.equal(d.points.find(p=>p.offset===0).delta,0);
  assert.equal(climbGradeBand(d.segments[0].grade).key,'green');
  assert.equal(climbGradeBand(d.segments.at(-1).grade).key,'orange-red');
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

test('ROUVY grade colors match the six published swatches and there is no blue for descents',()=> {
  const cases=[
    [-14,'#71E665'],[0,'#71E665'],[.5,'#71E665'],[.6,'#FCCD00'],[2.9,'#FCCD00'],
    [3,'#F78D18'],[5.9,'#F78D18'],[6,'#F04C2C'],[8.9,'#F04C2C'],
    [9,'#E01C36'],[11.9,'#E01C36'],[12,'#AF0049'],[20,'#AF0049']
  ];
  for (const [grade, color] of cases) assert.equal(climbGradeBand(grade).color,color);
  assert.equal(climbGradeBand(null).key,'unknown');
});
