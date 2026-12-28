// Visual-only meadow finish for the existing paved Pine Hollow approach verges.
// Keep the full support footprint, UVs and road elevation. The outer earth is
// deliberately subdued to meet the darker terrain beside this particular fork.
const IDs = new Set(['east-bay-to-pine-trailhead','pine-trailhead-to-hill']);
export const pineMeadowVergeSegment = id => IDs.has(id);
export function patchPineMeadowVerge(shader, node) {
  shader.uniforms.uPineVergeCenter = { value: [node.x,node.y] };
  shader.fragmentShader = 'uniform vec2 uPineVergeCenter;\n' + shader.fragmentShader.replace(
    'diffuseColor.rgb*=mix(fineGravel*vec3(.86,.85,.77),matched,grass);',
    `float nearPine=1.-smoothstep(15.,29.,distance(vVergeWorld,uPineVergeCenter));
     float meadowPine=nearPine*smoothstep(.15,.43,vMapUv.x+fringes);
     // Broad, World-oriented irregularity avoids a ruler-straight tan wedge.
     float pinePatch=dot(texture2D(uVergeGrass,vVergeWorld*.071).rgb,vec3(.30,.58,.12));
     vec3 meadowFinish=mix(vec3(.29,.39,.39),vec3(.53,.60,.53),smoothstep(.22,.62,pinePatch));
     matched*=mix(vec3(1.),meadowFinish,meadowPine);
     diffuseColor.rgb*=mix(fineGravel*vec3(.86,.85,.77),matched,grass);`);
}
