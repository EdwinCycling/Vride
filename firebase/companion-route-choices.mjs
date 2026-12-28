// The paired controller exposes three wire directions. Page longer junction
// lists through those buttons while retaining the exact desktop choice IDs.
const sides=['left','straight','right'];
const arrows={left:'↖',straight:'↑',right:'↗'};
export function createCompanionRouteChoices(){
 let junctionId='',page=0,ids={};
 function describe(junction){
  if(junction?.id!==junctionId){junctionId=junction?.id||'';page=0;}
  const labels={left:'',straight:'',right:''};ids={};
  const choices=[...(junction?.choices||[])];
  if(!choices.some(c=>c.choiceId)){
   for(const c of choices)if(sides.includes(c.direction)){labels[c.direction]=c.label||c.direction;ids[c.direction]=c.direction;}
   return labels;
  }
  choices.sort((a,b)=>Number(!!b.default)-Number(!!a.default)||
   Number(/-access:/.test(b.choiceId||''))-Number(/-access:/.test(a.choiceId||'')));
  const paged=choices.length>3,pages=paged?Math.ceil(choices.length/2):1;
  page%=pages;
  const visible=paged?choices.slice(page*2,page*2+2):choices;
  const available=paged?['left','straight']:[...sides];
  for(const c of visible){
   const key=available.includes(c.direction)?c.direction:available[0];
   available.splice(available.indexOf(key),1);
   const prefix=key!==c.direction&&arrows[c.direction]?arrows[c.direction]+' ':'';
   labels[key]=(prefix+(c.label||c.direction)).slice(0,120);ids[key]=c.choiceId||c.direction;
  }
  if(paged){labels.right='Meer afslagen · '+(page+1)+'/'+pages;ids.right='__more__';}
  return labels;
 }
 function choose(direction,select){
  const id=ids[direction];if(!id)return false;
  if(id==='__more__'){page++;return 'page';}
  return !!select(id);
 }
 return {describe,choose};
}
