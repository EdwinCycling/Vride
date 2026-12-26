import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../assets/beta-route-packages/sellaronda/',import.meta.url);
const [a,b]=await Promise.all(['pordoi1330-scenery.json','pordoi1330.json'].map(n=>readFile(new URL(n,root))));
const data=JSON.parse(a),window=JSON.parse(b),c=data.cableway;
if(data.roadZChanged!==false||window.roadPhysicsEnabled!==false||c.featureId!==112220)throw Error('Unexpected public visual source');
const source={packetSha256:createHash('sha256').update(a).digest('hex'),windowSha256:createHash('sha256').update(b).digest('hex'),originEN:window.sourceOriginEN,station:{...c,exactMappedFootprintEPSG25832:undefined},landcover:{sourceMetadata:data.landcover.sourceMetadata,license:data.landcover.license,sourceYear:data.landcover.sourceYear,points:data.landcover.points.filter(p=>p.kind==='rock').map(p=>({x:p.x,z:p.z,heightAuthoredM:p.heightAuthoredM,rotation:p.rotation,sourceClass:p.sourceClass,sourcePolygonId:p.sourcePolygonId,photoRgb:p.photoRgb}))}};
await writeFile(new URL('../assets/simulated-pordoi-source.mjs',import.meta.url),'// Generated from attributed public visual-only Pordoi source. No source road or terrain.\nexport const SIMULATED_PORDOI_SOURCE = '+JSON.stringify(source)+';\n');
