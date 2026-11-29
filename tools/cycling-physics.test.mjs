import test from 'node:test';
import assert from 'node:assert/strict';
import { aerodynamicDragForceN, equivalentWindSpeedMps } from '../assets/cycling-physics.js';

function equilibriumSpeed(powerWatts, windAlongMps, windAcrossMps = 0) {
  const massKg = 83, gravity = 9.81, rollingResistance = 0.004;
  let low = 0, high = 30;
  for (let i = 0; i < 90; i++) {
    const speed = (low + high) / 2;
    const driveForce = powerWatts / Math.max(speed, 2);
    const resistance = massKg * gravity * rollingResistance
      + aerodynamicDragForceN(speed, windAlongMps, windAcrossMps);
    if (driveForce > resistance) low = speed;
    else high = speed;
  }
  return (low + high) / 2;
}

test('same power is faster with a tailwind and slower with a headwind or crosswind', () => {
  const calm = equilibriumSpeed(175, 0, 0);
  const tailwind = equilibriumSpeed(175, -10, 0);
  const headwind = equilibriumSpeed(175, 10, 0);
  const crosswind = equilibriumSpeed(175, 0, 10);
  assert.ok(tailwind > calm, `${tailwind.toFixed(2)} m/s should exceed calm ${calm.toFixed(2)} m/s`);
  assert.ok(headwind < calm, `${headwind.toFixed(2)} m/s should be below calm ${calm.toFixed(2)} m/s`);
  assert.ok(crosswind < calm, `${crosswind.toFixed(2)} m/s should be below calm ${calm.toFixed(2)} m/s`);
  assert.equal(
    aerodynamicDragForceN(10, 0, 10),
    aerodynamicDragForceN(10, 0, -10),
    'left and right crosswinds should add equal drag'
  );
});

test('FTMS equivalent wind preserves the game drag force for angled wind', () => {
  for (const [speed, along, across] of [[10, 0, 10], [12, 4, 6], [8, -5, -3], [6, -10, 4]]) {
    const equivalent = equivalentWindSpeedMps(speed, along, across);
    const fullVectorForce = aerodynamicDragForceN(speed, along, across);
    const ftmsForce = aerodynamicDragForceN(speed, equivalent, 0);
    assert.ok(Math.abs(fullVectorForce - ftmsForce) < 1e-10, `${speed}/${along}/${across} wind projection`);
  }
});
