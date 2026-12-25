import { pineBend } from './pine-stream.js?v=3';
import { WORLD_ROAD_LIFT, WOOD_DECK_LIFT, woodApproachWeight } from './ride-surface.js?v=12';

// Additive dressing only. Source road samples, mesh heights and contact data remain read-only.
const sat=x=>Math.max(0,Math.min(1,x));
const fade=x=>{const t=sat(x);return t*t*(3-2*t);};
function noise(i,k){let n=Math.imul(i|0,0x9e3779b1)^Math.imul(k|0,0x85ebca77);n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);return ((n^(n>>>15))>>>0)/4294967296;}
export function pineCuts(samples,ground,nearest,bridges=[]){
 const road=samples.filter(p=>p.segmentId==='pine-hollow-mtb'),beds=[],plants=[];
 const spans=[[975,1320],[5280,5510]];
 const length=road.at(-1)?.segmentProgressMeters||15000;
 for(const b of bridges){const m=b.at*length,gap=b.deckLengthMeters*.5+.10;spans.push([m-58,m-gap,1],[m+gap,m+58,-1]);}
 for(const [start,end,landing] of spans){
  let spine=road.filter(p=>p.segmentProgressMeters>=start&&p.segmentProgressMeters<=end);
  if(spine.length<4)continue;
  if(landing){
   const at=m=>{const j=road.findIndex(p=>p.segmentProgressMeters>=m),a=road[j-1],b=road[j],t=(m-a.segmentProgressMeters)/(b.segmentProgressMeters-a.segmentProgressMeters);const p={...a,segmentProgressMeters:m};for(const key of ['x','y','z','tx','tz'])p[key]=a[key]+(b[key]-a[key])*t;return p;};
   const lip=landing===1?end:start;
   spine=spine.filter(p=>Math.abs(p.segmentProgressMeters-lip)>5.8);
   for(const u of [0,.38,1,1.85,2.8,3.95,5.35])spine.push(at(lip-u*landing));
   spine.sort((a,b)=>a.segmentProgressMeters-b.segmentProgressMeters);
  }
  const position=[],uv=[],color=[],aMix=[],aShade=[],indices=[];
  const face=(a,b,c)=>{const x=position[a*3],z=position[a*3+2];const up=(position[b*3+2]-z)*(position[c*3]-x)-(position[b*3]-x)*(position[c*3+2]-z);if(Math.abs(up)>1e-6)indices.push(a,up>0?b:c,up>0?c:b);};
  for(const s of [-1,1]){
   const wall=end-start>120&&s===-1;
   const offsets=wall?[1.58,1.85,2.45,3.3,4.6,6.2,8.8,12.3,17,22,27,31,35,39,43,47,51,55,58]:[1.58,1.85,2.4,3.2,4.4,6.2,8.5];
   let prev=null;
   for(let i=0;i<spine.length;i++){
    const p=spine[i],m=p.segmentProgressMeters,lo=m-spine[0].segmentProgressMeters,hi=spine.at(-1).segmentProgressMeters-m;
    const f=landing?fade((landing===1?lo:hi)/14)*fade((landing===1?hi:lo)/.35):fade(Math.min(lo,hi)/(wall?27:10));
    const row=[],k=Math.round(5*m)+s,roll=.5+.28*Math.sin(m*.093)+.22*Math.sin(.231*m+1.3);
    for(let j=0;j<offsets.length;j++){
     const last=offsets.length-1,d=offsets[j]+(j<2||j===last?0:Math.min(16,offsets[j])*(.075*(noise(k,j)-.5)+.039*Math.sin(.15*m+j*.44)));
     const x=p.x-p.tz*s*d,z=p.z+p.tx*s*d,g=ground(x,z),nr=nearest(x,z,7);
     if(!Number.isFinite(g)||(nr&&nr.d<(nr.kind==='trail'?1.48:5.35))){row.push(null);continue;}
     const ramp=wall?5.2:3.9;
     const upper=wall?fade((d-43+2.8*Math.sin(.084*m)+1.8*Math.sin(.19*m))/13):0;
     const w=f*fade((d-1.58)/ramp)*fade((offsets[last]-d)/(wall?10:3.6));
     const cut=wall?fade((d-2.5)/5):0;
     const ledge=.14+roll*.65+.35*noise(k,51+j),rib=Math.sin(.39*d+.086*m+Math.sin(.061*m));
     const tilt=wall?Math.abs(ground(x-p.tz*s,z+p.tx*s)-ground(x+p.tz*s,z-p.tx*s))*.5:0;
     const steep=fade((tilt-.44)/.96),high=wall?fade((d-11)/14):0;
     const grain=Math.sin(g*.53+m*.054+1.4*Math.sin(m*.042)+.7*Math.sin(d*.47));
     const seam=.5+.5*Math.sin(.092*m+.033*g+1.4*Math.sin(.035*m));
     const toe=.18+ledge*.54+cut*(.75+1.8*roll+.85*rib+.83*noise(k,j+100));
     const outcrop=.26+steep*(.57+seam*.82+.39*grain+.39*noise(k,j+43));
     const mound=.055+.24*roll*roll+.06*noise(k,j+22);
     const crown=wall?(.09+.21*ledge+cut*cut*(toe-.16))*(1-high)+outcrop*high:mound;
     const target=g+crown;
     const h=g-.085+(target-g+.085)*w;
     const basal=.14+.09*noise(k,j)+cut*(.65+.19*rib)+.14*Math.sin(m*.29-d*.72);
     const rock=landing&&Math.abs(h-p.y)>1.5 ? .94 : sat(basal+(sat(.16+.69*steep+.28*seam-.21*grain+.08*rib)-basal)*high);
     const broken=rock*(1-.82*upper)*(1-.27*fade((seam-.40)/.42));
     const shade=.80+.11*noise(k,j+27)+.055*rib+high*(.105*grain-.08*(1-seam));
     row.push(position.length/3);position.push(x,h,z);uv.push(m*.31,(d*.58+(h-p.y)*.73)*.31);
     color.push(.83+rock*.18,.90+rock*.06,.64+rock*.24);aMix.push(broken,0);aShade.push(shade);
    }
    if(prev)for(let j=1;j<row.length;j++){
     const a=prev[j-1],b=prev[j],c=row[j-1],e=row[j];
     if([a,b,c,e].includes(null))continue;
     face(a,b,c);face(c,b,e);
     if(j<3||j>6||f<.97||noise(k,j+70)>.10+.28*roll)continue;
     const count=1+(noise(k,j+71)>.71?1:0);
     for(let n=0;n<count;n++){
      const seed=17*j+101*n,r=t=>noise(k,t+seed),u=.14+.69*r(1),v=.08+(1-u-.08)*r(2);
      const sample=l=>position[3*a+l]*(1-u-v)+position[3*b+l]*u+position[3*c+l]*v;
      const x=sample(0),z=sample(2),y=sample(1),nr=nearest(x,z,8);
      const type=j>3&&r(3)<.35?'stone':r(4)<.18?'umbels':r(4)<.38?'marram':'grass';
      const width=(type==='stone'?(wall&&j>=5?2.1:1.35):.91)*(.32+1.05*r(5)),height=width*(type==='umbels'?.86:type==='marram'?.72:.56);
      if(nr&&nr.d<width*.52+(nr.kind==='trail'?1.45:5.35))continue;
      if(Math.abs(position[a*3+1]-position[b*3+1])>1.15||Math.abs(position[a*3+1]-position[c*3+1])>1.45)continue;
      plants.push({type,x,y:y-.07,z,width,height,rotation:r(6)*6.283,rank:.04+.94*r(7),range:'short',edge:p.segmentId,biome:'forest'});
     }
    }
    prev=row;
   }
  }
  if(indices.length)beds.push({start,end,position,uv,color,aMix,aShade,indices});
 }
 return {beds,plants};
}
export function mountCuts(THREE,scene,mat,cuts){
 for(const b of cuts.beds){const geo=new THREE.BufferGeometry();
  for(const [name,n] of Object.entries({position:3,uv:2,color:3,aMix:2,aShade:1}))geo.setAttribute(name,new THREE.Float32BufferAttribute(b[name],n));
  geo.setIndex(b.indices);geo.computeVertexNormals();geo.computeBoundingSphere();
  const mesh=new THREE.Mesh(geo,mat);mesh.receiveShadow=true;mesh.name=(b.label||'Pine cut')+' '+b.start+'–'+b.end;scene.add(mesh);
 }
}

