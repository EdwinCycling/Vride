import test from 'node:test';
import assert from 'node:assert/strict';
import {FLANDERS_LIGHT_BOUNDS as B,flandersLocalLightWeight,traceFlandersTerrainLight,planFlandersLocalLight,createFlandersLocalLight} from '../assets/flanders-north-local-light.mjs';
const grid={x0:-27000,z0:-27000,step:54000/828};const spacing=grid.step/Math.ceil(grid.step/3.5);
const unit=(x,y,z)=>{const n=Math.hypot(x,y,z);return [x/n,y/n,z/n];};
// Aligned synthetic triangulated source, a narrow ridge exactly one fine grid
// cell wide: a 100m sampling step can skip it, DDA must not.
const slope=(x,z)=>{const u=(x-grid.x0)/spacing,v=(z-grid.z0)/spacing,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;const at=(i,j)=>15*Math.sin(i*.27)*Math.cos(j*.17)+70*Math.max(0,1-Math.abs(i-10600)/2);return a+b<=1?at(i,j)+(at(i+1,j)-at(i,j))*a+(at(i,j+1)-at(i,j))*b:at(i+1,j+1)+(at(i,j+1)-at(i+1,j+1))*(1-a)+(at(i+1,j)-at(i+1,j+1))*(1-b);};
const dense=(x,z,sun,ground)=>{const y=ground(x,z);let lit=1;for(let d=.05;d<=900;d+=.05){lit=Math.min(lit,(y+3+sun[1]*d-ground(x+sun[0]*d,z+sun[2]*d))/d*10);if(lit<=0)return .42;}return 1-.58*(1-Math.max(0,Math.min(1,lit)));};
test('exact lattice crossings match dense reference from diverse sun directions including narrow ridge',()=>{
 for(const angle of [0,.37,1.1,1.57,2.4,3.8,5.6])for(const elev of [.02,.19,.74]){const h=Math.sqrt(1-elev*elev),sun=[Math.cos(angle)*h,elev,Math.sin(angle)*h],x=9338.08,z=4955.97,r=traceFlandersTerrainLight({x,z,sun,grid,ground:slope});assert(r);assert(Math.abs(r.shade-dense(x,z,sun,slope))<.003,JSON.stringify({angle,elev,r}));assert(r.checks<1200);}
});
test('local physical light darkens actual low-sun obstruction, clears high sun and rejects foreign owner/night',()=>{
 const x=(B.x0+B.x1)/2,z=(B.z0+B.z1)/2,ridgeX=grid.x0+Math.round((x+120-grid.x0)/spacing)*spacing;
 const ground=(x,z)=>Math.max(0,50-Math.abs(x-ridgeX)*50/spacing);
 const low=traceFlandersTerrainLight({x,z,sun:unit(1,.08,0),grid,ground});assert.equal(low.shade,.42);assert.equal(low.occluded,true);
 const high=traceFlandersTerrainLight({x,z,sun:unit(.4,.74,.55),grid,ground});assert.equal(high.shade,1);assert.equal(high.occluded,false);
 assert.equal(traceFlandersTerrainLight({x,z,sun:unit(1,.5,0),grid,ground,foreignAt:(x,z)=>x>ridgeX-60}),null);
 assert.equal(planFlandersLocalLight({sun:unit(.6,-.1,.4),grid,ground}),null);
});
test('scope taper exact zero outside and at bounds, source guard and day/night fade',()=>{
 const x=(B.x0+B.x1)/2;assert.equal(flandersLocalLightWeight(x,B.z1),1);assert.equal(flandersLocalLightWeight(B.x0,B.z1),0);assert.equal(flandersLocalLightWeight(B.x1,B.z1),0);assert.equal(flandersLocalLightWeight(x,B.z0),0);assert.equal(flandersLocalLightWeight(x,B.fineEnd),0);assert.equal(flandersLocalLightWeight(x+100,B.z1),0);assert(flandersLocalLightWeight(x,B.z1+6)>.49&&flandersLocalLightWeight(x,B.z1+6)<.51);
 assert.equal(createFlandersLocalLight({grid,ground:()=>0,sourceOwner:()=>null}),null);
 const o=createFlandersLocalLight({grid,ground:()=>0,sourceOwner:()=>0}),cam={x,z:B.z1},sun=unit(.4,.74,.55);for(let i=0;i<30;i++)o.update({sun,camera:cam,dt:.1,now:1000+100*i});assert(o.audit().strength>.999);assert(o.audit().values.every(v=>v===1));assert(o.audit().record.plan.proof.every(r=>!r.occluded));
 for(let i=0;i<30;i++)o.update({sun:unit(.4,-.01,.55),camera:cam,dt:.1,now:5000+i*100});assert(o.audit().strength<.001);
 const fake={uniforms:{},fragmentShader:'void main() { float q=mix(1., vShade, uSunAmt); }'};o.patch(fake);assert(fake.fragmentShader.includes('flandersLocalShade(vTerrainWorld.xz,vShade)'));assert(fake.fragmentShader.includes('return old;'));assert.equal(fake.uniforms.uFlandersLocalShades.value.length,9);
 const noMatch={uniforms:{},fragmentShader:'void main() {}'};o.patch(noMatch);assert.equal(Object.keys(noMatch.uniforms).length,0);
});
