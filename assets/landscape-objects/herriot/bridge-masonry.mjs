/** Shared Yorkshire 1940 bridge rubble. Periodic 2.4m square tile, 512px.
 * Color and relief are built on CPU once; no external photo or new geometry asset. */
const N=512,M=2.4,TAU=Math.PI*2;
const wrap=(v,m)=>((v%m)+m)%m;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hash=(x,y,n=0)=>{let h=Math.imul(x+7919,0x27d4eb2d)^Math.imul(y+1013,0x165667b1)^Math.imul(n+23,0x9e3779b9);h=Math.imul(h^(h>>>16),0x7feb352d);return ((h^(h>>>15))>>>0)/4294967296};
const noise=(x,y,n,salt)=>{const a=wrap(x,M)/M*n,b=wrap(y,M)/M*n,i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j;
 const t=(q)=>q*q*(3-2*q),f=t(u),g=t(v),h=(i,j)=>hash(wrap(i,n),wrap(j,n),salt);
 return (h(i,j)*(1-f)+h(i+1,j)*f)*(1-g)+(h(i,j+1)*(1-f)+h(i+1,j+1)*f)*g;
};
const wave=(x,y)=>Math.sin(TAU*(x*3+y*2)/M)*.5+Math.cos(TAU*(x*7-y*3)/M)*.3+Math.sin(TAU*(x*11+y*9)/M)*.2;
const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)};
const courses=[.14,.20,.16,.12,.19,.15,.23,.17,.13,.21,.15,.17,.19,.19]; // totals exactly 2.40m
const total=courses.reduce((a,b)=>a+b,0);
const rows=[0];for(const v of courses)rows.push(rows.at(-1)+v*M/total);
const stones=courses.map((h,row)=>{
 const count=6+Math.floor(hash(row,4)*3),offset=-hash(row,6)*M/count,cuts=[offset];
 for(let i=1;i<=count;i++)cuts.push(offset+M*i/count+(i===count?0:(hash(i,row,2)-.5)*.16));
 return cuts;
});
export const bridgeMasonryTile={size:N,metres:M};
export function buildBridgeMasonryPixels(){
 const color=new Uint8Array(N*N*4),relief=new Uint8Array(N*N*4);
 // Wavy mortar beds are shared by neighboring rows; no tile seam.
 const bed=(i,x)=>rows[i]+.014*(.62*Math.sin(TAU*(x*2/M+hash(i%courses.length,8)))+.38*Math.cos(TAU*(x*5/M+hash(i%courses.length,9))))+.018*(noise(x,rows[i],44,36)-.5);
 for(let py=0;py<N;py++)for(let px=0;px<N;px++){
   const x=(px+.5)*M/N,y=(py+.5)*M/N;
   let vy=y;while(vy<bed(0,x))vy+=M;while(vy>=bed(courses.length,x))vy-=M;
   let row=0;while(row<courses.length-1&&vy>=bed(row+1,x))row++;
   const low=bed(row,x),high=bed(row+1,x),v=(vy-low)/(high-low),cuts=stones[row],count=cuts.length-1;
   let u=wrap(x-cuts[0],M)+cuts[0],j=0;while(j<count-1&&u>=cuts[j+1])j++;
   // Natural skew of joints changes vertically within a stone course.
   const skew=k=>.020*(hash(k%count,row,11)-.5)*Math.sin(Math.PI*v)+.012*(hash(k%count,row,13)-.5)*(v-.5);
   const left=cuts[j]+skew(j),right=cuts[j+1]+skew(j+1);
   if(u<left){if(j===0)u+=M;j=(j+count-1)%count;}else if(u>right){if(j===count-1)u-=M;j=(j+1)%count;}
   const l=cuts[j]+skew(j),r=cuts[j+1]+skew(j+1);
   const dx=Math.min(u-l,r-u),dy=Math.min(vy-low,high-vy);
   const corner=Math.max(0,.024+.047*hash(j,row,27)-dx)*Math.max(0,.023+.026*hash(j,row,28)-dy)*22;
   const d=Math.min(dx,dy)-corner+.012*(noise(x,vy,108,33)-.5);
   const joint=.003+.005*hash(j,row,17),face=smooth(joint,joint+.009,d);
   const grain=(hash(px,py,24)-.5),weather=wave(x,y),cloud=wave(wrap(x+.31,M),wrap(y+.83,M)),mineral=noise(x,y,38,42),chip=noise(x,y,96,23),lichen=smooth(.58,.8,noise(x,y,24,55)+.15*noise(x,y,67,65));
   const k=hash(j,row,12),warm=hash(j,row,15),base=108+54*k;
   const edges=smooth(joint,joint+.022,d),edgeShade=(v>.5?1:.92)+.14*edges;
   const mottled=base*edgeShade+grain*13+weather*11+cloud*8+(mineral-.5)*35+(chip-.5)*20;
   // Mixture of warm sandstone and cooler grey limestone; subtle lichen.
   const stone=[mottled+warm*7+lichen*12,mottled-2+lichen*14,mottled-8-warm*6+lichen*3];
   const mortar=[82+grain*15+weather*7,78+grain*15+weather*7,68+grain*15+weather*6];
   const p=(py*N+px)*4;
   for(let c=0;c<3;c++)color[p+c]=Math.round(clamp(mortar[c]*(1-face)+stone[c]*face,0,255));
   color[p+3]=255;
   const h=Math.round(clamp(38+face*(112+weather*10+grain*12+16*Math.sin(v*Math.PI)+(mineral-.5)*36+(chip-.5)*20),0,255));
   relief[p]=relief[p+1]=relief[p+2]=h;relief[p+3]=255;
 }
 return {color,relief,size:N};
}
