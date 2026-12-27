// Representative Dutch coastal facade patterns from six material families.
// This is texture decoration only, not a survey of individual openings.
export const COAST_FACADE_COLS=4,COAST_FACADE_ROWS=6,COAST_FACADE_TILE=128;
export const facadeUV=(u,v,seed)=>[(u+(seed%COAST_FACADE_COLS))/COAST_FACADE_COLS,v/COAST_FACADE_ROWS];
const palettes=[['#977060','#765044','#dbcebc'],['#b7a08a','#88715d','#ded0b6'],['#dedbd0','#b6ad98','#ece8dd'],['#807067','#615247','#cebba3'],['#c2bfb5','#8c877a','#e8e4d9'],['#aa8064','#7d604e','#ceb59b']];
export function coastalFacadeAtlas(T,doc,style){
 if(!doc)return null;const c=doc.createElement('canvas'),N=COAST_FACADE_TILE;c.width=N*COAST_FACADE_COLS;c.height=N*COAST_FACADE_ROWS;const ctx=c.getContext('2d'),[body,joint,trim]=palettes[style],modern=style===2||style===4;
 for(let floor=0;floor<COAST_FACADE_ROWS;floor++)for(let bay=0;bay<COAST_FACADE_COLS;bay++){
  const variant=(style*7+floor*3+bay*5)%11;ctx.save();ctx.translate(bay*N,(COAST_FACADE_ROWS-1-floor)*N);ctx.fillStyle=body;ctx.fillRect(0,0,N,N);
  if(!modern){for(let row=0;row<20;row++)for(let col=-1;col<5;col++){ctx.globalAlpha=.10+((row*19+col*13+variant*7+70)%9)*.018;ctx.fillStyle=(row+col+variant)%4===0?joint:trim;ctx.fillRect(col*29+(row%2)*14,row*6.4,27.8,5.25);}}else{ctx.globalAlpha=.14;ctx.fillStyle=joint;ctx.fillRect(0,0,N,1);ctx.fillRect(0,N-2,N,2);}ctx.globalAlpha=1;
  const floorGround=floor===0,entry=floorGround&&((bay+style)%4===0),shop=floorGround&&!entry&&(style===1||style===4)&&bay%2===0,balcony=!floorGround&&modern&&variant%3!==0;
  const narrow=!modern&&variant%4===0,multi=!entry&&!shop&&!narrow&&variant%4===1;
  const w=entry?43:shop?110:narrow?45:modern?83:multi?86:65,x=(N-w)/2+(variant%3-1)*3,y=entry?22:shop?24:floorGround?26:narrow?17:modern?24:20,h=entry?103:shop?83:floorGround?73:narrow?87:modern?65:76;
  // Recessed opening, soft shadow, matte glazing; varied shutters/curtains rather than one shiny repeated mirror.
  ctx.fillStyle=joint;ctx.fillRect(x-4,y-4,w+8,h+8);ctx.fillStyle='#594f45';ctx.fillRect(x,y,w,h);ctx.fillStyle=trim;ctx.fillRect(x+3,y+3,w-6,h-6);
  if(entry){ctx.fillStyle=['#354b46','#574438','#354552','#5b695b'][variant%4];ctx.fillRect(x+7,y+7,w-14,h-9);ctx.fillStyle='#3b4e56';ctx.fillRect(x+12,y+12,w-24,24);ctx.strokeStyle='#a89d83';ctx.lineWidth=1;ctx.strokeRect(x+10,y+9,w-20,28);ctx.strokeRect(x+11,y+49,w-22,31);ctx.fillStyle='#c1ac72';ctx.fillRect(x+w-14,y+60,4,2);ctx.fillStyle='#777269';ctx.fillRect(x-7,123,w+14,5);}
  else{const g=ctx.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,['#647985','#8b958d','#687e83','#748898'][variant%4]);g.addColorStop(.65,['#576970','#515c59','#435963','#5a686e'][variant%4]);g.addColorStop(1,'#34434a');ctx.fillStyle=g;ctx.fillRect(x+6,y+6,w-12,h-12);
   if(variant%3===0){ctx.fillStyle=variant%2?'#b7afa0':'#b0a8a0';ctx.globalAlpha=.70;ctx.fillRect(x+7,y+8,(w-14)*.37,h-16);ctx.globalAlpha=1;}else if(variant%3===1){ctx.fillStyle='rgba(216,218,206,.31)';ctx.fillRect(x+7,y+7,w-14,(h-14)*.16);}else{ctx.fillStyle='rgba(180,197,200,.14)';ctx.fillRect(x+7,y+7,w-14,4);}
   ctx.fillStyle=trim;const panes=shop?3:multi?3:variant%5===0?1:2;for(let i=1;i<panes;i++)ctx.fillRect(x+i*w/panes-1,y+4,2,h-8);if(!modern&&variant%3!==2)ctx.fillRect(x+4,y+h*.38,w-8,2);ctx.fillRect(x-4,y+h+3,w+8,3);
   if(shop){ctx.fillStyle=['#496a6b','#80544c','#777c6d'][style%3];ctx.fillRect(x-3,y-9,w+6,10);ctx.fillStyle='rgba(37,34,32,.25)';ctx.fillRect(x-4,y+1,w+8,2);}
  }
  if(balcony){ctx.fillStyle='rgba(42,43,42,.35)';ctx.fillRect(11,84,106,32);ctx.fillStyle='#807c72';ctx.fillRect(7,113,114,5);ctx.strokeStyle='#777973';ctx.lineWidth=1.5;ctx.strokeRect(12,86,104,27);for(let z=20;z<116;z+=13){ctx.fillStyle='#81847b';ctx.fillRect(z,86,1.3,27);}}
  if(floorGround){ctx.fillStyle='rgba(53,50,45,.22)';ctx.fillRect(0,120,N,8);}ctx.restore();
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=T.RepeatWrapping;tex.wrapT=T.ClampToEdgeWrapping;tex.anisotropy=4;return tex;
}
