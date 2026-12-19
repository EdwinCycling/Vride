import test from 'node:test';
import assert from 'node:assert/strict';
import { opponentBikeLights } from '../assets/ride-time-scene.js';
test('opponent lenses mount on the cockpit and directly beneath the saddle',()=>{
 const {radius,front,rear}=opponentBikeLights;
 assert.ok(radius>=.02&&radius<=.03);
 assert.ok(front.y>=.91&&front.y<=.95&&front.z>.47&&front.z<.60);
 assert.ok(rear.y>=.92&&rear.y<.965&&rear.z<-.399&&rear.z>-.455);
 assert.equal(front.color,0xfff0ce);
 assert.equal(rear.color,0xff5055);
});
