import {planSimulatedCoastCity} from './simulated-coast-city.mjs?v=4';
import {COAST_GEDENKNAALD_SOURCE as source} from './simulated-coast-gedenknaald-source.mjs?v=1';
export const GEDENKNAALD_ROUTE_IDS=Object.freeze(['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken','sim-coast-hoeken-scheveningen','sim-coast-scheveningen-hoeken']);
const foundationEdges=source.ringXZ.map(([x,z],i)=>[[x,0,z],[source.ringXZ[(i+1)%4][0],0,source.ringXZ[(i+1)%4][1]]]);
const sourceData={regionOriginRD:source.regionOriginRD,routeIds:GEDENKNAALD_ROUTE_IDS,models:[{id:source.bgtPointId,originRD:source.regionOriginRD,bboxRD:source.boundsRD,foundationEdges,wall:[],roof:[],roofType:'slanted'}]};
export function planGedenknaald(args){const p=planSimulatedCoastCity({...args,sourceData});if(!p||p.stats.maxFoundationM>.7)return null;const b=p.buildings[0];return {...p,source,excludes:(x,z)=>x>=b.box.x0-1&&x<=b.box.x1+1&&z>=b.box.z0-1&&z<=b.box.z1+1};}
export function mountGedenknaald(T,scene,plan){
 const b=plan.buildings[0],group=new T.Group();group.position.set(b.cx,b.lift,b.cz);group.name='Scheveningen Gedenknaald source point representative monument';group.userData={visualOnly:true,collision:false,sourcePoint:true,heightEnvelopeM:source.heightM};
 const positions=[],colors=[],ring=source.ringXZ,stone=[0x74746b,0x787970,0x6d7069,0x797970];
 const tri=(a,d,c,col)=>{const v=new T.Color(col);positions.push(...a,...d,...c);for(let i=0;i<3;i++)colors.push(v.r,v.g,v.b);};
 const quad=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col);};
 const p=(i,y,r)=>{const [x,z]=ring[(i+4)%4];return [x*r,y,z*r];};
 function band(lo,hi,r0,r1,cols=stone){for(let i=0;i<4;i++)quad(p(i,lo,r0),p(i+1,lo,r0),p(i+1,hi,r1),p(i,hi,r1),Array.isArray(cols)?cols[i]:cols);}
 function cap(y,r0,r1,col){for(let i=0;i<4;i++)quad(p(i,y,r0),p(i+1,y,r0),p(i+1,y,r1),p(i,y,r1),col);}
 // Original representative stepped bluestone pedestal and taper, constrained to
 // documented base width and conservative present collection height. No photo texture.
 band(0,.27,1,1);cap(.27,1,.91,0x818076);band(.27,.53,.91,.91);cap(.53,.91,.82,0x838179);band(.53,.81,.82,.82);cap(.81,.82,.73,0x828075);band(.81,1.08,.73,.73);cap(1.08,.73,.65,0x807f76);band(1.08,1.4,.65,.65);band(1.4,1.62,.65,.55);band(1.62,1.84,.55,.55);cap(1.84,.55,.49,0x827f74);band(1.84,3.98,.49,.49);band(3.98,4.18,.49,.52,0x696b64);band(4.18,4.31,.52,.52);cap(4.31,.52,.34,0x817f75);
 const taper=y=>.34-(y-4.31)/(13.75-4.31)*.17;
 band(4.31,13.75,.34,.17);band(13.75,13.95,.17,.08);band(13.95,14.05,.08,.08);
 // Masonry courses and representative restrained gilt relief, no unreadable fake text.
 for(let y=4.94;y<13.7;y+=.68)band(y,y+.018,taper(y)+.001,taper(y+.018)+.001,0x62645c);
 for(let i=0;i<4;i++){const a=ring[i],d=ring[(i+1)%4],mid=[(a[0]+d[0])*.245,(a[1]+d[1])*.245],dir=[d[0]-a[0],d[1]-a[1]],l=Math.hypot(...dir),u=dir.map(v=>v/l),n=mid.map(v=>v/Math.hypot(...mid));const pt=(s,y,o)=>[mid[0]+u[0]*s+n[0]*o,y,mid[1]+u[1]*s+n[1]*o];quad(pt(-.54,2.25,.012),pt(.54,2.25,.012),pt(.54,3.64,.012),pt(-.54,3.64,.012),0x6a6b63);for(let k=0;k<4;k++){const w=k===0?.34:.27,y=3.30-k*.20;quad(pt(-w,y,.018),pt(w,y,.018),pt(w,y+.042,.018),pt(-w,y+.042,.018),0xb9a05f);}}
 for(let i=0;i<b.foundation.length;i+=9){const pts=[];for(let j=i;j<i+9;j+=3)pts.push([b.foundation[j]-b.cx,b.foundation[j+1]-b.lift,b.foundation[j+2]-b.cz]);tri(...pts,0x74746b);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.93}),mesh=new T.Mesh(g,mat);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
 const gold=new T.MeshStandardMaterial({color:0xc2a14e,metalness:.55,roughness:.38}),ball=new T.Mesh(new T.SphereGeometry(.24,16,10),gold);ball.position.y=source.heightM-.24;ball.castShadow=true;group.add(ball);scene.add(group);
 let enabled=true,near=true;const sync=()=>group.visible=enabled&&near;
 return{group,stats:{...plan.stats,batches:2,triangles:positions.length/9+ball.geometry.index.count/3,heightM:source.heightM,foundationSupports:b.supports.length},setEnabled(v){enabled=!!v;sync();return enabled;},update(x,z){near=Math.hypot(x-b.cx,z-b.cz)<1100;sync();},dispose(){scene.remove(group);group.traverse(o=>o.geometry?.dispose());mat.dispose();gold.dispose();}};
}
