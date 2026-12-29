// Reusable metre-gauge railway infrastructure. Instances are positioned by each route.
export function createRailwayKit(T){
  const materials={
    rail:new T.MeshStandardMaterial({color:0x777b79,metalness:.75,roughness:.36}),
    sleeper:new T.MeshStandardMaterial({color:0x675342,roughness:.95}),
    ballast:new T.MeshStandardMaterial({color:0x817d72,roughness:1}),
    pole:new T.MeshStandardMaterial({color:0x686b63,metalness:.58,roughness:.65}),
    stone:new T.MeshStandardMaterial({color:0x99928a,roughness:1})
  };
  const box=new T.BoxGeometry(1,1,1),cylinder=new T.CylinderGeometry(1,1,1,8);
  const archShape=new T.Shape();
  archShape.moveTo(-.5,0);archShape.lineTo(-.5,1);archShape.lineTo(.5,1);
  archShape.lineTo(.5,0);archShape.lineTo(.32,0);archShape.lineTo(.32,.28);
  archShape.quadraticCurveTo(.32,.89,0,.89);
  archShape.quadraticCurveTo(-.32,.89,-.32,.28);
  archShape.lineTo(-.32,0);archShape.closePath();
  const arch=new T.ExtrudeGeometry(archShape,{depth:1,bevelEnabled:false,curveSegments:8});
  arch.translate(0,0,-.5);
  const wireMaterial=new T.LineBasicMaterial({color:0x615e55});
  return {materials,box,cylinder,arch,wireMaterial};
}
