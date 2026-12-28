import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placePinePond} from '../assets/pine-pond-placement.mjs';

const frame={x:0,z:0,tx:1,tz:0};
const spec={side:1,offsetMeters:54,radiusAlongMeters:48,radiusAcrossMeters:30};
const line=(id,z)=>[{segmentId:id,kind:'trail',x:-100,z},{segmentId:id,kind:'trail',x:100,z}];

test('preserves a clear original basin and its orientation',()=>{
  const pond=placePinePond(frame,spec,line('original',0));
  assert.equal(pond.x,0);
  assert.equal(pond.z,54);
  assert.deepEqual([pond.tx,pond.tz,pond.nx,pond.nz],[1,0,-0,1]);
});

test('moves the basin when a distant switchback crosses its protected shore',()=>{
  const roads=[...line('original',0),...line('switchback',54)];
  const pond=placePinePond(frame,spec,roads);
  assert.ok(pond);
  assert.notDeepEqual([pond.x,pond.z],[0,54]);
  // Both full line segments, including the space between endpoints, are protected.
  for(const z of [0,54]){
    const dx=Math.max(0,Math.abs(pond.x)-100);
    const normalized=Math.hypot(dx/(48*1.2+6.5*48/30),Math.abs(z-pond.z)/(30*1.2+6.5));
    assert.ok(normalized>1);
  }
});

test('never places a basin on forbidden land or joins separate road segments',()=>{
  assert.equal(placePinePond(frame,spec,[],()=>false),null);
  assert.equal(placePinePond(null,spec,[]),null);
  const separate=[{segmentId:'a',x:-100,z:54},{segmentId:'b',x:100,z:54}];
  assert.equal(placePinePond(frame,spec,separate).z,54);
});

// Independent exhaustive reference from the pre-optimization placement contract.
// Keep the decorative basin and its protected shore clear of every road, including
// neighbouring switchbacks that are far away in route distance.
function originalPond(frame, spec, samples, landAt = () => true) {
  if (!frame || !spec || !Array.isArray(samples)) return null;
  const {tx,tz}=frame, side=spec.side < 0 ? -1 : 1;
  const a=spec.radiusAlongMeters,b=spec.radiusAcrossMeters;
  if (![frame.x,frame.z,tx,tz,a,b,spec.offsetMeters].every(Number.isFinite)||a<=0||b<=0) return null;
  const nx=-tz*side,nz=tx*side;
  // The habitat protection extends to 1.2 times the visible basin. Expand
  // conservatively by the road width and a further four metres of verge.
  const radius=Math.max(a,b)*(1.2+9/Math.min(a,b));
  const nearby=[];
  for(let i=0;i<samples.length-1;i++){
    const p=samples[i],q=samples[i+1];
    if(!p||!q||!p.segmentId||p.segmentId!==q.segmentId||p.kind==='sand')continue;
    if(Math.min(p.x,q.x)>frame.x+650||Math.max(p.x,q.x)<frame.x-650||
       Math.min(p.z,q.z)>frame.z+650||Math.max(p.z,q.z)<frame.z-650)continue;
    nearby.push([p,q,p.kind==='trail'?6.5:9]);
  }
  const candidates=[];
  for(let along=-360;along<=360;along+=12){
    for(let offset=spec.offsetMeters-48;offset<=spec.offsetMeters+360;offset+=12){
      candidates.push({along,offset,score:along*along+(offset-spec.offsetMeters)**2});
    }
  }
  candidates.sort((u,v)=>u.score-v.score||Math.abs(u.along)-Math.abs(v.along)||v.offset-u.offset);
  for(const {along,offset} of candidates){
    const x=frame.x+tx*along+nx*offset,z=frame.z+tz*along+nz*offset;
    if(!landAt(x,z))continue;
    let clear=true;
    for(let j=0;j<16&&clear;j++){
      const t=j*Math.PI/8,da=Math.cos(t)*a*1.2,db=Math.sin(t)*b*1.2;
      clear=landAt(x+tx*da+nx*db,z+tz*da+nz*db);
    }
    if(!clear)continue;
    for(const [p,q,margin] of nearby){
      if(Math.min(p.x,q.x)>x+radius||Math.max(p.x,q.x)<x-radius||
         Math.min(p.z,q.z)>z+radius||Math.max(p.z,q.z)<z-radius)continue;
      const scale=1.2+margin/Math.min(a,b);
      const project=r=>[((r.x-x)*tx+(r.z-z)*tz)/(a*scale),((r.x-x)*nx+(r.z-z)*nz)/(b*scale)];
      const u=project(p),v=project(q),dx=v[0]-u[0],dz=v[1]-u[1];
      const t=Math.max(0,Math.min(1,-(u[0]*dx+u[1]*dz)/(dx*dx+dz*dz||1)));
      if((u[0]+t*dx)**2+(u[1]+t*dz)**2<=1){clear=false;break;}
    }
    if(clear)return {...spec,x,z,tx,tz,nx,nz};
  }
  // Never excavate a road when no suitable dry basin is available.
  return null;
}


function denseRoads(frame, count=20, spacing=24){const out=[];for(let i=0;i<count;i++){const z=frame.z+(i-count/2)*spacing,id='dense'+i;for(let x=frame.x-520;x<=frame.x+520;x+=4)out.push({x,z,segmentId:id,kind:i%4===0?'trail':'road'});}return out;}

test('indexed pond selection is exactly the exhaustive original across dense, rotated, negative and boundary cases',()=>{
 const cases=[{frame,spec,samples:line('original',0)}, {frame,spec,samples:[...line('original',0),...line('switchback',54)]}, {frame,spec,samples:denseRoads(frame)},
  {frame:{x:-288,z:96,tx:Math.cos(.7),tz:Math.sin(.7)},spec:{...spec,side:-1,offsetMeters:96},samples:denseRoads({x:-288,z:96},11,42)},
  {frame:{x:96,z:96,tx:1,tz:0},spec:{...spec,offsetMeters:0},samples:[{x:-100000,z:96,segmentId:'long',kind:'road'},{x:100000,z:96,segmentId:'long',kind:'road'}]},
  {frame,spec,samples:[...line('sand',54).map(p=>({...p,kind:'sand'})),{x:NaN,z:0,segmentId:'bad'},{x:100,z:0,segmentId:'bad'}]}];
 for(const c of cases){const before=[],after=[];const land=(log)=>(x,z)=>{log.push([x,z]);return x<c.frame.x+380&&z<c.frame.z+500;};const expected=originalPond(c.frame,c.spec,c.samples,land(before));const actual=placePinePond(c.frame,c.spec,c.samples,land(after));assert.deepEqual(actual,expected);assert.deepEqual(after,before,'candidate and rim land checks preserve exact order');}
});