export function pineBridgeBanks(samples,ground,nearest,bridges){
 const road=samples.filter(p=>p.segmentId==='pine-hollow-mtb'),beds=[],water=new Map(),plants=[];
 if(!road.length)return {beds,water,plants};
 const length=road.at(-1).segmentProgressMeters;
 const at=m=>{let l=0,r=road.length-1;while(r-l>1){const j=(l+r)>>>1;if(road[j].segmentProgressMeters<m)l=j;else r=j;}
  const a=road[l],b=road[r],t=(m-a.segmentProgressMeters)/(b.segmentProgressMeters-a.segmentProgressMeters),p={};
  for(const k of ['x','y','z','tx','tz'])p[k]=a[k]+(b[k]-a[k])*t;
  const n=Math.hypot(p.tx,p.tz)||1;p.tx/=n;p.tz/=n;return p;};
 for(const b of bridges){
  const m=b.at*length,mid=at(m),span=b.streamWidthMeters/2;
  const deckY=(Number.isFinite(b.roadY)?b.roadY:mid.y)+WOOD_DECK_LIFT;
  const deep=[-20,-10,0,10,20].some(v=>{const a=at(m+v);return a.y-ground(a.x,a.z)>3;});
  if(!deep)continue;
  const level=u=>mid.y-b.waterDropMeters-.12*(1+u)-.19*u*u+.035*Math.sin(5*u);
  water.set(b.at,(x,z)=>level((-(x-b.x)*b.tz+(z-b.z)*b.tx)/span)-.025);
  const position=[],uv=[],color=[],aMix=[],aShade=[],indices=[],dist=[0,1.4,2.1,3.3,4.9,7,9.5,12,14.5,17.5,21,25,29,33,36];
  const cross=[...dist.slice(1).reverse().map(a=>-a),...dist], offset=[];
  const back=b.at<.5?380:105,ahead=b.at<.5?330:100;for(let v=-back;v<=ahead;v+=2)if(Math.abs(v)>6)offset.push(v);
  for(let i=-24;i<=24;i++)offset.push(i/4);offset.sort((a,b)=>a-b);
  let prev;
  for(const v of offset){const p=at(m+v),row=[],av=Math.abs(v),end=fade(Math.min(back+v,ahead-v)/32),stream=fade((12-av)/9);
   for(const radial of cross){const d=radial*(.30+.70*fade(Math.min(back+v,ahead-v)/90));
    const D=Math.abs(d),x=p.x-p.tz*d,z=p.z+p.tx*d,g=ground(x,z),nr=nearest(x,z,7);
    const safe=!nr||(nr.kind==='trail'&&Math.abs(nr.segmentProgressMeters-m-v)<12);
    const u=d/span,channel=Math.abs(v-pineBend(u));
    const shelf=3+stream*12+1.35*Math.sin(.108*v+.14*d)*(1-stream);
    const mix=end*(1-fade((D-shelf)/(35-shelf))),rock=fade((D-shelf)/6);
    const rough=(.38*Math.sin(.27*v+.47*d)+.16*Math.sin(v*.73-d*.31)+.14*noise(Math.floor(v*5),d*7))*fade((D-2)/5);
    // The rendered trail rises onto the flat wooden deck. Carry that same
    // transition into the bank, including the short approach outside the deck.
    const baseY=p.y+WORLD_ROAD_LIFT, weight=woodApproachWeight(Math.max(0,av-b.deckLengthMeters/2));
    const surfaceY=baseY+(deckY-baseY)*weight*(1-fade((D-1.6)/4));
    const top=surfaceY-.31-.038*D+rough*(1-.65*stream);
    const bed=level(u)-.19+.5*fade((channel-.43)/1.06);
    const creek=fade((2.85-channel)/1.55)*fade((span+.8-D)/1.5);
    const target=top+(bed-top)*creek;
    const h=safe?Math.min(D<1.8?surfaceY-.28:Infinity,g-.22+mix*Math.max(0,target-g+.22)):g-.35;
    row.push(position.length/3);position.push(x,h,z);uv.push(v*.27,(d+(h-p.y)*.38*Math.sign(d))*.26);
    color.push(.86,.92,.73);aMix.push(sat(.17+.77*rock+.56*creek+.15*Math.sin(v*.31+d*.44)),0);aShade.push(.82+.1*Math.sin(.23*v+.7*d));
    if(D>=2.1&&D<=7&&av>2.5&&av<78&&safe&&h>g+.15&&noise(v*7,d*13)<.24){
     const scale=.43+.67*noise(v*9,d*21);
     plants.push({type:noise(v*11,d*7)<.26?'stone':'grass',x,y:h-.075,z,width:scale,height:scale*.61,rotation:v*31+d,rank:noise(v*12,d*8),range:'short',edge:'pine-hollow-mtb',biome:'forest'});
    }
   }
   if(prev)for(let j=1;j<row.length;j++)indices.push(prev[j-1],prev[j],row[j-1],row[j-1],prev[j],row[j]);
   prev=row;
  }
  beds.push({start:m-back,end:m+ahead,position,uv,color,aMix,aShade,indices});
 }
 return {beds,water,plants};
}

