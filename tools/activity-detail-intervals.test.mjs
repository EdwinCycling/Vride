import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarizeDetailInterval, renderIntervalButtons, connectDetailIntervals} from '../assets/activity-detail-intervals.mjs';
import {renderRideDetail} from '../assets/activity-detail-dashboard.js';

test('interval averages interpolate boundaries and retain measured zero', () => {
  const rows = [
    {elapsed:0,distanceMeters:0,power:0,speed:30,heartRate:0,cadence:80},
    {elapsed:10,distanceMeters:100,power:200,speed:40,heartRate:140,cadence:100},
    {elapsed:20,distanceMeters:200,power:300,speed:40,heartRate:160,cadence:100}
  ];
  const stats = summarizeDetailInterval(rows, 5, 15);
  assert.equal(stats.duration,10);
  assert.equal(stats.distance,100);
  assert.equal(stats.averages.power,187.5);
  assert.equal(stats.averages.speed,38.75);
  assert.equal(stats.averages.heartRate,145);
  assert.equal(stats.partial,true);
});

test('intervals never bridge gaps, distance resets or recording segments', () => {
  const rows = [
    {elapsed:0,distanceMeters:0,power:100,segment:1},
    {elapsed:5,distanceMeters:50,power:100,segment:1},
    {elapsed:10,distanceMeters:100,power:500,segment:2},
    {elapsed:30,distanceMeters:300,power:500,segment:2},
    {elapsed:35,distanceMeters:10,power:500,segment:2}
  ];
  const stats = summarizeDetailInterval(rows,0,35);
  assert.equal(stats.averages.power,300);
  assert.equal(stats.distance,null);
  assert.equal(stats.partial,true);
  assert.equal(summarizeDetailInterval(rows,10,5).duration,0);
});

test('rendered cards have distinct accessible targets for each interval kind', () => {
  const html = renderIntervalButtons('climb',[{},{}],()=>'<strong>Hill</strong>',s=>s,s=>s);
  assert.match(html,/data-effort="climb:0" aria-pressed="false" aria-controls="detail-interval-climb"/);
  assert.match(html,/data-effort="climb:1"/);
  assert.match(html,/id="detail-interval-climb"[^>]+hidden/);
});

test('ride detail renders distance and climb cards with chart bands', () => {
  const samples = Array.from({length:1201},(_,elapsed)=>({
    elapsed,distanceMeters:elapsed*10,elevation:elapsed*.3,power:200,speed:36,heartRate:140,cadence:90
  }));
  const root = {innerHTML:'',insertAdjacentHTML(position,html){this.extra=html;},
    querySelector(){return {value:'0',addEventListener(){}};},querySelectorAll(){return [];}};
  renderRideDetail(root,{source:'vride',samples,durationSeconds:1200},{t:s=>s});
  assert.match(root.innerHTML,/data-effort="power:0"/);
  assert.match(root.innerHTML,/data-detail-band/);
  assert.match(root.extra,/data-effort="distance:0"/);
  assert.match(root.extra,/data-effort="climb:0"/);
});
