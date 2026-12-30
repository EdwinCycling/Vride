// Original paintwork for the vRide Mountain Series. No image/font requests for wayfinding.
import {PASS_CLEARANCE,worldCorner} from './mountain-pass-plan.js?v=2';
const ink='#152e35', paper='#f5ecd7', orange='#d9572a', gold='#ffc060', blue='#16687a';
const words={
  nl:{climb:'BEKLIMMING',descent:'AFDALING',approach:'NAAR DE TOP',height:'HOOGTE',summit:'BERGTOP',toGo:'TOT DE TOP',avg:'GEM.',pass:'BERGPAS',virtual:'VIRTUELE HOOGTE',gain:'HOOGTEMETERS'},
  en:{climb:'CLIMB',descent:'DESCENT',approach:'FINAL APPROACH',height:'ELEVATION',summit:'SUMMIT',toGo:'TO THE SUMMIT',avg:'AVG',pass:'MOUNTAIN PASS',virtual:'VIRTUAL ELEVATION',gain:'ELEVATION GAIN'},
  de:{climb:'ANSTIEG',descent:'ABFAHRT',approach:'ZUM GIPFEL',height:'HÖHE',summit:'GIPFEL',toGo:'BIS ZUM GIPFEL',avg:'Ø',pass:'BERGPASS',virtual:'VIRTUELLE HÖHE',gain:'HÖHENMETER'}
};
const letter=(g,txt,x,y,size,color,weight=750,max,align='left')=>{g.fillStyle=color;g.textAlign=align;g.font=weight+' '+size+'px system-ui, sans-serif';g.fillText(txt,x,y,max);};
const poly=(g,pts,fill)=>{g.beginPath();for(const [i,p] of pts.entries())i?g.lineTo(...p):g.moveTo(...p);g.closePath();g.fillStyle=fill;g.fill();};
function ridge(g,x,y,w,h,fg,shade){
  const px=(a,b)=>[x+a*w,y+b*h];
  poly(g,[px(0,1),px(.27,.39),px(.37,.54),px(.61,0),px(1,1)],fg);
  poly(g,[px(.61,0),px(.54,.44),px(.64,.36),px(.7,.57),px(.72,.49),px(1,1)],shade);
  poly(g,[px(.19,.62),px(.27,.39),px(.37,.54),px(.33,.68),px(.27,.57)],shade);
}
function topo(g,w,h,accent,a=.18){
  g.save();g.strokeStyle=accent;g.globalAlpha=a;g.lineWidth=2;
  for(let k=0;k<23;k++){g.beginPath();for(let j=0;j<=110;j++){
    const t=j/110*2*Math.PI,r=(k+6)*h*.068*(1+.09*Math.sin(t*4+.9)+.06*Math.sin(t*7-1.6)+.08*Math.sin(t*2+.32*k));
    const x=w*.86+Math.cos(t)*r*1.65,y=h*.92+Math.sin(t)*r;
    j?g.lineTo(x,y):g.moveTo(x,y);
  }g.closePath();g.stroke();}g.restore();
}
export function paintPassFace(canvas,e,language='en'){
  const l=words[language]||words.en,locale=language==='nl'?'nl-NL':language==='de'?'de-DE':'en-GB';
  const n=(v,d=0)=>new Intl.NumberFormat(locale,{minimumFractionDigits:d,maximumFractionDigits:d}).format(v);
  const arch=e.kind==='summit',desc=e.kind==='descent',approach=e.kind==='approach',s=e.stats, accent=desc?blue:orange;
  canvas.width=arch?1536:768;canvas.height=arch?224:512;const W=canvas.width,H=canvas.height,g=canvas.getContext('2d');
  g.fillStyle=paper;g.fillRect(0,0,W,H);g.textBaseline='alphabetic';topo(g,W,H,ink,.12);
  if(arch){
    g.fillStyle=ink;g.fillRect(0,0,290,H);poly(g,[[268,0],[322,0],[279,H],[225,H]],ink);
    g.fillStyle=orange;g.fillRect(0,0,18,H);ridge(g,55,31,148,88,paper,gold);
    letter(g,'V R I D E',55,161,31,paper,860);letter(g,'MOUNTAIN SERIES',54,189,15,'#acd1c7',700);
    letter(g,l.summit+'   /   '+l.pass,342,59,32,orange,840,650);
    letter(g,s.name.toLocaleUpperCase(locale),335,161,113,ink,860,730);
    g.fillStyle=orange;g.fillRect(335,184,184,6);g.fillStyle=ink;g.fillRect(1160,26,3,174);
    letter(g,'ALT.',1206,66,34,ink,780);letter(g,n(s.height)+' m',1204,141,71,ink,850,293);
    letter(g,l.virtual,1207,186,20,ink,720,275);
  }else{
    g.fillStyle=ink;g.fillRect(0,0,W,138);
    g.fillStyle=accent;g.fillRect(0,0,142,138);
    if(desc){ // Down ramp + wheels: readable even without the blue hue.
      poly(g,[[19,58],[127,121],[19,121]],paper);g.strokeStyle=paper;g.lineWidth=8;
      g.beginPath();g.moveTo(44,33);g.lineTo(112,76);g.lineTo(109,52);g.moveTo(112,76);g.lineTo(87,78);g.stroke();
    }else ridge(g,17,28,110,80,paper,gold);
    letter(g,'VRIDE  /  MOUNTAIN SERIES',165,40,20,'#b7d4cb',680);
    letter(g,l[e.kind],161,104,50,paper,840,576);
    letter(g,s.name,38,235,83,ink,835,690);
    g.fillStyle=accent;g.fillRect(39,261,678,5);
    if(approach){
      letter(g,n(e.remaining)+' m',35,382,110,ink,850,455);
      letter(g,l.toGo,41,443,32,ink,750);
      g.fillStyle=accent;g.fillRect(525,302,192,146);
      ridge(g,552,329,139,94,paper,desc?'#75c4c6':gold);
    }else{
      letter(g,n(s.km,1)+' km',39,355,72,ink,850,370);
      letter(g,(desc?'−':'+')+n(s.gain)+' m',42,429,49,ink,690,383);
      g.fillStyle=accent;g.fillRect(425,294,292,154);
      letter(g,(desc?'−':'+')+n(s.avg,1)+'%',571,375,65,'#fff6e3',840,258,'center');
      letter(g,l.avg,571,416,27,'#fff6e3',700,236,'center');
    }
    g.fillStyle=ink;g.fillRect(0,473,W,39);
    letter(g,desc?'↓   '+l.descent:approach?'▲   '+l.summit:'▲   '+(s.category==='HC'?'HC':'CAT. '+s.category)+(s.provisional?'*':''),39,501,23,paper,750,250);
    letter(g,'ALT. '+n(s.height)+' m    /    vR',718,501,21,paper,710,360,'right');
  }
  return canvas;
}

