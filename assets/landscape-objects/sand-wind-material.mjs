// Shared wind-shaped sand appearance (world-space metres). This is material
// art direction only: no displacement, terrain heights, collision or trainer
// influence. A single continuous field drives colour and micro-normal, and
// the existing screen-space derivative taper suppresses distant moire.
export const SAND_WIND_RIPPLE_GLSL=`
vec2 vrideSandWindSpace(vec2 p){return vec2(dot(p,vec2(.81,.59)),dot(p,vec2(-.59,.81)));}
float vrideSandSedimentTone(vec2 p){
 vec2 uv=vrideSandWindSpace(p);float u=uv.x,v=uv.y;
 float strata=sin(u*.041+1.6*sin(v*.025))+ .62*sin(v*.087-u*.027+ .7*sin(u*.014));
 return smoothstep(-1.28,1.28,strata);
}
vec2 vrideSandWindRipple(vec2 p){
 vec2 uv=vrideSandWindSpace(p);float u=uv.x,v=uv.y;
 // A varying local wave interval rather than changing the whole area's
 // direction abruptly. These warps are continuous in world coordinates.
 float phase=u*19.7+8.*sin(u*.22+v*.05)+4.*sin(u*.47-v*.21)+2.8*sin(v*.13+u*.026)+1.2*sin(v*.43+sin(u*.08));
 float lee=sin(u*.051+1.7*sin(v*.027))+.61*sin(v*.093-u*.026+.7*sin(u*.014));
 // The wind occasionally polishes the sand nearly smooth. Do not blanket
 // every metre in evenly contrasted parallel crests.
 float envelope=mix(.055,.95,smoothstep(-.88,.75,lee));
 float detail=1.-smoothstep(.26,2.4,fwidth(phase));
 return vec2((sin(phase)+.20*sin(2.*phase-.56))*envelope,detail);
}
`;
// CPU counterpart for quantitative source-path sampling. The renderer owns
// the derivative fade, so this evaluator deliberately has no screen model.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function sampleSandWindField(x,z){
 const u=.81*x+.59*z,v=-.59*x+.81*z,sin=Math.sin;
 const phase=u*19.7+8*sin(u*.22+v*.05)+4*sin(u*.47-v*.21)+2.8*sin(v*.13+u*.026)+1.2*sin(v*.43+sin(u*.08));
 const lee=sin(u*.051+1.7*sin(v*.027))+.61*sin(v*.093-u*.026+.7*sin(u*.014));
 const envelope=.055+.895*smooth(-.88,.75,lee);
 const strata=sin(u*.041+1.6*sin(v*.025))+.62*sin(v*.087-u*.027+.7*sin(u*.014));
 return {phase,envelope,shape:(sin(phase)+.20*sin(2*phase-.56))*envelope,tone:smooth(-1.28,1.28,strata)};
}
