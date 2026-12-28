const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ride=fs.readFileSync(path.join(__dirname,'..','ride.html'),'utf8');
const moduleLine=ride.match(/^const lowerPordoiModule=(.*);$/m)?.[1];
const guard=ride.match(/^if\(\(lowerPordoiDerived\|\|real\?\.lowerPordoiRelease\).*$/m)?.[0];

test('the landing page can initialize before a real route is selected',async()=>{
  assert.ok(moduleLine);
  const load=new Function('SIM_SELLA_FILLET','real','return (async()=>('+moduleLine+'))()');
  assert.equal(await load(false,null),null);
  assert.equal(await load(true,null),null);
  assert.equal(await load(false,{}),null);
});
test('a rejected Lower Pordoi release still stops the ride',()=>{
  assert.ok(guard);
  const validate=new Function('lowerPordoiDerived','real','lowerPordoiCandidate',guard);
  assert.doesNotThrow(()=>validate(null,null,null));
  assert.doesNotThrow(()=>validate(null,{},null));
  assert.throws(()=>validate(null,{lowerPordoiRelease:true},null),/Lower Pordoi source model rejected/);
  assert.throws(()=>validate({},null,null),/Lower Pordoi source model rejected/);
  assert.doesNotThrow(()=>validate({}, {lowerPordoiRelease:true}, {}));
});