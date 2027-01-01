import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');

// Exercise the actual cockpit construction and visibility expression without WebGL.
class Group {
  constructor(){this.visible=true;this.children=[];this.position={set(){}};}
  add(child){this.children.push(child);child.parent=this;}
}
function cockpit() {
  const start=html.indexOf('const rig = new THREE.Group();');
  const end=html.indexOf('const cockpitEffortMotion=',start);
  assert.ok(start>=0&&end>start);
  const assignments=[...html.matchAll(/\brig\.visible\s*=\s*([^;]+);/g)];
  assert.equal(assignments.length,1,'one shared visibility decision');
  const context=vm.createContext({THREE:{Group},camera:new Group()});
  vm.runInContext(html.slice(start,end)+'camera.add(rig); globalThis.parts={rig,cockpitBarsRig,cockpitWheelRig};',context);
  const decide=vm.runInContext('(cameraViewIndex,SCENERY)=>{'+assignments[0][0]+';return rig.visible;}',context);
  return {...context.parts,camera:context.camera,decide};
}
function shown(node){return node.visible&&(!node.parent||shown(node.parent));}

test('both cockpit assemblies inherit the same camera and scenery visibility',()=>{
  const {rig,cockpitBarsRig,cockpitWheelRig,camera,decide}=cockpit();
  assert.equal(rig.parent,camera);
  assert.equal(cockpitBarsRig.parent,rig);
  assert.equal(cockpitWheelRig.parent,rig);
  for(const scenery of [null,'','scenery','nobars']){
    for(let view=0;view<12;view++){
      const expected=view===0&&scenery!=='nobars';
      assert.equal(decide(view,scenery),expected);
      assert.equal(shown(cockpitBarsRig),expected);
      assert.equal(shown(cockpitWheelRig),expected);
    }
  }
});

test('clean UI keeps the normal cockpit and no independent wheel visibility exists',()=>{
  const {decide}=cockpit();
  assert.equal(decide(0,null),true);
  assert.equal(decide(0,'nobars'),false);
  assert.doesNotMatch(html,/cockpit(?:Wheel|Bars)Rig\.visible\s*=/);
  assert.doesNotMatch(html,/camera\.add\(cockpit(?:Wheel|Bars)Rig\)/);
  assert.match(html,/if \(SCENERY !== null\) setClean\(true\);/);
});
