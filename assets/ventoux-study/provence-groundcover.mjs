// Small, instanced 3-D plants for the Provence verge. Each form is built
// from curved leaves and stems. The source habitat controls placement.
export function makeProvenceGroundcover(T,kind){
  if(!['fern','herbs','cushion','turf'].includes(kind))throw Error('Onbekende plantvorm');
  let seed={fern:5311,herbs:32877,cushion:9183,turf:6137}[kind];
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const p=[],col=[],ix=[],colour=new T.Color();
  const vertex=(x,y,z,hex,light=1)=>{
    const i=p.length/3;colour.setHex(hex);p.push(x,y,z);
    col.push(colour.r*light,colour.g*light,colour.b*light);return i;
  };
  function blade(x,y,z,a,len,rise,width,hex,curve=.20){
    const dx=Math.cos(a),dz=Math.sin(a),s=Math.sin(a+1.1),c=Math.cos(a+1.1);
    let last=-1;
    for(let k=0;k<=3;k++){
      const t=k/3,w=width*(k===3?.025:(.45+Math.sin(Math.PI*t)*.55)),
        xx=x+dx*len*t+c*len*curve*t*t,zz=z+dz*len*t+s*len*curve*t*t,
        yy=y+rise*(t*1.35-t*t*.35);
      const n=vertex(xx-dz*w,yy,zz+dx*w,hex,.71+t*.29);
      vertex(xx+dz*w,yy,zz-dx*w,hex,.78+t*.24);
      if(last>=0)ix.push(last,last+1,n,last+1,n+1,n);last=n;
    }
  }
  function leaflet(x,y,z,a,l,w,h,hex){
    const dx=Math.cos(a),dz=Math.sin(a),nx=-dz,nz=dx;
    const b=vertex(x,y,z,hex,.73);
    const l1=vertex(x+dx*l*.48+nx*w,y+h*.70,z+dz*l*.48+nz*w,hex,.92);
    const m=vertex(x+dx*l*.52,y+h*.83,z+dz*l*.52,hex,1.08);
    const r=vertex(x+dx*l*.48-nx*w,y+h*.70,z+dz*l*.48-nz*w,hex,.88);
    const t=vertex(x+dx*l,y+h,z+dz*l,hex,1.02);
    ix.push(b,l1,m,b,m,r,l1,t,m,m,t,r);
  }
  if(kind==='fern'){
    for(let f=0;f<6;f++){
      const a=f*2.39996+rand()*.24,dx=Math.cos(a),dz=Math.sin(a),
        len=.34+rand()*.25,h=.26+rand()*.26;
      blade(0,-.035,0,a,len,h,.012,0x697b3a,.02);
      for(let j=1;j<=4;j++){
        const t=j/5,x=dx*len*t,z=dz*len*t,y=-.035+h*(t*1.35-t*t*.35);
        for(const side of [-1,1])leaflet(x,y,z,a+side*(.95-t*.36),
          (.105-t*.048)*(.85+rand()*.28),.018*(1-t*.38),.025,rand()>.5?0x728a45:0x849651);
      }
    }
  }else if(kind==='herbs'){
    for(let j=0;j<13;j++){
      const a=j*2.39996+rand()*.3;
      blade(0,-.035,0,a,.13+rand()*.25,.18+rand()*.28,.018+rand()*.012,
        j%3===0?0x9a975e:0x79854c,.15);
    }
    // Small thyme flowers, grouped at the tips rather than a solid colour carpet.
    for(let j=0;j<5;j++){
      const a=j*2.39996,r=.09+rand()*.14,x=Math.cos(a)*r,z=Math.sin(a)*r,y=.28+rand()*.20;
      blade(x*.32,-.02,z*.32,a,r*.8,y,.008,0x78844b,0);
      for(let k=0;k<5;k++)leaflet(x,y-.015,z,k*Math.PI*2/5,.036,.014,.026,
        j%2?0xb688a1:0xc39ab0);
    }
  }else if(kind==='turf'){
    // Fine curved blades give the verge a continuous, irregular silhouette.
    for(let j=0;j<15;j++){
      const a=j*2.39996+rand()*.32,dx=Math.cos(a),dz=Math.sin(a),
        r=Math.sqrt(rand())*.15,x=dx*r,z=dz*r,h=.10+rand()*.19,
        lean=.04+rand()*.12,w=.008+rand()*.008;
      const hex=[0x77824c,0x899455,0x99945d,0x6d8046][j%4];
      const b=vertex(x-dz*w,-.035,z+dx*w,hex,.64);
      vertex(x+dz*w,-.035,z-dx*w,hex,.70);
      const m=vertex(x+dx*lean*.32-dz*w*.62,h*.58,z+dz*lean*.32+dx*w*.62,hex,.90);
      vertex(x+dx*lean*.32+dz*w*.62,h*.58,z+dz*lean*.32-dx*w*.62,hex,.95);
      const t=vertex(x+dx*lean,h,z+dz*lean,hex,1.08);
      ix.push(b,b+1,m,b+1,m+1,m,m,m+1,t);
    }
  }else{
    for(let j=0;j<18;j++){
      const a=j*2.39996,r=Math.sqrt(j/18)*.14;
      blade(Math.cos(a)*r,-.032,Math.sin(a)*r,a,.045+rand()*.11,
        .06+rand()*.15,.012+rand()*.011,j%3?0x81865a:0x9b9b71,.1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(ix);
  g.computeVertexNormals();g.computeBoundingSphere();return g;
}