export function regionalBanks(samples,ground,nearest){
 const beds=[],plants=[];
 for(const [id,step,accent] of [['windy-canyon',156,1180],['sahara-dunes',192,1260],['stelvio-ai-climb',172,5700],['coast-west',208,1196],['coast-east',224,1400]]){
  const road=samples.filter(p=>p.segmentId===id);if(road.length<8)continue;
  const length=road.at(-1).segmentProgressMeters,sand=id==='sahara-dunes',alp=id==='stelvio-ai-climb',coast=id.startsWith('coast-');
  const cells=new Map();
  const at=m=>{let a=0,b=road.length-1;while(b-a>1){const i=(a+b)>>>1;if(road[i].segmentProgressMeters<m)a=i;else b=i;}return road[a];};
  const stages=[accent-38,accent+19,accent+52,accent+105];
  for(let m=170;m<length-145;m+=step){const q=m+noise(m,485)*step*.51;if(Math.abs(q-accent)>136)stages.push(q);}
  for(const m of stages){
   const p=at(m),k=Math.round(m)+id.length*13,r=i=>noise(k,i),hero=Math.abs(m-accent)<135;
   const bucket=Math.floor(m/520),start=bucket*520;
   if(!cells.has(bucket))cells.set(bucket,{label:id+' outcrop',start,end:start+520,position:[],uv:[],color:[],aMix:[],aShade:[],indices:[]});
   const b=cells.get(bucket),pos=b.position;
   const vertex=(x,z,h,rock,shade,red=1,green=1,blue=1)=>{
    const n=pos.length/3;pos.push(x,h,z);b.uv.push(x*.25,z*.25+h*.085);b.color.push(red,green,blue);b.aMix.push(rock,alp?fade((h-815)/370)*.59:0);b.aShade.push(shade);return n;
   };
   const tri=(a,c,e)=>{const x=pos[a*3],z=pos[a*3+2],up=(pos[c*3+2]-z)*(pos[e*3]-x)-(pos[c*3]-x)*(pos[e*3+2]-z);if(Math.abs(up)>1e-7)b.indices.push(a,up>0?c:e,up>0?e:c);};
   const local=(u,d)=>[p.x+p.tx*u-p.tz*d,p.z+p.tz*u+p.tx*d];
   const free=(x,z,rad)=>!nearest(x,z,rad+5.45);
   const rockAt=(u,d,L,W,H,seed)=>{
    const [x,z]=local(u,d),a=1.09*Math.max(L,W);if(!free(x,z,a))return;
    const g=ground(x,z);if(!Number.isFinite(g)||Math.abs(g-p.y)>9+Math.abs(d)*1.18)return;
    const base=[],rim=[],N=7,phi=.89*noise(k,seed+5),tone=noise(k,seed+12);
    for(let j=0;j<N;j++){
     const t=6.283185*j/N+phi,q=.78+.26*noise(k+seed,23+j),du=L*q*Math.cos(t),dd=W*q*Math.sin(t);
     const [X,Z]=local(u+du,d+dd),[X1,Z1]=local(u+du*.65+.06*L,d+dd*.61+.11*W);
     base.push(vertex(X,Z,ground(X,Z)-.16-H*.16,.85,.66,1,.88,.71));
     const y=g+H*(.55+.21*noise(seed+k,20+j)+.11*Math.sin(t));
     rim.push(vertex(X1,Z1,y,.92,.73+.18*tone,alp?.95:1.08,alp?.98:.93,alp?1:.78));
    }
    const cap=vertex(x,z,g+H,.92,.90+.09*tone,1.02,.99,alp?1:.86);
    for(let j=0;j<N;j++){const i=(j+1)%N;tri(base[j],base[i],rim[j]);tri(rim[j],base[i],rim[i]);tri(rim[j],rim[i],cap);}
   };
   const side=r(4)<.5?-1:1;
   if(sand){
    for(let j=0;j<(hero?3:2);j++){
     const far=j===1,s=j%2?-side:side,L=far?27+21*r(26):j===0?10+10*r(36):5+6*r(42),W=L*(.45+.15*r(43+j)),H=W*(far?.56:.43),u0=j===2?16:-3;
     const radius=Math.hypot(L,W*1.35),d=s*(radius+6.1+(far?15:0)),[cx,cz]=local(u0,d);
     if(!free(cx,cz,radius))continue;
     let prev;
     for(let a=0;a<=14;a++){
      const t=a/7-1,row=[],arc=.29*t*t+.045*Math.sin(5*t+m),crest=.32+.075*Math.sin(2*t+m*.03);
      for(const q of [-1,-.78,-.48,-.19,.09,.26,.41,.6,.83,1]){
       const [x,z]=local(u0+t*L,d+s*(q+arc)*W);
       const ramp=q<=crest?fade((1+q)/(1+crest)):Math.pow(sat((1-q)/(1-crest)),1.16);
       const edge=(1-t*t)*ramp;
       const rise=H*edge*(.95+.056*Math.sin(5*t+q)+.033*Math.sin(8*q+t));
       row.push(vertex(x,z,ground(x,z)-.115+rise,0,(q>crest?.78:.98)+.025*Math.sin(6*t+q),1.09,1.015,.89));
      }
      if(prev)for(let i=1;i<row.length;i++){tri(prev[i-1],prev[i],row[i-1]);tri(row[i-1],prev[i],row[i]);}prev=row;
     }
    }
   }else if(!coast){
    const s=alp?1:side,dist=alp?17+7*r(67):26+13*r(78);
    for(let i=0;i<4;i++){
     const a=.51+.68*r(81+i),scale=alp?.72:1;
     rockAt(-14+i*8+r(77+i)*3,s*(dist+3*Math.sin(i*1.4)),(7+4*a)*scale,(4+3*a)*scale,(2.5+3*a)*scale,60+i);
    }
   }
   for(const s of [-1,1]){
    if(!hero&&s!==side&&r(48)<.68)continue;
    if(coast&&s===1)continue;
    const cluster=(r(41+s)-.5)*15,edge=6.8+3.5*r(45+s),count=sand?4:alp?11:7;
    for(let j=0;j<count;j++){
     const seed=123+9*j+59*s,t=a=>r(seed+a),u=cluster+(t(1)-.5)*(j>1?8:3),d=s*(edge+2.8*t(2));
     const scale=(j===0?1.45:j===1?.89:.23+.58*t(3))*(sand?.63:alp?1.28:.96);
     rockAt(u,d,scale*(1.12+.44*t(4)),scale*(.62+.39*t(5)),scale*(alp?.65:.78),seed);
    }
    if(alp&&p.y>1120)continue;
    for(let j=0;j<(sand?5:hero?31:17);j++){
     const key=191+j*11+s*17,t=i=>r(key+i),u=cluster+(t(1)-.5)*19+(j%3-1)*6;
     const d=s*(6.05+Math.pow(t(3),1.52)*(sand?7:6.5));
     const [x,z]=local(u,d),small=!!(j%5),width=(small?.53:1.13)*(.66+t(4)),y=ground(x,z);
     if(!free(x,z,width*.55)||Math.abs(y-p.y)>2.55||Math.abs(ground(x+.47,z)-ground(x-.47,z))>.57||Math.abs(ground(x,z+.47)-ground(x,z-.47))>.57)continue;
     const type=sand||coast?'marram':alp?(t(5)<.18?'umbels':'grass'):t(5)<.37?'marram':'grass';
     plants.push({type,x,y:y-.045,z,width,height:width*(type==='umbels'?.79:.50+.18*t(8)),rotation:6.28*t(9),rank:.06+.92*t(7),range:'short',edge:id,biome:sand?'sand':coast?'coastal':alp?'alpine':'canyon'});
    }
   }
  }
  for(const b of cells.values())if(b.indices.length)beds.push(b);
 }
 return {beds,plants};
}

