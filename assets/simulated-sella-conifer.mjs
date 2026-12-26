// A medium-distance, actual 3D spruce volume shared only by the virtual Sella
// scenery. It retains the existing pooled near-tree renderer above this LOD.
// Authored representative silhouette, not a surveyed individual specimen.
export function makeSimulatedSellaPine(THREE,detail=75,{includeTrunk=true,variant=0}={}){
 const high=detail>=65,tiers=high?7:6,branches=high?5:4,radial=high?6:5,positions=[],normals=[],colors=[];
 let seed=18593+variant*7283;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const v=(x,y,z)=>new THREE.Vector3(x,y,z),up=v(0,1,0),palette=[0x395634,0x405e39,0x4c6a42,0x567348,0x354c30,0x617b48];
 function add(geometry,materialColor,seedPhase){const g=geometry.index?geometry.toNonIndexed():geometry,p=g.attributes.position,n=g.attributes.normal,col=new THREE.Color(materialColor);for(let i=0;i<p.count;i++){positions.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i));const factor=.86+.13*Math.sin(p.getX(i)*8+p.getZ(i)*9+seedPhase)+.07*Math.max(0,n.getY(i));colors.push(col.r*factor,col.g*factor,col.b*factor);}if(g!==geometry)g.dispose();geometry.dispose();}
 function spray(a,b,r,color){const d=b.clone().sub(a),len=d.length();if(len<.01)return;const g=new THREE.ConeGeometry(r,len,radial,1),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),theta=Math.atan2(z,x),f=1+.14*Math.sin(theta*3+seed*.000001)+.09*Math.cos(theta*5);p.setXYZ(i,x*f,p.getY(i),z*f);}g.computeVertexNormals();g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,d.normalize()));g.translate(...a.clone().add(b).multiplyScalar(.5).toArray());add(g,color,rand()*6.28);}
 // Narrow irregular central foliage conceals branch roots, not a broad stack
 // of horizontal circular cones. Individual sloping boughs form the edge.
 const profile=[new THREE.Vector2(.03,1.3)];for(let i=0;i<tiers;i++){const t=i/(tiers-1),y=1.65+t*7.55,r=(1.03*Math.pow(1-t,.88)+.16)*(.94+.1*rand());profile.push(new THREE.Vector2(r,y),new THREE.Vector2(r*.74,y+.38));}profile.push(new THREE.Vector2(0,10.8));const core=new THREE.LatheGeometry(profile,high?9:8),cp=core.attributes.position;for(let i=0;i<cp.count;i++){const x=cp.getX(i),z=cp.getZ(i),a=Math.atan2(z,x),f=1+.12*Math.sin(a*7+cp.getY(i)*.83);cp.setXYZ(i,x*f,cp.getY(i),z*f);}core.computeVertexNormals();add(core,0x405c35,1.3);
 if(includeTrunk)add(new THREE.CylinderGeometry(.055,.20,11.02,7).translate(0,5.29,0),0x6a5540,0);
 for(let t=0;t<tiers;t++){
  const f=t/(tiers-1),y=2.1+f*7.42,span=2.85*Math.pow(1-f,.84)+.28,a0=rand()*6.28+t*1.35;
  for(let j=0;j<branches;j++){
   const a=a0+(j+rand()*.28)*Math.PI*2/branches,reach=span*(.75+.24*rand()),root=v(Math.cos(a)*.12,y+.28+rand()*.22,Math.sin(a)*.12),tip=v(Math.cos(a)*reach,y-.15+.5*f+rand()*.39,Math.sin(a)*reach),r=(.53-.27*f)*(.88+.16*rand());
   spray(root,tip,r,palette[(t*3+j)%palette.length]);
   if(high&&j%2===0&&t<tiers-1){const side=a+(j%3===0?-.75:.75),start=root.clone().lerp(tip,.43),end=start.clone().add(v(Math.cos(side)*reach*.63,.32-Math.abs(.16-f),Math.sin(side)*reach*.63));spray(start,end,r*.8,palette[(j+t+2)%palette.length]);}
  }
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeBoundingSphere();geo.computeBoundingBox();return geo;
}
