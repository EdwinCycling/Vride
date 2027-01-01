// A single presentation lease for the actual shared atmospheric objects.
// Simulation and weather state stay in the host. Native scenes borrow the
// same group, never clone clouds, particles, celestial bodies or materials.
const sceneValid=s=>s?.isScene===true&&typeof s.add==='function';
const finitePosition=p=>p?.isVector3===true&&[p.x,p.y,p.z].every(Number.isFinite);
const cameraValid=c=>c?.isCamera===true&&finitePosition(c.position);
const owns=(parent,object)=>object.parent===parent&&parent.children.filter(c=>c===object).length===1;

export function createSharedSceneWeather({hostScene,group,objects,worldOffset}){
 if(!sceneValid(hostScene)||!group?.isGroup||group.parent||group.children.length||!Array.isArray(objects)||!objects.length||new Set(objects).size!==objects.length)
  throw new TypeError('Expected empty weather group and distinct original objects');
 if(!objects.every(o=>o?.isObject3D&&owns(hostScene,o))||!finitePosition(worldOffset))throw new TypeError('Expected unique host objects and mutable Vector3 weather offset');
 group.name='Shared sky, weather and celestial presentation';hostScene.add(group);group.add(...objects);
 // Only the explicit original atmosphere objects are visual-only. A later
 // unrelated prop parented to the weather group must remain a physical probe.
 for(const object of objects)object.userData.placementVisualOnly=true;
 let owner=hostScene,transfers=0;
 function restore(){
  const changed=group.parent!==hostScene||owner!==hostScene;
  try{if(group.parent!==hostScene)hostScene.add(group);}catch{/* verify below */}
  for(const object of objects)if(object.parent!==group)try{group.add(object);}catch{/* verify below */}
  owner=hostScene;if(changed)transfers++;
  group.position.set(0,0,0);worldOffset.set(0,0,0);
  return owns(hostScene,group)&&objects.every(o=>owns(group,o));
 }
 // Native controllers may release only their own exact scene. An inactive
 // controller must never reclaim another region's original atmosphere.
 function release(scene){if(!sceneValid(scene)||owner!==scene)return false;return restore();}
 function present(scene,localCamera,hostCamera){
  if(!sceneValid(scene)||!cameraValid(localCamera)||!cameraValid(hostCamera)||!owns(owner,group)||!objects.every(o=>owns(group,o))){restore();return false;}
  if(scene===hostScene)return restore();
  try{
   if(scene!==owner){scene.add(group);if(!owns(scene,group))throw Error('Weather presentation ownership failed');owner=scene;transfers++;}
   worldOffset.copy(hostCamera.position).sub(localCamera.position);group.position.set(-worldOffset.x||0,-worldOffset.y||0,-worldOffset.z||0);
   return true;
  }catch{restore();return false;}
 }
 // Reflection baking may borrow two originals only with the lease at home.
 // Always put them back even if rendering the environment throws.
 function withHostObjects(temporaryScene,borrowed,fn){
  if(!restore()||!sceneValid(temporaryScene)||!borrowed.every(o=>objects.includes(o)&&owns(group,o)))throw Error('Invalid weather reflection borrow');
  try{temporaryScene.add(...borrowed);return fn();}
  finally{for(const object of borrowed)if(object.parent!==group)group.add(object);}
 }
 return {present,restore,release,withHostObjects,diagnostics:()=>({owner:owner===hostScene?'host':'native',transfers,valid:owns(owner,group)&&objects.every(o=>owns(group,o)),count:objects.length,offset:worldOffset.toArray()})};
}