// A few instanced primitive types per installation instead of one draw call per brace or railing picket.
export function createPassWorkshop(T,language='en'){
  const cube=new T.BoxGeometry(1,1,1),tube=new T.CylinderGeometry(1,1,1,10);
  const steel=new T.MeshStandardMaterial({color:0xffffff,roughness:.56,metalness:.40});
  const stone=new T.MeshStandardMaterial({color:0xffffff,roughness:.92,metalness:.02});
  const faces=new Map(),tmp=new T.Object3D(),up=new T.Vector3(0,1,0);
  const axis=(a,b)=>new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  const face=(e)=>{
    const k=[e.stats.name,e.kind,e.stats.km,e.remaining,e.stats.height].join('|');if(faces.has(k))return faces.get(k);
    const tex=new T.CanvasTexture(paintPassFace(document.createElement('canvas'),e,language));
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    const m=new T.MeshBasicMaterial({map:tex,toneMapped:false});faces.set(k,m);return m;
  };
  function painted(parent,e,w,h,y,x=0,z=.093,two=false){
    const geometry=new T.PlaneGeometry(w,h),m=face(e),a=new T.Mesh(geometry,m);
    a.position.set(x,y,z);parent.add(a);
    if(two){const b=new T.Mesh(geometry,m);b.rotation.y=Math.PI;b.position.set(x,y,-z);parent.add(b);}
  }
  function batch(parent){
    const g=[[],[],[]],colors=[[],[],[]];
    const add=(i,p,q,scale,color)=>{tmp.position.set(...p);tmp.quaternion.copy(q);tmp.scale.set(...scale);tmp.updateMatrix();g[i].push(tmp.matrix.clone());colors[i].push(color);};
    const identity=new T.Quaternion(),box=(p,s,c,type=0)=>add(type,p,identity,s,c);
    const rod=(a,b,r,c)=>{const dir=axis(a,b),len=dir.length();if(len<.001)return;
      add(1,a.map((v,i)=>(v+b[i])/2),new T.Quaternion().setFromUnitVectors(up,dir.multiplyScalar(1/len)),[r,len,r],c);
    };
    return {box,rod,finish(){for(let i=0;i<3;i++){if(!g[i].length)continue;const mesh=new T.InstancedMesh(i===1?tube:cube,i===2?stone:steel,g[i].length);
      for(let j=0;j<g[i].length;j++){mesh.setMatrixAt(j,g[i][j]);mesh.setColorAt(j,new T.Color(colors[i][j]));}
      mesh.receiveShadow=true;mesh.castShadow=true;mesh.computeBoundingSphere();parent.add(mesh);}}};
  }
  const pos=(node,f)=>{node.position.set(f.x,f.y,f.z);node.rotation.y=Math.atan2(-f.tx,-f.tz);return node;};
  const local=(f,p)=>{const dx=p.x-f.x,dz=p.z-f.z;return [-f.tz*dx+f.tx*dz,p.y-f.y,-f.tx*dx-f.tz*dz];};
  const steelCol=0x9ca9aa,dark=0x33474b,amber=0xeb743a,concrete=0x8e8d82;
  function barrier(parent,d,baseF){
    const f=d.frame,g=new T.Group();g.position.set(...local(baseF,f));g.rotation.y=Math.atan2(-f.tx,-f.tz)-Math.atan2(-baseF.tx,-baseF.tz);parent.add(g);
    const b=batch(g),sign=d.side,x=d.near*sign,far=d.far*sign,z0=-1.42,z1=1.42;
    const depth=Math.max(.22,Math.min(3.2,f.y-d.terrain+.20));
    b.box([(far+x)/2,(-.04-depth)/2,0],[Math.abs(far-x)+.32,depth-.04,2.95],0x858073,2);
    b.box([(far+x)/2,-.048,0],[Math.abs(far-x)+.34,.075,2.96],0x938b75,2);
    for(const z of [-1.03,-.33,.37,1.07])b.box([(far+x)/2,-.009,z],[Math.abs(far-x)+.32,.004,.015],0x70695b,2);
    const top=1.01,low=.26;
    b.rod([x,top,z0+.1],[x,top,z1-.1],.040,steelCol);
    b.rod([x,low,z0],[x,low,z1],.034,steelCol);
    for(const z of [z0,z1]){
      b.rod([x,.07,z],[x,top-.10,z],.043,steelCol);
      b.rod([x,top-.10,z],[x,top,z-Math.sign(z)*.1],.04,steelCol);
      b.rod([x-.20,.045,z],[x+.20,.045,z],.035,dark);
    }
    for(let i=1;i<=13;i++){const z=z0+(z1-z0)*i/14;b.rod([x,low+.02,z],[x,top-.025,z],.0145,steelCol);}
    // Keep frequent openings and front-to-back depth visible; no opaque adverts in front of the spectators.
    const anchor=(z)=>[sign*(d.near+.83),-.006,z];
    b.finish();return {group:g,anchor};
  }
  function build(entry){
    const e=entry,f=e.f,group=pos(new T.Group(),f);group.name='vRide · '+e.stats.name+' · '+e.kind;
    const base=batch(group), trim=new T.Group();group.add(trim);const b=batch(trim),fans=[];
    if(e.kind==='summit'){
      const a=e.span,head=PASS_CLEARANCE.headroom+.08,top=head+1.23;
      for(const sign of [-1,1]){
        const x=sign*a;
        const bed=e.bases.find(b=>Math.abs(b.x-x)<.01)?.dy??-.16;
        base.box([x,bed+.01,0],[.94,.29,.96],concrete,2);base.box([x,bed+.19,0],[.75,.085,.79],dark);
        for(const ox of [-.24,.24])for(const oz of [-.25,.25])base.rod([x+ox,bed+.16,oz],[x+ox,top+.05,oz],.065,steelCol);
        if(bed<-.65){for(const z of [-.25,.25])b.rod([x-.24,bed+.20,z],[x+.24,.25,z],.05,dark);}
        for(let i=0;i<6;i++)for(const oz of [-.25,.25]){const y=.12+i*(top-.1)/6,dy=(top-.1)/6;
          b.rod([x+(i%2?.24:-.24),y,oz],[x+(i%2?-.24:.24),y+dy,oz],.034,steelCol);
          if(i%2===0)b.rod([x-.24,y,oz],[x+.24,y,oz],.029,dark);
        }
        for(const side of [-.24,.24])for(let i=0;i<5;i++){const y=.12+i*(top-.1)/5,dy=(top-.1)/5;
          b.rod([x+side,y,i%2?.25:-.25],[x+side,y+dy,i%2?-.25:.25],.031,steelCol);}
        base.box([x,1.05,0],[.65,1.46,.65],0x275659);
        base.box([x,1.64,.33],[.65,.115,.035],amber);base.box([x,.48,.33],[.65,.06,.035],0xf4cc83);
        for(const ox of [-.28,.28])for(const oz of [-.31,.31])b.rod([x+ox,bed+.222,oz],[x+ox,bed+.26,oz],.052,dark);
      }
      for(const y of [head,top])for(const z of [-.25,.25])base.rod([-a-.24,y,z],[a+.24,y,z],.07,dark);
      const n=14;
      for(let j=0;j<n;j++){const x=-a+j*2*a/n,nx=-a+(j+1)*2*a/n;
        for(const z of [-.25,.25])b.rod([x,j%2?head:top,z],[nx,j%2?top:head,z],.04,steelCol);
        if(j%2===0)b.rod([x,head,-.25],[x,head,.25],.033,dark);}
      // Double-faced printed tension cloth. Reversed approach sees readable text, never mirrored lettering.
      const bw=a*2-.45,bh=1.32,by=top+.03;
      base.box([0,by,0],[bw+.075,bh+.06,.74],0x24454a);
      painted(group,e,bw,bh,by,0,.375,true);
      // Soft banner bindings and pop-rivets, kept off the print.
      for(let i=0;i<=12;i++){const x=bw*(-.49+.98*i/12);for(const y of [by-bh/2-.022,by+bh/2+.022])
        b.rod([x-.037,y,-.37],[x+.037,y,.37],.022,0xd7b47c);}
      const ends=[];for(const deck of e.decks)ends.push(barrier(trim,deck,f));
      ends.forEach((v,i)=>{if((i%3)!==1||i===1)fans.push({root:v.group,position:v.anchor(i%2?.33:-.42),variant:(i+(e.stats.category==='HC'?2:0))%4,mirror:i%2===0,phase:1.6*i});});
    }else{
      const x=e.boardX,w=PASS_CLEARANCE.boardWidth,h=PASS_CLEARANCE.boardHeight,y=1.87;
      for(const ox of [-.76,.76]){
        const bed=e.bases.find(a=>Math.abs(a.x-x-ox)<.01)?.dy??-.16;
        base.rod([x+ox,bed-.12,-.09],[x+ox,y+.62,-.09],.063,steelCol);
        // A visible baseplate belongs on the actual bank, not halfway up a post.
        b.box([x+ox,bed+.016,-.09],[.34,.19,.35],concrete,2);
        b.box([x+ox,bed+.119,-.09],[.22,.025,.23],dark);
      }
      base.box([x,y,0],[w+.08,h+.08,.135],0x9daaaa);
      // The unprinted back is ribbed aluminium, not an instruction facing the wrong way.
      for(const y0 of [1.32,2.35])b.box([x,y0,-.105],[w*.93,.053,.085],steelCol);
      painted(group,e,w,h,y,x,.0705);
    }
    base.finish();b.finish();return {group,trim,fans};
  }
  return {build};
}
