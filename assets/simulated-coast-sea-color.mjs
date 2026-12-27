// Visual-only North Sea radiance correction. Uses the existing exact water
// geometry/shore distance and analytical wave normal; no floor/shore changes.
export function patchSimulatedNorthSeaColor(shader,enabled={value:1}){
 const marker='#include <opaque_fragment>',legacy='diffuseColor.rgb=mix(water*(.38+.62*light),uSkyCol*.68,horizonFade*.81*ocean);';
 if(!shader.fragmentShader.includes(marker)||!shader.fragmentShader.includes(legacy))return false;
 shader.uniforms.uNorthSeaColor=enabled;
 shader.fragmentShader='uniform float uNorthSeaColor;\n'+shader.fragmentShader.replace(legacy,legacy+`
 // North Sea water is normally slate/blue-green rather than sky-coloured pink.
 // Use a restrained sky radiance ratio, analytical normal roughness, and
 // irregular wind-wave packets rather than repeating parallel albedo bands.
 vec3 northSeaRadiance=diffuseColor.rgb;
 if(uNorthSeaColor>.5&&ocean>.5){
   float dist=length(cameraPosition-vWaterWorld);
   float wavePhase1=dot(p,vec2(.073,.119))+1.2*t+2.6*coastNoise(p*.025);
   float wavePhase2=dot(p,vec2(-.106,.151))+.91*t+2.2*coastNoise(p*.037);
   float packetAA=1.-smoothstep(.40,2.4,max(fwidth(wavePhase1),fwidth(wavePhase2)));
   float swell=(sin(wavePhase1)*.52+sin(wavePhase2)*.34)*(1.-horizonFade)*packetAA;
   float windPacket=coastNoise(p*.09+vec2(t*.03,-t*.04));
   vec3 deepSea=vec3(.034,.083,.123),coastalSea=vec3(.063,.144,.158),shallowSea=vec3(.126,.218,.204);
   vec3 body=mix(mix(deepSea,coastalSea,shelf*.85),shallowSea,shallows*.68);
   body*=1.+swell*.095+(windPacket-.5)*.11;
   float skyY=dot(uSkyCol,vec3(.2126,.7152,.0722));
   vec3 reflectedSlate=vec3(.12,.19,.25)*(.72+clamp(skyY,0.,1.)*.45);
   float roughFresnel=.10+.56*pow(1.-nearView,3.8);
   northSeaRadiance=mix(body,reflectedSlate,roughFresnel);
   float glint=pow(mirror,48.)*.12*light*(1.-horizonFade);
   northSeaRadiance+=vec3(.72,.80,.85)*glint;
   float surfPacket=smoothstep(.57,.84,coastNoise(p*.115+vec2(t*.045,-t*.08)));
   float breaker=smoothstep(.83,.985,sin(r))*curl*surfPacket*.34;
   float crest=smoothstep(.92,.995,sin(wavePhase1)*.6+sin(wavePhase2)*.4)*smoothstep(.58,.82,windPacket)*packetAA*(1.-smoothstep(80.,420.,dist));
   northSeaRadiance=mix(northSeaRadiance,vec3(.44,.55,.57),clamp(breaker+crest*.17,0.,.38));
   float wetSand=1.-smoothstep(-.4,1.8,vShoreDist-tideEdge);
   northSeaRadiance=mix(northSeaRadiance,wetBed*.63,wetSand);
   vec3 horizonSlate=vec3(.115,.168,.218)*(.84+clamp(skyY,0.,1.)*.21);
   northSeaRadiance=mix(northSeaRadiance,horizonSlate,smoothstep(220.,2000.,dist)*.85);
   northSeaRadiance*=.45+.55*light;
 }`).replace(marker,`if(uNorthSeaColor>.5&&vOcean>.5){outgoingLight=northSeaRadiance;}\n${marker}`);
 return true;
}
