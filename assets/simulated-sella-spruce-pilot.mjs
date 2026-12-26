import {SPRUCE_PILOT_SOURCE as src} from './simulated-sella-spruce-pilot-source.mjs?v=1';
// Actual horizontal patch source only; never use government DTM to displace road or terrain.
export function planSellaSprucePilot({origin,nearest,ground,clearance,buildings,plants}){
 const fitted=[];
 for(const row of src.roots){const [e,n,h,rotation,variant,widthFactor]=row,x=src.origin[0]+e-origin[0],z=origin[1]-src.origin[1]-n,radius=h*.30*widthFactor,road=nearest(x,z,650);
  if(!road||road.d<65||!Number.isFinite(road.segmentProgressMeters))continue;
  if(buildings.some(({bounds:b})=>x>=b.minX-12&&x<=b.maxX+12&&z>=b.minZ-12&&z<=b.maxZ+12)||plants.some(p=>Math.hypot(x-p.x,z-p.z)<Math.max(7,p.radius+radius))||fitted.some(p=>Math.hypot(x-p.x,z-p.z)<6.49))continue;
  const y=ground(x,z),sample=[[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]];
  if(!sample.every(([a,b])=>Number.isFinite(ground(x+a,z+b))&&clearance(x+a,z+b,2))||Math.hypot(ground(x+4,z)-ground(x-4,z),ground(x,z+4)-ground(x,z-4))/8>.68)continue;
  fitted.push({x,y,z,h,rotation,variant,widthFactor,radius,minRoad:road.d,kind:'conifer'});
 }return fitted;
}
// Fully 3D long-distance geometry, irregular drooping crowns and colored radial layers.
export function makeSellaForestPine(THREE,variant=0){
 const profile=[new THREE.Vector2(.03,1.3)];for(let i=0;i<6;i++){const t=i/5,r=2.65*Math.pow(1-t,.88)+.18,y=1.7+t*7.7;profile.push(new THREE.Vector2(r*.74,y-.30),new THREE.Vector2(r,y),new THREE.Vector2(r*.46,y+.58));}profile.push(new THREE.Vector2(0,10.8));
 const g=new THREE.LatheGeometry(profile,7);const p=g.attributes.position;const col=[],base=new THREE.Color(0x45623b);for(let i=0;i<p.count;i++){const y=p.getY(i),a=Math.atan2(p.getZ(i),p.getX(i)),f=1+.13*Math.cos(a*3+variant*1.6+y*.65)+.08*Math.sin(a*5+y*1.28);p.setXYZ(i,p.getX(i)*f,y,p.getZ(i)*f);const shade=.78+.16*Math.cos(y*2.7+a*2+variant)+.16*(y/10.8);col.push(base.r*shade,base.g*shade,base.b*shade);}g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();g.computeBoundingSphere();return g;
}
