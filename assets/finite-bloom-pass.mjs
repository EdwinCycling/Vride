// A single invalid half-float scene sample must not spread through the bloom
// mip pyramid. Preserve all finite representable HDR values, including values
// above the bloom threshold. This does not disable any postprocessing pass.
const HALF_FLOAT_MAX=65504;
const MARKER='vrideFiniteBloomChannel';
const GLSL=`
// NaN compares false; signed infinities are outside the half-float range.
float ${MARKER}(float c) {
  return c >= -65504.0 && c <= 65504.0 ? c : 0.0;
}
vec4 vrideFiniteBloomSample(vec4 c) {
  return vec4(${MARKER}(c.r), ${MARKER}(c.g), ${MARKER}(c.b), ${MARKER}(c.a));
}
`;
const TEXEL='vec4 texel = texture2D( tDiffuse, vUv );';
const SAFE_TEXEL='vec4 texel = vrideFiniteBloomSample(texture2D( tDiffuse, vUv ));';
// CPU reference used for finite/NaN/Inf regression tests. No runtime readback.
export function finiteBloomSample(values){return Array.from(values,v=>v>=-HALF_FLOAT_MAX&&v<=HALF_FLOAT_MAX?v:0);}
function prepareShader(material){
  const source=material?.fragmentShader;
  if(typeof source!=='string')return null;
  if(source.includes(MARKER))return source;
  if(source.split(TEXEL).length!==2||source.split('void main() {').length!==2)return null;
  return source.replace('void main() {',GLSL+'\nvoid main() {').replace(TEXEL,SAFE_TEXEL);
}
export function patchFiniteBloomPass(pass){
  // Sanitize the high-pass sample *before* dot/smoothstep/mix (0*NaN is NaN).
  // Guard the final additive sample too: a driver-invalid mip must not poison
  // the otherwise-valid scene framebuffer. Ordinary HDR inputs are unchanged.
  const high=pass?.materialHighPassFilter,blend=pass?.blendMaterial,a=prepareShader(high),b=prepareShader(blend);
  if(!a||!b)return false;
  for(const [material,shader] of [[high,a],[blend,b]])if(material.fragmentShader!==shader){material.fragmentShader=shader;material.needsUpdate=true;}
  return true;
}
