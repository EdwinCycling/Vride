// Reusable stone foundation. Scale and place it to fit the mapped footprint.
export function createBuildingFoundation(T){
  const geometry=new T.BoxGeometry(1,1,1);
  const material=new T.MeshStandardMaterial({color:0x77736a,roughness:1});
  return ()=>new T.Mesh(geometry,material);
}
