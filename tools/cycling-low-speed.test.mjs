import test from 'node:test'; import assert from 'node:assert/strict'; import {pedalDrivingForceN} from '../assets/cycling-physics.js';
test('a rider can restart on steep sand when power exceeds resistance',()=>{const opposingForce=80*9.81*(.15+.025);assert.ok(pedalDrivingForceN(160,0)>opposingForce);assert.equal(pedalDrivingForceN(0,0),0);assert.equal(pedalDrivingForceN(200,5),40);});