const creekRanges=[['coast-west',1155,1480],['coast-west',2470,2670],['coast-east',110,590],['coast-east',3550,4270]];
function coastPoolWidth(station,a,b){
 const t=(station-a)/(b-a),bell=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.52);
 return {bell,center:16.7+1.48*Math.sin(.048*station)+.64*Math.sin(.154*station),
  want:bell*(6.4+1.47*Math.sin(.087*station+1.2)+.75*Math.sin(.021*station))};
}
export function coastalCreekMask(samples,nearest) {
 const banks=[];
 for(const [edge,a,b] of creekRanges)for(const p of samples){
  const m=p.segmentProgressMeters;
  if(p.segmentId!==edge||m<a||m>b)continue;
  const {center,want}=coastPoolWidth(m,a,b);
  const x=p.x-p.tz*center,z=p.z+p.tx*center;
  const free=(nearest(x,z,32)?.d??32)-7.9;
  if(free>.2)banks.push({x,z,r:Math.min(want,free)+4.8});
 }
 return (x,z)=>banks.some(p=>Math.abs(p.x-x)<p.r&&Math.abs(p.z-z)<p.r&&Math.hypot(p.x-x,p.z-z)<p.r);
}

export function coastPools(THREE,scene,samples,ground,nearest,waterMaterial,gravel){
 const water=[],dist=[],wet=[],tint=[],uv=[],wi=[],bi=[];
 for(const [edge,a,b] of creekRanges){
  const rows=samples.filter(p=>p.segmentId===edge&&p.segmentProgressMeters>=a&&p.segmentProgressMeters<=b);
  let prev;
  for(const p of rows){const m=p.segmentProgressMeters,{bell,center,want}=coastPoolWidth(m,a,b);
   const local=d=>[p.x-p.tz*d,p.z+p.tx*d],C=local(center);
   const free=(nearest(C[0],C[1],32)?.d??32)-7.9,width=Math.max(0,Math.min(want,free));
   if(free<.2){prev=null;continue;}
   const row=[],bank=[[],[]],level=-.095;
   for(const q of [-1,-.78,-.51,-.18,.18,.51,.78,1]){
    const [x,z]=local(center+q*width),e=Math.abs(q);
    row.push(water.length/3);water.push(x,level-.99*fade((e-.78)/.22),z);dist.push((1-e)*width);
   }
   for(const [i,s] of [-1,1].entries())for(const l of [-.29,.08,.34,.68,1]){
    const d=center+s*(width*.81+l*1.93),[x,z]=local(d),g=ground(x,z);
    const ridge=Math.max(0,1-Math.abs(l-.31)*1.31),h=g-.12+bell*ridge*Math.max(0,.23-g+.11*Math.sin(m*.44+s));
    const c=.68+.23*ridge+.10*Math.sin(m*.31+d*.25);
    bank[i].push(wet.length/3);wet.push(x,h,z);uv.push(x*.32,z*.32);tint.push(c*.97,c*.81,c*.57);
   }
   if(prev){
    const strip=(old,next,out)=>{for(let j=1;j<next.length;j++)out.push(old[j-1],old[j],next[j-1],next[j-1],old[j],next[j]);};
    strip(prev.row,row,wi);for(let i=0;i<2;i++)strip(prev.bank[i],bank[i],bi);
   }
   prev={row,bank};
  }
 }
 const make=(p,ix,mat,name,attr)=>{const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));for(const [key,[data,n]] of Object.entries(attr))geo.setAttribute(key,new THREE.Float32BufferAttribute(data,n));geo.setIndex(ix);geo.computeVertexNormals();geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,mat);mesh.name=name;mesh.receiveShadow=true;scene.add(mesh);};
 if(wi.length)make(water,wi,waterMaterial,'Coastal tidal creeks',{aShoreDist:[dist,1],aOcean:[new Float32Array(dist.length),1]});
 if(bi.length)make(wet,bi,new THREE.MeshStandardMaterial({map:gravel,roughness:.88,vertexColors:true,side:THREE.DoubleSide}),'Wet shingle',{uv:[uv,2],color:[tint,3]});
}

