const attributes=[
 ['position','positions',3], ['uv','uv',2], ['color','colors',3],
 ['aMix','mix',2], ['aShade','shade',1], ['normal','normals',3]
];

// The world worker emits a fixed tile topology. Alternate two GPU allocations
// so a moving tile normally updates the slot not used by the last draw.
export function createTerrainPatchBuffers(THREE){
 const slots=[null,null];
 let current=1;
 return {
  update(data){
   current=1-current;
   let geometry=slots[current];
   if(!geometry){
    geometry=new THREE.BufferGeometry();
    for(const [name,source,n] of attributes){
     geometry.setAttribute(name,new THREE.BufferAttribute(data[source],n).setUsage(THREE.DynamicDrawUsage));
    }
    geometry.setIndex(new THREE.BufferAttribute(data.indices,1));
    slots[current]=geometry;
   }else{
    for(const [name,source] of attributes){
     const attr=geometry.attributes[name];
     attr.array.set(data[source]);
     attr.needsUpdate=true;
    }
   }
   return geometry;
  }
 };
}
