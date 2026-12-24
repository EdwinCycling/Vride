import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeOriginalElevationProfile} from '../assets/original-gps-elevation-profile.mjs';
test('observed grade uses actual >=100m vertices and raw ascent only with complete samples',()=>{
 const r=summarizeOriginalElevationProfile([[0,0,-5],[.001,0,0],[.002,0,10],[.003,0,5]]);
 assert.equal(r.pointCoverage,1);assert.equal(r.ascentMeters,15);assert.equal(r.gradeWindowCount,3);assert.ok(r.maxUphillPercent>8&&r.maxUphillPercent<10);assert.ok(r.maxDownhillPercent< -4&&r.maxDownhillPercent> -5);
});
test('partial elevation profiles retain known runs and never join missing gradient/ascent',()=>{
 const r=summarizeOriginalElevationProfile([[0,0,0],[.001,0,5],[.002,0,null],[.003,0,20],[.004,0,10]]);
 assert.equal(r.segments.length,2);assert.equal(r.knownPoints,4);assert.equal(r.ascentMeters,null);assert.equal(r.knownAscentMeters,5);assert.equal(r.gradeWindowCount,2);assert.ok(r.distanceCoverage>=.49&&r.distanceCoverage<=.51);
 const no=summarizeOriginalElevationProfile([[0,0,null],[.001,0,null]]);assert.equal(no.maxUphillPercent,null);assert.equal(no.ascentMeters,null);assert.equal(no.segments.length,0);
});
test('very short noisy GPS points cannot create a large grade window',()=>{
 const r=summarizeOriginalElevationProfile([[0,0,0],[.00001,0,20],[.00002,0,40]]);
 assert.equal(r.gradeWindowCount,0);assert.equal(r.maxUphillPercent,null);
});
