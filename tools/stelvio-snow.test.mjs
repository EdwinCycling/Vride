import test from 'node:test';
import assert from 'node:assert/strict';
import {snowFactor,roadSnowCoverage,installStelvioSnow,alpineVergeWidth} from '../assets/stelvio-snow.js';
test('snow starts on verges before edges and increases toward the summit',()=>{
 const slow=[700,820,960,1120,1300].map(y=>snowFactor('stelvio-ai-climb',y));
 assert.equal(slow[0],0);
 assert.ok(slow[1]>0&&slow[1]<slow[2]&&slow[2]<slow[3]&&slow[3]<slow[4]);
 assert.equal(snowFactor('leuven-city-route',1400),0);
 assert.equal(snowFactor('stelvio-ridge-continuation',1120),slow[3]);
});
test('road edges keep all of the central 74% clear and draw no snow on junctions',()=>{
 for (let i=13;i<=87;i++)assert.equal(roadSnowCoverage(i/100,1,1),0);
 assert.equal(roadSnowCoverage(.99,1,1,true),0);
 assert.equal(roadSnowCoverage(.01,.20,1),0);
 assert.ok(roadSnowCoverage(.01,.95,.9)>.3);
});
test('shader keeps road material features and makes no geometry or physics edits',()=>{
 const material={};
 installStelvioSnow(material);
 const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>'};
 material.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/attribute vec2 aStelvioSnow/);
 assert.match(shader.fragmentShader,/vStelvioSnow\.y/);
 assert.match(shader.fragmentShader,/roughnessFactor\s*=/);
 assert.match(shader.fragmentShader,/#include <map_fragment>/);
});

test('Alpine snow verge narrows on high roads and refuses detached outer strips',()=>{
 assert.equal(alpineVergeWidth('stelvio-ai-climb',1210,1207.8,11),0);
 assert.equal(alpineVergeWidth('stelvio-ai-climb',1210,1210.7,11),0);
 assert.equal(alpineVergeWidth('stelvio-ridge-continuation',1210,1209.92,11),3.2);
 assert.equal(alpineVergeWidth('leuven-city-route',26,19,11),11);
});
