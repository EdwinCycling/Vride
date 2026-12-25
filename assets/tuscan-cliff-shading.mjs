// Material-only treatment of the existing fictional 16 km high-gateway rock face.
// This closer escarpment is intentionally not reshaped: neighboring roads remain fixed.
const CENTER = [10540, 5710],
  RADII = [330, 310];
const smooth = (a, b, x) => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
export function tuscanRockRegion(x, z, normalY) {
  return (
    (1 - smooth(0.74, 1, Math.hypot((x - CENTER[0]) / RADII[0], (z - CENTER[1]) / RADII[1]))) *
    (1 - smooth(0.4, 0.82, Math.abs(normalY)))
  );
}
export function patchTuscanCliffShading(shader, enabled = { value: 1 }) {
  // Reuse the pre-existing world terrain derivative from the canyon shader.
  const anchor = 'vec3 canyonGroundNormal=normalize(cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld)));';
  if (!shader.fragmentShader.includes(anchor) || shader.fragmentShader.includes('float tuscanMask=')) return false;
  shader.uniforms ??= {};
  shader.uniforms.uVrideTuscanCliffEnabled = enabled;
  shader.fragmentShader =
    'uniform float uVrideTuscanCliffEnabled;\n' +
    shader.fragmentShader.replace(
      anchor,
      `
    ${anchor}
    // Outside this small region the existing derivative, rock and grass shading are untouched.
    if(uVrideTuscanCliffEnabled>.5&&abs(vTerrainWorld.x-${CENTER[0].toFixed(1)})<${RADII[0].toFixed(1)}&&abs(vTerrainWorld.z-${CENTER[1].toFixed(1)})<${RADII[1].toFixed(1)}){
    vec3 tuscanN=abs(canyonGroundNormal);
    float tuscanArea=1.-smoothstep(.74,1.,length((vTerrainWorld.xz-vec2(${CENTER[0].toFixed(1)},${CENTER[1].toFixed(1)}))/vec2(${RADII[0].toFixed(1)},${RADII[1].toFixed(1)})));
    float tuscanMask=tuscanArea*(1.-smoothstep(.40,.82,tuscanN.y));
    if(tuscanMask>.001){
      vec3 tuscanAxes=tuscanN*tuscanN*tuscanN;
      tuscanAxes/=max(.0001,dot(tuscanAxes,vec3(1.)));
      // Project onto the real surface axes, not a stretched world XZ plane.
      vec3 tuscanRead=texture2D(uRock,vTerrainWorld.zy*.075).rgb*tuscanAxes.x
                     +texture2D(uRock,vTerrainWorld.xz*.075).rgb*tuscanAxes.y
                     +texture2D(uRock,vTerrainWorld.xy*.075).rgb*tuscanAxes.z;
      float tuscanLuma=dot(tuscanRead,vec3(.2126,.7152,.0722));
      float tuscanBedding=.5+.5*sin(vTerrainWorld.y*.31+dot(vTerrainWorld.xz,vec2(.031,-.018))+.46*sin(vTerrainWorld.z*.071));
      vec3 tuscanStone=mix(tuscanRead,vec3(tuscanLuma)*vec3(1.04,1.01,.94),.66)*(.35+l2*1.2+l3*1.6)*(.92+.15*tuscanBedding);
      rc=mix(rc,tuscanStone,tuscanMask);
    }
    }`
    );
  return true;
}