export function dressPineStream(THREE,scene,bridge,creek){
 const p=creek.position,steps=p.length/6-1,phase=Math.round(bridge.at*100),r=i=>noise(phase,i);
 const geo=new THREE.IcosahedronGeometry(1,1),coords=geo.attributes.position;
 for(let i=0;i<coords.count;i++){const x=coords.getX(i),y=coords.getY(i),z=coords.getZ(i),j=.93+.105*Math.sin(5*x+6*y-4*z);coords.setXYZ(i,x*j+.12*y,Math.min(.81,y*j),z*j);}
 geo.computeVertexNormals();
 const stones=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({roughness:.84,flatShading:true}),60);
 const dummy=new THREE.Object3D(),tint=new THREE.Color(),verts=[],colors=[];let count=0;
 for(const [k,t] of [.103,.177,.275,.342,.647,.716,.79,.885].entries()){
  const s=k%3===0?1:-1;
  for(let j=0;j<5;j++){
   const seed=k*57+j*7,i=Math.round(t*steps)+(j%3)-1,ix=i*6+(s===1?3:0);
   const a=(r(seed)-.36)*.49,x=p[ix]+bridge.tx*s*a,y=p[ix+1],z=p[ix+2]+bridge.tz*s*a;
   const scale=.115+.255*r(seed+1)+(j===1?.19:0);
   dummy.position.set(x,y-.04,z);dummy.rotation.set(.23*r(seed+2),r(seed+3)*6.28,-.18*r(seed+4));dummy.scale.set(scale*1.26,scale*.81,scale*.92);dummy.updateMatrix();
   stones.setMatrixAt(count,dummy.matrix);stones.setColorAt(count++,tint.setHex([0x766959,0x645f56,0x91846d,0x807d71][seed%4]));
   if(j>1||k===2||k===6)continue;
   for(let l=0;l<15;l++){
    const key=seed*31+l,az=6.283*r(key+71),cx=Math.cos(az),cz=Math.sin(az),rad=.26*r(key+74);
    const X=x+.29*s*bridge.tx+cx*rad,Z=z+.29*s*bridge.tz+cz*rad,H=.34+.51*r(key+76),w=.014+.019*r(key+77),lean=.045+.23*r(key+75);
    const base=[X-w*cz,y-.17,Z+w*cx],foot=[X+w*cz,y-.17,Z-w*cx],a1=[X+.32*lean*cx-w*cz,y+H*.52,Z+.32*lean*cz+w*cx],a2=[X+.32*lean*cx+w*cz,y+H*.52,Z+.32*lean*cz-w*cx];
    verts.push(...base,...foot,...a1,...foot,...a2,...a1,...a1,...a2,X+lean*cx+.06,y+H,Z+lean*cz);
    for(const b of [.46,.46,.74,.46,.8,.74,.74,.8,1]){const c=b*(.78+.22*r(key+99));colors.push(.24*c,.32*c,.077*c);}
   }
  }
 }
 stones.count=count;stones.name='Pine waterline cobbles';stones.receiveShadow=true;stones.computeBoundingSphere();scene.add(stones);
 const blades=new THREE.BufferGeometry();blades.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));blades.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));blades.computeVertexNormals();
 const rush=new THREE.Mesh(blades,new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true}));rush.name='Pine tufted sedges';rush.receiveShadow=true;scene.add(rush);
}

