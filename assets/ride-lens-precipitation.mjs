/** Camera glass droplets. Coordinates and travel are relative to screen height. */
export function createLensPrecipitation(document,container=document.body){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.className='ride-lens-precipitation';canvas.setAttribute('aria-hidden','true');
 Object.assign(canvas.style,{position:'fixed',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'3',display:'none'});
 container.append(canvas);
 let drops=[],credit=0,width=0,height=0,seed=31723;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 function resize(){
  const w=window.innerWidth,h=window.innerHeight,dpr=Math.min(1.5,window.devicePixelRatio||1);
  if(w===width&&h===height)return;
  width=w;height=h;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
 }
 function update(dt,{rain=0,snow=0}={}){
  dt=Math.max(0,Math.min(.1,Number(dt)||0));resize();
  const intensity=Math.max(0,Math.min(1,Math.max(rain,snow)));
  if(intensity>.01){
   credit+=dt*(5+intensity*30);
   while(credit>=1&&drops.length<75){
    credit--;const icy=snow>rain&&random()<snow;
    const size=(.0025+random()**1.4*(.004+intensity*.012))*(icy?.85:1);
    drops.push({x:random(),y:random(),size,age:0,life:3+random()*5,slide:.3+random()*.7,icy,drift:(random()-.5)*.012});
   }
   credit=Math.min(credit,1);
  } else credit=0;
  drops=drops.filter(d=>{d.age+=dt;return d.age<d.life;});
  canvas.style.display=drops.length?'block':'none';
  if(!drops.length)return;
  ctx.clearRect(0,0,width,height);
  for(const d of drops){
   const t=d.age/d.life,slide=Math.max(0,(t-.15)/.85),travel=.15*d.slide*slide*slide;
   const x=d.x*width+d.drift*height*slide,y=(d.y+travel)*height;
   const r=d.size*height*(1-slide)**.72;if(r<.5||y>height+r)continue;
   ctx.save();ctx.translate(x,y);ctx.scale(1,d.icy?1.05:1.28);
   const g=ctx.createRadialGradient(-r*.32,-r*.38,r*.08,0,0,r);
   g.addColorStop(0,d.icy?'rgba(246,250,255,.70)':'rgba(242,250,255,.48)');
   g.addColorStop(.47,d.icy?'rgba(192,216,231,.42)':'rgba(154,194,215,.12)');
   g.addColorStop(.82,'rgba(63,94,112,.25)');g.addColorStop(1,'rgba(222,239,250,.48)');
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='rgba(255,255,255,.48)';ctx.beginPath();ctx.ellipse(-r*.27,-r*.48,r*.22,r*.09,-.3,0,Math.PI*2);ctx.fill();
   ctx.restore();
  }
 }
 return {update,dispose(){canvas.remove();drops=[];}};
}
