// Representative trees for the Ventoux. Positions are inferred from mapped
// habitat. These shapes do not identify individual surveyed trees.
export function makeProvenceTree(T,kind,high=true){
  if(!['cedar','oak','beech','aleppo','fir'].includes(kind))throw Error('Unknown Provence tree');
  let seed={cedar:8327,oak:27711,beech:34819,aleppo:61270,fir:18729}[kind];
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const p=[],col=[],fol=[],ix=[],C=new T.Color(),up=new T.Vector3(0,1,0);
  function vertex(v,hex,leaf,shade=1){
    const n=p.length/3;C.setHex(hex);p.push(v.x,v.y,v.z);
    col.push(C.r*shade,C.g*shade,C.b*shade);fol.push(leaf);return n;
  }
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  function branch(points,radii,sides=5){
    const rings=[];
    for(let i=0;i<points.length;i++){
      const direction=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize();
      const a=direction.clone().cross(Math.abs(direction.y)>.92?V(1,0,0):up).normalize();
      const b=direction.clone().cross(a).normalize(),ring=[];
      for(let j=0;j<sides;j++){
        const t=j*Math.PI*2/sides,r=radii[i]*(1+.055*Math.sin(j*3+i));
        ring.push(vertex(points[i].clone().addScaledVector(a,Math.cos(t)*r)
          .addScaledVector(b,Math.sin(t)*r),0x6a5542,0,.84+.15*random()));
      }rings.push(ring);
    }
    for(let i=1;i<rings.length;i++)for(let j=0;j<sides;j++){
      const k=(j+1)%sides,a=rings[i-1][j],b=rings[i-1][k],c=rings[i][j],d=rings[i][k];
      ix.push(a,b,c,b,d,c);
    }
  }
  function crown(c,rx,ry,rz,angle,hex){
    const sides=high?9:7,levels=high?4:3,rings=[],co=Math.cos(angle),si=Math.sin(angle);
    const point=(x,y,z,shade)=>vertex(V(c.x+x*co-z*si,c.y+y,c.z+x*si+z*co),hex,1,shade);
    const bottom=point(0,-ry,0,.65),top=point(0,ry,0,1.10),phase=random()*6.28;
    for(let j=1;j<=levels;j++){
      const a=Math.PI*j/(levels+1),y=-Math.cos(a),r=Math.sin(a),ring=[];
      for(let i=0;i<sides;i++){
        const t=i*Math.PI*2/sides,rough=.84+random()*.29+.08*Math.sin(t*3+phase+j);
        ring.push(point(Math.cos(t)*rx*r*rough,ry*(y+.12*Math.sin(t*3+phase)),
          -Math.sin(t)*rz*r*rough,.78+.20*(y+1)/2+random()*.13));
      }rings.push(ring);
    }
    for(let i=0;i<sides;i++){
      const k=(i+1)%sides;ix.push(bottom,rings[0][k],rings[0][i],top,rings.at(-1)[i],rings.at(-1)[k]);
      for(let j=1;j<levels;j++)ix.push(rings[j-1][i],rings[j-1][k],rings[j][i],
        rings[j-1][k],rings[j][k],rings[j][i]);
    }
  }
  if(kind==='cedar'){
    const palette=[0x476447,0x526d49,0x5c7552,0x3e5b42];
    branch([V(0,-.22,0),V(.04,2,0),V(-.13,5.5,.04),V(.14,8,.08),V(.08,10.2,0)],
      [.35,.25,.17,.095,.025],high?7:5);
    for(let tier=0;tier<5;tier++){
      const t=tier/4,y=3.0+t*6.7,span=3.25*(1-t*.58),count=tier<3?4:3;
      for(let j=0;j<count;j++){
        const a=tier*2.39996+j*Math.PI*2/count+(random()-.5)*.32,
          dx=Math.cos(a),dz=Math.sin(a),r=span*(.78+random()*.22);
        const root=V(-.08,y+.23,0),mid=V(dx*r*.55,y-.13,dz*r*.55),tip=V(dx*r,y+.10,dz*r);
        if(high||tier<2)branch([root,mid,tip],[.12*(1-t*.65),.075*(1-t*.55),.024],high?5:3);
        crown(V(dx*r*.68,y+.13,dz*r*.68),r*.63,.42+(1-t)*.18,r*.42,a,palette[(tier+j)%4]);
        if(high){
          const sign=j%2?1:-1;
          crown(V(dx*r*.85-dz*r*.28*sign,y+.05,dz*r*.85+dx*r*.28*sign),
            r*.36,.32,r*.30,a+.35*sign,palette[(tier+j+1)%4]);
        }
      }
    }
    crown(V(.08,10.0,0),.9,.55,.83,.3,palette[1]);
  }else if(kind==='fir'){
    const palette=[0x456341,0x516e46,0x58754c,0x3e5b3c];
    branch([V(0,-.24,0),V(.04,3,0),V(-.08,6.8,.04),V(.07,10.4,0)],
      [.34,.24,.14,.026],high?7:5);
    for(let tier=0;tier<7;tier++){
      const t=tier/6,y=2.3+t*7.7,span=3.0*Math.pow(1-t,.80)+.20,count=tier<4?4:3;
      for(let j=0;j<count;j++){
        const a=tier*2.39996+j*Math.PI*2/count+(random()-.5)*.36,
          dx=Math.cos(a),dz=Math.sin(a),r=span*(.77+random()*.23),
          yy=y+(random()-.5)*.30;
        if(high)branch([V(0,yy+.24,0),V(dx*r*.55,yy-.20,dz*r*.55),
          V(dx*r,yy-.14,dz*r)],[.10*(1-t*.60),.055,.013],4);
        crown(V(dx*r*.62,yy,dz*r*.62),r*.62,.28+(1-t)*.24,r*.32,a,palette[(tier+j)%4]);
        if(high&&tier<5){
          const sign=j%2?1:-1;
          crown(V(dx*r*.80-dz*r*.23*sign,yy-.08,dz*r*.80+dx*r*.23*sign),
            r*.32,.24,r*.25,a+sign*.40,palette[(tier+j+1)%4]);
        }
      }
    }
    crown(V(.07,10.15,0),.40,.53,.40,.2,palette[1]);
  }else if(kind==='beech'||kind==='aleppo'){
    const pine=kind==='aleppo';
    const palette=pine?[0x697847,0x71834d,0x566c40,0x7b8952]:
      [0x647b42,0x74884b,0x58713c,0x809354];
    const trunk=pine?[V(0,-.25,0),V(.23,2.4,-.14),V(-.22,5.2,.08),V(.2,8.0,0)]:
      [V(0,-.25,0),V(.08,2.8,-.10),V(-.10,5.8,.12),V(.14,9.1,0)];
    branch(trunk,[.38,.29,.19,.055],high?7:5);
    const count=pine?8:9;
    for(let j=0;j<count;j++){
      const t=j/(count-1),a=j*2.39996+random()*.23,dx=Math.cos(a),dz=Math.sin(a);
      const y=pine?3.5+t*3.4:2.7+t*4.8,r=(pine?3.1:2.35)*(1-.32*t)*(.82+.24*random());
      const mid=V(dx*r*.55,y+1.0,dz*r*.55),tip=V(dx*r,y+(pine?1.38:1.75),dz*r);
      branch([V(0,y,0),mid,tip],[.16*(1-.45*t),.085,.025],high?5:3);
      const rx=pine?1.68:1.28,ry=pine?.74:1.38;
      crown(tip,rx,ry,rx*.83,a,palette[j%4]);
      if(high)for(const side of [-1,1]){
        const c=V(tip.x-dz*.75*side,tip.y+.20+random()*.20,tip.z+dx*.75*side);
        crown(c,rx*.61,ry*.68,rx*.59,a+side*.37,palette[(j+1)%4]);
      }
    }
    crown(V(.14,pine?8.6:9.2,0),pine?1.8:1.3,pine?.72:1.3,1.3,.3,palette[1]);
  }else{
    const palette=[0x58683b,0x657742,0x71814a,0x4e6438,0x77864b];
    branch([V(0,-.24,0),V(.13,1.8,-.1),V(-.16,3.8,.08),V(.12,6.6,.12)],
      [.39,.28,.19,.075],high?7:5);
    for(let j=0;j<7;j++){
      const a=j*2.39996+.2*random(),dx=Math.cos(a),dz=Math.sin(a),t=j/6,
        y=2.7+t*2.75,r=(2.65-t*.95)*(.84+random()*.22),
        mid=V(dx*r*.52,y+.8,dz*r*.52),tip=V(dx*r,y+1.6,dz*r);
      branch([V(0,y,0),mid,tip],[.15*(1-t*.45),.09,.025],high?5:3);
      crown(tip,1.25,1.15,1.15,a,palette[j%5]);
      if(high)for(const side of [-1,1]){
        const c=V(tip.x-dz*.72*side,tip.y+.22+random()*.35,tip.z+dx*.72*side);
        crown(c,.77,.78,.72,a+side*.4,palette[(j+2)%5]);
      }
    }
    crown(V(.10,7.35,.1),1.45,1.48,1.4,.4,palette[2]);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setAttribute('alpineFoliage',new T.Float32BufferAttribute(fol,1));
  g.setIndex(ix);g.computeVertexNormals();return g;
}
