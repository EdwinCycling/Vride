// Small original date-palm geometry, replacing the crude seven-cone placeholder.
// Feather-shaped fronds and trunk scars are vertex-coloured; no texture download.
const TAU=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const p3=(x,y,z)=>[x,y,z];
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const s3=(a,s)=>a.map(v=>v*s);
function geometry(THREE,positions,colors){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();geo.computeBoundingSphere();return geo;}
export function makeDatePalmGeometry(THREE,variant=0,high=true){
 const tp=[],tc=[],lp=[],lc=[],height=4.8+.43*variant;
 const stemAt=t=>p3(.25*t*t+.06*Math.sin(t*6+variant)*t,height*t,.17*t*t+Math.sin(variant)*.20*t);
 function tri(out,col,a,b,c,ac,bc=ac,cc=ac){out.push(...a,...b,...c);col.push(...ac,...bc,...cc);}
 const rings=[],N=high?12:8,rows=high?45:18;
 for(let j=0;j<=rows;j++){
  const t=j/rows,center=stemAt(t),base=.20+.13*Math.exp(-t*7),crown=.07*Math.pow(t,13),radius=base+crown;
  const row=[],rust=.83+.10*Math.sin(j*1.6)+.06*Math.sin(j*.73+variant);
  for(let n=0;n<N;n++){
   const a=n*TAU/N+(j%2)*.10,scar=.007+.017*(.5+.5*Math.sin(n*2.7+j*.9)),rr=radius+scar;
   const point=p3(center[0]+rr*Math.cos(a),center[1]+.017*Math.sin(n*2+j*.4)*Math.sin(t*Math.PI),center[2]+rr*Math.sin(a));
   const b=rust*(.88+.12*Math.sin(n*2.2+j*.4)),col=p3(.60*b,.45*b,.29*b);row.push({point,col});
  }
  rings.push(row);
  if(j)for(let n=0;n<N;n++){const q=(n+1)%N,a=rings[j-1][n],b=rings[j-1][q],c=row[n],d=row[q];tri(tp,tc,a.point,c.point,b.point,a.col,c.col,b.col);tri(tp,tc,b.point,c.point,d.point,b.col,c.col,d.col);}
 }
 const top=stemAt(1);
 function frond(index,count,young=false){
  const a=index*TAU/count+(young?.27:.08*Math.sin(index*1.77+variant)),dir=p3(Math.cos(a),0,Math.sin(a)),side=p3(-dir[2],0,dir[0]);
  const R=(young?1.26:2.33)+.22*Math.sin(index*1.6+variant),lift=young?1.62:.85+.24*Math.cos(index*.75+variant),drop=young?.18:.88+.21*Math.sin(index*1.4);
  const arch=t=>add(top,add(s3(dir,R*t),p3(0,lift*Math.sin(t*Math.PI*.82)-drop*t*t,0)));
  const countPairs=high?(young?14:22):(young?7:10),dark=p3(.24,.34,.14),light=p3(.42,.51,.19);
  // Midrib is slender, not a solid conical frond.
  const ribSteps=high?20:10;for(let j=0;j<ribSteps;j++){const u=j/ribSteps,v=(j+1)/ribSteps,c=arch(u),d=arch(v),w1=.027*(1-u)+.005,w2=.027*(1-v)+.005;
   tri(lp,lc,add(c,s3(side,-w1)),add(c,s3(side,w1)),add(d,s3(side,-w2)),dark);tri(lp,lc,add(c,s3(side,w1)),add(d,s3(side,w2)),add(d,s3(side,-w2)),dark);}
  for(let j=0;j<countPairs;j++){
   const t=.14+.84*j/countPairs,base=arch(t),bell=Math.pow(Math.sin(Math.PI*t),.75),len=(young?.42:.70)*bell*(.84+.18*Math.sin(j*1.57+index*2)),width=.035+.018*bell;
   for(const sg of [-1,1]){
    const lateral=s3(side,sg*len),trail=s3(dir,.22*len+.13*t),mid=add(base,add(s3(lateral,.55),add(s3(trail,.55),p3(0,-.055*bell,0)))),tip=add(base,add(lateral,add(trail,p3(0,-(.17+.16*t)*bell,0))));
    const rootA=add(base,s3(dir,-width*.30)),rootB=add(base,s3(dir,width*.30));
    const ma=add(mid,s3(dir,-width)),mb=add(mid,s3(dir,width));
    const tint=.88+.16*Math.sin(j*.72+sg+index*1.7),d=dark.map(n=>n*tint),l=light.map(n=>n*tint);
    // Two folded strips form a natural leaflet catching separate light on each side.
    const ridge=add(mid,p3(0,.028*bell,0));
    tri(lp,lc,rootA,ma,ridge,d,d,l);tri(lp,lc,rootA,ridge,rootB,d,l,d);tri(lp,lc,rootB,ridge,mb,d,l,d);tri(lp,lc,ma,tip,ridge,d,l,l);tri(lp,lc,ridge,tip,mb,l,l,d);
   }
  }
 }
 const adult=high?11:7,young=high?4:2;for(let i=0;i<adult;i++)frond(i,adult,false);for(let i=0;i<young;i++)frond(i,young,true);
 return {trunk:geometry(THREE,tp,tc),fronds:geometry(THREE,lp,lc),height};
}
export function createDatePalmKit(THREE,detail=100){
 const geos=new Map(),palms=[];let high=detail>=65;
 const get=index=>{const variant=index%2,key=variant+':'+high;if(!geos.has(key))geos.set(key,makeDatePalmGeometry(THREE,variant,high));return geos.get(key);};
 const trunkMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.98,vertexColors:true,side:THREE.DoubleSide}),frondMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.89,vertexColors:true,side:THREE.DoubleSide});
 return {mount(index){const shell=new THREE.Group(),g=get(index);shell.name='Date palm';const trunk=new THREE.Mesh(g.trunk,trunkMat),fronds=new THREE.Mesh(g.fronds,frondMat);trunk.receiveShadow=fronds.receiveShadow=true;trunk.castShadow=fronds.castShadow=false;shell.add(trunk,fronds);palms.push({index,trunk,fronds});return shell;},
  stats(){return {palms:palms.length,triangles:palms.reduce((n,p)=>n+(p.trunk.geometry.attributes.position.count+p.fronds.geometry.attributes.position.count)/3,0),high};},
  setDetail(value){const next=value>=65;if(next===high)return;high=next;for(const p of palms){const g=get(p.index);p.trunk.geometry=g.trunk;p.fronds.geometry=g.fronds;}}
 };
}
