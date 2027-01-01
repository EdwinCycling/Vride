// Shared rider headlamp definition and read-only state for a secondary scene.
// Each rendered scene owns its light and target; no reparenting or third light.
export function createRideHeadlamp(T,scene){
 const lamp=new T.SpotLight(0xffedc8,0,45,.29,.72,1.33);
 // Keep the spotlight in the light list. Toggling visibility would recompile
 // every affected material; intensity zero is the off state.
 lamp.name='Ride time bicycle headlamp';lamp.visible=true;
 scene.add(lamp,lamp.target);
 return lamp;
}

export function readRideHeadlamp(lamp){
 return Object.freeze({
  intensity:lamp.intensity,
  color:Object.freeze(lamp.color.toArray()),
  position:Object.freeze(lamp.position.toArray()),
  target:Object.freeze(lamp.target.position.toArray())
 });
}

const finite3=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);

// The local Ventoux scene uses the same horizontal world offset as its
// camera and rider root. Height, beam aim, color and intensity stay exact.
export function syncRideHeadlamp(lamp,state,offset){
 if(!state||!Number.isFinite(state.intensity)||state.intensity<0||
    !finite3(state.color)||!finite3(state.position)||!finite3(state.target)||
    !Array.isArray(offset)||offset.length!==2||!offset.every(Number.isFinite)){
  lamp.intensity=0;
  return false;
 }
 lamp.position.set(state.position[0]-offset[0],state.position[1],state.position[2]-offset[1]);
 lamp.target.position.set(state.target[0]-offset[0],state.target[1],state.target[2]-offset[1]);
 lamp.color.fromArray(state.color);
 lamp.intensity=state.intensity;
 return true;
}
