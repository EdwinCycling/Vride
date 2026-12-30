// Single measured Flanders north rim cell; shader-only local terrain light.
// DDA follows every edge of the shared fine/coarse triangular source lattice.
const B={x0:9326.08695652174,x1:9391.304347826088,z0:4891.304347826088,z1:4956.521739130436,fineEnd:4968.521739130436};
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u);};
export const FLANDERS_LIGHT_BOUNDS=Object.freeze(B);
export function flandersLocalLightWeight(x,z){return smooth(B.x0,B.x0+10,x)*(1-smooth(B.x1-10,B.x1,x))*smooth(B.z0,B.z0+10,z)*(1-smooth(B.z1,B.fineEnd,z));}
// With planar triangles the ray-to-terrain clearance divided by distance is
// monotone on every segment. Axis and x+z diagonal crossings contain every
// breakpoint, so no narrow ridge is skipped by a fixed-distance approximation.
export function traceFlandersTerrainLight({x,z,sun,grid,ground,foreignAt=()=>false,maxDistance=900}){
 const [dx,dy,dz]=sun??[];if(![x,z,dx,dy,dz,maxDistance].every(Number.isFinite)||dy<=0||Math.abs(Math.hypot(dx,dy,dz)-1)>.001||maxDistance<=0)return null;
 const {x0,z0,step}=grid??{},spacing=step/Math.ceil(step/3.5);if(![x0,z0,spacing].every(Number.isFinite)||spacing<=0)return null;
 const y=ground(x,z);if(!Number.isFinite(y)||foreignAt(x,z))return null;
 const starts=[(x-x0)/spacing,(z-z0)/spacing,(x+z-x0-z0)/spacing],speeds=[dx/spacing,dz/spacing,(dx+dz)/spacing];
 const streams=starts.map((p,i)=>{const v=speeds[i];if(Math.abs(v)<1e-12)return {next:Infinity,interval:Infinity};const n=v>0?Math.floor(p+1e-9)+1:Math.ceil(p-1e-9)-1;return {next:(n-p)/v,interval:1/Math.abs(v)};});
 let prev=0,lit=1,checks=0,minGap=Infinity;
 while(prev<maxDistance-1e-7){const t=Math.min(maxDistance,...streams.map(s=>s.next));if(t<=prev+1e-9){for(const s of streams)if(s.next<=prev+1e-8)s.next+=s.interval;continue;}
  const mid=(t+prev)*.5,xx=x+dx*t,zz=z+dz*t;if(foreignAt(x+dx*mid,z+dz*mid)||foreignAt(xx,zz))return null;
  const h=ground(xx,zz);if(!Number.isFinite(h))return null;const gap=y+3+dy*t-h;minGap=Math.min(minGap,gap);lit=Math.min(lit,gap/t*10);checks++;
  if(lit<=0)return {shade:.42,checks,minGap,occluded:true};
  prev=t;for(const s of streams)if(s.next<=t+1e-8)s.next+=s.interval;
 }
 return {shade:1-.58*(1-clamp(lit)),checks,minGap,occluded:false};
}
export function planFlandersLocalLight({sun,grid,ground,foreignAt}){
 if(!Array.isArray(sun)||sun[1]<=0)return null;const values=[],proof=[];
 for(let j=0;j<3;j++)for(let i=0;i<3;i++){const x=B.x0+(B.x1-B.x0)*i/2,z=B.z0+(B.fineEnd-B.z0)*j/2,r=traceFlandersTerrainLight({x,z,sun,grid,ground,foreignAt});if(!r)return null;values.push(r.shade);proof.push({x,z,...r});}
 return {values,proof,checks:proof.reduce((n,r)=>n+r.checks,0)};
}
export function createFlandersLocalLight({grid,ground,foreignAt,sourceOwner}){
 if(!sourceOwner||!Number.isFinite(sourceOwner((B.x0+B.x1)/2,(B.z0+B.z1)/2)))return null;
 const state={strength:{value:0},values:{value:new Float32Array(9).fill(1)}},goal=new Float32Array(9).fill(1);let previous=null,last=-Infinity,valid=false,record=null;
 return {state,update({sun,camera,dt,now}){
  const dist=Math.hypot(camera.x-(B.x0+B.x1)*.5,camera.z-(B.z0+B.z1)*.5),range=1-smooth(600,800,dist),daylight=smooth(.005,.04,sun[1]);
  const changed=!previous||sun.reduce((v,n,i)=>v+n*previous[i],0)<Math.cos(1.5*Math.PI/180);
  if(range>0&&daylight>0&&changed&&now-last>=500){const start=performance.now(),cells=new Map(),cellForeignAt=(x,z)=>{const i=Math.floor((x-grid.x0)/grid.step),j=Math.floor((z-grid.z0)/grid.step),id=`${i},${j}`;if(!cells.has(id))cells.set(id,foreignAt?.(x,z)??false);return cells.get(id);},plan=planFlandersLocalLight({sun,grid,ground,foreignAt:cellForeignAt});record={sun:[...sun],valid:!!plan,ms:performance.now()-start,plan};previous=[...sun];last=now;valid=!!plan;if(plan)goal.set(plan.values);if(state.strength.value<.001&&plan)state.values.value.set(goal);}
  const blend=1-Math.exp(-Math.max(0,Math.min(.1,dt))*5);for(let i=0;i<9;i++)state.values.value[i]+=(goal[i]-state.values.value[i])*blend;
  const target=valid?range*daylight:0;state.strength.value+=(target-state.strength.value)*blend;
 },audit(){return {strength:state.strength.value,values:[...state.values.value],record};},patch(shader){
  if(!shader.fragmentShader.includes('mix(1., vShade, uSunAmt)')||!shader.fragmentShader.includes('void main() {'))return;
  shader.uniforms.uFlandersLocalStrength=state.strength;shader.uniforms.uFlandersLocalShades=state.values;
  shader.fragmentShader=`uniform float uFlandersLocalStrength; uniform float uFlandersLocalShades[9];\n`+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('mix(1., vShade, uSunAmt)',`mix(1., flandersLocalShade(vTerrainWorld.xz,vShade), uSunAmt)`);
  // Insert after uniforms and before main. Every bound is world-local; no source
  // colors/geometry/old shade arrays touched. Existing shader elsewhere exact.
  const f=`float flandersLocalRow(float u,float a,float b,float c){return u<.5?mix(a,b,u*2.):mix(b,c,(u-.5)*2.);}\nfloat flandersLocalShade(vec2 p,float old){\n if(uFlandersLocalStrength<=.0001||p.x<${B.x0.toFixed(5)}||p.x>${B.x1.toFixed(5)}||p.y<${B.z0.toFixed(5)}||p.y>${B.fineEnd.toFixed(5)})return old;\n float w=smoothstep(${B.x0.toFixed(5)},${(B.x0+10).toFixed(5)},p.x)*(1.-smoothstep(${(B.x1-10).toFixed(5)},${B.x1.toFixed(5)},p.x))*smoothstep(${B.z0.toFixed(5)},${(B.z0+10).toFixed(5)},p.y)*(1.-smoothstep(${B.z1.toFixed(5)},${B.fineEnd.toFixed(5)},p.y));\n vec2 uv=clamp((p-vec2(${B.x0.toFixed(5)},${B.z0.toFixed(5)}))/vec2(${(B.x1-B.x0).toFixed(5)},${(B.fineEnd-B.z0).toFixed(5)}),0.,1.);\n float a=flandersLocalRow(uv.x,uFlandersLocalShades[0],uFlandersLocalShades[1],uFlandersLocalShades[2]);float b=flandersLocalRow(uv.x,uFlandersLocalShades[3],uFlandersLocalShades[4],uFlandersLocalShades[5]);float c=flandersLocalRow(uv.x,uFlandersLocalShades[6],uFlandersLocalShades[7],uFlandersLocalShades[8]);\n return mix(old,flandersLocalRow(uv.y,a,b,c),w*uFlandersLocalStrength);\n}\n`;
  shader.fragmentShader=shader.fragmentShader.replace('void main() {',f+'void main() {');
 }};
}
