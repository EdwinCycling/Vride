// An averaged cut-wall normal must remain in its own triangle's hemisphere.
// A coincident corner can belong to opposite-facing walls or a collapsed band.
// Mixing those normals produces zero/near-zero interpolated vectors, which the
// lit PBR shader may normalize to NaN/Inf and amplify through HDR bloom.
// Preserve all wall positions, UVs and the original terrain material.
export function smoothSimulatedCutNormals(positions, normals, minDot=.25){
 if(positions.length!==normals.length||positions.length%3!==0||!Number.isFinite(minDot)||minDot<0||minDot>=1)throw new Error('Invalid cut wall normals');
 const count=positions.length/3,groups=new Map(),unit=new Float32Array(normals.length),out=new Float32Array(normals.length);
 const key=i=>`${positions[i*3]},${positions[i*3+1]},${positions[i*3+2]}`;
 for(let i=0;i<count;i++){
  const k=3*i,x=normals[k],y=normals[k+1],z=normals[k+2],len=Math.hypot(x,y,z),id=key(i);
  if(Number.isFinite(len)&&len>1e-8){unit[k]=x/len;unit[k+1]=y/len;unit[k+2]=z/len;}
  let group=groups.get(id);if(!group){group=[];groups.set(id,group);}group.push(i);
 }
 for(const ids of groups.values())for(const i of ids){
  const k=i*3;let rx=unit[k],ry=unit[k+1],rz=unit[k+2];
  if(Math.hypot(rx,ry,rz)<1e-6){const first=ids.find(j=>Math.hypot(unit[3*j],unit[3*j+1],unit[3*j+2])>.5);if(first===undefined){out[k+1]=1;continue;}rx=unit[3*first];ry=unit[3*first+1];rz=unit[3*first+2];}
  let x=0,y=0,z=0;
  for(const j of ids){const l=j*3,nx=unit[l],ny=unit[l+1],nz=unit[l+2],dot=rx*nx+ry*ny+rz*nz;if(dot<minDot)continue;const weight=dot*dot;x+=nx*weight;y+=ny*weight;z+=nz*weight;}
  const length=Math.hypot(x,y,z);if(!Number.isFinite(length)||length<1e-8){x=rx;y=ry;z=rz;}else{x/=length;y/=length;z/=length;}
  out[k]=x;out[k+1]=y;out[k+2]=z;
 }
 return out;
}
