import test from 'node:test';import assert from'node:assert/strict';import{buildPineStream}from'../assets/pine-stream.js';
const b={x:83,z:24,tx:.6,tz:.8,streamWidthMeters:28,deckLengthMeters:4.6,waterDropMeters:.72};
for(const [name,ground] of Object.entries({flat:()=>8,ridge:(x,z)=>8+(x-83)*.83-(z-24)*.29,ditch:(x,z)=>5+.13*Math.abs(z-24)+.11*Math.sin(x*.3)}))test(`Pine bridge stream: narrow, bed-bound ribbon on ${name}`,()=>{
 const road=10,mesh=buildPineStream(b,ground,road);assert.ok(mesh.position.length>100);const rows=[];for(let i=0;i<mesh.position.length;i+=6){const [x,y,z,xx,yy,zz]=mesh.position.slice(i,i+6);rows.push(Math.hypot(x-xx,z-zz));for(const [a,h,c] of [[x,y,z],[xx,yy,zz]]){assert.ok(h<=road-.7199);assert.ok(h<=ground(a,c)+.051);assert.ok(Number.isFinite(h));}}
 assert.ok(rows[0]<.14&&rows.at(-1)<.14);assert.ok(Math.max(...rows)>1&&Math.max(...rows)<2.6);assert.ok(mesh.index.every(i=>i<2*rows.length));
});