export function mountPineStones(THREE,scene,cuts,rockMap){
 const points=cuts.plants.filter(p=>p.type==='stone');if(!points.length)return;
 cuts.plants=cuts.plants.filter(p=>p.type!=='stone');
 const geo=new THREE.IcosahedronGeometry(1,1),v=geo.attributes.position;
 for(let j=0;j<v.count;j++){
  const x=v.getX(j),y=v.getY(j),z=v.getZ(j),f=.93+.085*Math.sin(x*6.3+y*4.2-z*2.3);
  v.setXYZ(j,x*f+.058*y,Math.min(.71+.13*x+.065*z,y*f),z*f);
 }
 geo.computeVertexNormals();geo.computeBoundingSphere();
 const mat=new THREE.MeshStandardMaterial({map:rockMap,roughness:.98,flatShading:true});
 const obj=new THREE.Object3D(),col=new THREE.Color(),groups=new Map();
 for(const p of points){const k=Math.floor(p.x/250)+','+Math.floor(p.z/250);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}
 for(const entries of groups.values()){
  const mesh=new THREE.InstancedMesh(geo,mat,entries.length);
  entries.forEach((p,i)=>{const w=p.width,k=Math.floor(p.z*13),a=noise(k,i+17);
   obj.position.set(p.x,p.y+.105*w,p.z);obj.rotation.set((a-.5)*.41,p.rotation,(noise(i,k)-.5)*.39);obj.scale.set(.45*w,(.204+.147*a)*w,(.27+.106*noise(k,69))*w);obj.updateMatrix();
   mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,col.setRGB(1.12+.43*a,1.04+.45*a,.89+.46*a));
  });
  mesh.name='Pine fractured scree';mesh.receiveShadow=true;mesh.castShadow=true;mesh.computeBoundingSphere();scene.add(mesh);
 }
}
