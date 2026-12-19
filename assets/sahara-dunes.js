// Landscape heights only. The recorded road profile and trainer resistance do not use this field.
function smooth(a,b,n){const t=Math.max(0,Math.min(1,(n-a)/(b-a)));return t*t*(3-2*t);}
const {sin,cos,PI}=Math;
export function saharaDuneRelief(x,z){
 const along=.82*x+.572*z, across=-.572*x+.82*z;
 const wind=along/42+.84*sin(across/198)+.52*sin(across/92+along/495);
 const lee=wind+.63*sin(wind);
 const primary=Math.pow(.5+.5*cos(lee),1.68);
 const smaller=Math.pow(.5+.5*cos(along/19+1.35*sin(across/122)+.25*sin(wind)),2.1);
 const amplitude=25+21*(.5+.5*sin(across/311+along/459));
 return 4+amplitude*primary+8.5*smaller+5*(.5+.5*cos(across/276));
}
export function saharaRidingGround(profileY,distance,naturalY){
 const blend=smooth(18,110,distance);
 return (profileY-.12)*(1-blend)+naturalY*blend;
}
