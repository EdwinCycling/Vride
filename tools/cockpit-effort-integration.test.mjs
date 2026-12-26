import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
test('cockpit lever and HUD use actual speed trim not grade, fixed QA override or trainer commands',()=>{assert.match(html,/const speedBeforeCornerTrim=st\.v;/);assert.match(html,/st\.v = trimRideCornerSpeed\(st\.v, rideCornerPreview\.maxSpeed, dt, dt>0\?\(st\.v-v\)\/dt:0\)/);assert.match(html,/const speedAfterCornerTrim=st\.v;/);assert.match(html,/actualCornerTrimDecel=\(bikeAdvancing&&!TRACK_ROUTE&&SCENERY===null&&\!\(testTrainerEnabled&&localTestSpeedMps!==null\)/);assert.match(html,/cornerTrimDecel:actualCornerTrimDecel/);assert.match(html,/speedBeforeTrim:speedBeforeCornerTrim,speedAfterTrim:speedAfterCornerTrim/);assert.match(html,/lever\.rotation\.x=-\.26\*cockpitMotion\.brakeLever/);assert.match(html,/cornerBrakeHud/);});
test('visual cue uses configured zones and fresh telemetry in POV only',()=>{
 assert.match(html,/cockpitPowerFresh=telemetry\.trainerPowerSeen&&Number\.isFinite\(telemetry\.live\.power\)&&isCockpitTelemetryFresh\(cockpitNow,telemetry\.wattsAt,rawDt\)/);
 assert.match(html,/cockpitCadenceFresh=isCockpitTelemetryFresh\(cockpitNow,telemetry\.warmupCadenceAt,rawDt/);
 assert.match(html,/powerZoneBounds:zoneThresholds\('power'\)/);
 assert.match(html,/cadence:cockpitCadenceFresh\?telemetry\.warmupCadenceSample:null/);
 assert.match(html,/cadence:cockpitCadenceFresh\?telemetry\.warmupCadenceSample:null,dt:rawDt/);
 assert.match(html,/active:bikeAdvancing,cockpit:cameraViewIndex===0,reducedMotion:cockpitReduceMotion\.matches/);
 assert.match(html,/standingMode:settings\.standingMode/);
 assert.match(html,/id="standingModeSetting"/);
 assert.match(html,/\$\('standingModeSetting'\)\.onchange/);
 assert.match(html,/rig\.position\.set\(cockpitMotion\.positionX,-\.33\+cockpitMotion\.lift,-\.5\+cockpitMotion\.closer\)/);
 assert.match(html,/rig\.rotation\.set\(0,cockpitMotion\.yaw,cockpitMotion\.roll\)/);
 assert.equal((html.match(/camera\.rotateZ\(-lean\)/g)||[]).length,1);
});
