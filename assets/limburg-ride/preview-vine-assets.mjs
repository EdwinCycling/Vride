// Small, serrated grape leaves on crossed, bent sprays. Each vine remains an
// instance, so the foliage can be drawn in batches.
export function createVineSprays(T){
  const positions=[],uv=[],indices=[];
  for(const [angle,shift] of [[Math.PI/2-.65,-.2],[Math.PI/2+.63,.2],[Math.PI/2,0]]){
    const c=Math.cos(angle),s=Math.sin(angle),base=positions.length/3;
    for(let j=0;j<=2;j++)for(let i=0;i<=3;i++){
      const u=i/3,v=j/2,px=(u-.5)*2,py=(v-.5)*2;
      const pz=.22*Math.sin(u*Math.PI)*Math.sin(v*Math.PI)+shift;
      positions.push(c*px+s*pz,py,s*-px+c*pz);
      uv.push(u,v);
      if(i<3&&j<2){const a=base+j*4+i;indices.push(a,a+1,a+4,a+1,a+5,a+4);}
    }
  }
  const g=new T.BufferGeometry();
  g.setIndex(indices);g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
}

export function createVineLeafTexture(T,canvasFactory=()=>document.createElement('canvas')){
  const canvas=canvasFactory();canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');let seed=4281;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const outline=[[0,.76],[-.12,.62],[-.42,.66],[-.37,.48],[-.72,.38],[-.61,.26],[-.96,0],
    [-.75,-.10],[-.88,-.34],[-.57,-.31],[-.65,-.60],[-.34,-.51],[-.32,-.81],[-.15,-.69],
    [0,-1],[.15,-.69],[.32,-.81],[.34,-.51],[.65,-.60],[.57,-.31],[.88,-.34],[.75,-.10],
    [.96,0],[.61,.26],[.72,.38],[.37,.48],[.42,.66],[.12,.62]];
  const colors=['#688d3b','#78984a','#527a34','#829f4e','#64883e'];
  c.lineCap='round';c.strokeStyle='#77664a';c.lineWidth=5;
  c.beginPath();c.moveTo(256,512);c.quadraticCurveTo(226,286,266,37);c.stroke();
  for(let i=0;i<14;i++){
    const x=75+(i%3)*171+(rand()-.5)*31,y=62+Math.floor(i/3)*98+(rand()-.5)*22;
    const radius=54+rand()*19;
    c.save();c.translate(x,y);c.rotate((rand()-.5)*2.1);c.scale(radius,radius);
    c.beginPath();outline.forEach(([a,b],n)=>n?c.lineTo(a,b):c.moveTo(a,b));c.closePath();
    c.fillStyle=colors[Math.floor(rand()*colors.length)];c.fill();
    c.strokeStyle='rgba(43,74,25,.75)';c.lineWidth=.024;c.stroke();
    c.strokeStyle='rgba(187,196,105,.65)';c.lineWidth=.027;
    for(const [a,b] of [[0,-.92],[-.58,-.54],[-.86,-.04],[-.63,.37],[.58,-.54],[.86,-.04],[.63,.37]]){
      c.beginPath();c.moveTo(0,.64);c.quadraticCurveTo(a*.24,b*.25,a,b);c.stroke();
    }
    c.restore();
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return texture;
}
