// Dutch flags for the Mountain of Death summit; grounded only on safe non-pavement verge.
export function mountDeathSummitFlags(THREE,scene,{frameAt,ground,nearest,canvas2d}){
 const group=new THREE.Group();group.name='Mountain of Death Dutch summit flags';const [c,g]=canvas2d(96,60);g.fillStyle='#ae1c28';g.fillRect(0,0,96,20);g.fillStyle='#fff';g.fillRect(0,20,96,20);g.fillStyle='#21468b';g.fillRect(0,40,96,20);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 const material=new THREE.MeshStandardMaterial({map:tex,side:THREE.DoubleSide,roughness:.95,metalness:0});const poleMat=new THREE.MeshStandardMaterial({color:0xc9c9c4,roughness:.75});const slots=[];
 for(let s=6630;s<=6785;s+=9){const p=frameAt(s),n=Math.hypot(p.tx,p.tz)||1;for(const sign of [-1,1]){
  for(const off of [5.9,7.3,9.3]){const x=p.x-p.tz/n*off*sign,z=p.z+p.tx/n*off*sign,y=ground(x,z);if(!Number.isFinite(y)||Math.abs(y-p.y)>2.0)continue;const peak=nearest(x,z,15);if(peak&&peak.d<5.4)continue;const dif=[ground(x+.3,z),ground(x,z+.3)].every(h=>Number.isFinite(h)&&Math.abs(h-y)<.24);if(!dif)continue;if(slots.some(q=>Math.hypot(x-q.x,z-q.z)<4.0))continue;
   const flag=new THREE.Group();flag.position.set(x,y,z);flag.rotation.y=Math.atan2(p.tx,p.tz)+sign*.35;const pole=new THREE.Mesh(new THREE.CylinderGeometry(.032,.038,3.8,8),poleMat);pole.position.y=1.9;flag.add(pole);const cloth=new THREE.Mesh(new THREE.PlaneGeometry(1.48,.93,6,3),material);cloth.position.set(.77,3.24,0);const pos=cloth.geometry.attributes.position;for(let i=0;i<pos.count;i++)pos.setZ(i,Math.sin(pos.getX(i)*3.2+s*.01)*.10*(pos.getX(i)+.74));cloth.geometry.computeVertexNormals();flag.add(cloth);group.add(flag);slots.push({x,y,z,station:s});break;
  }
 }}scene.add(group);return {count:slots.length,slots,group};
}
