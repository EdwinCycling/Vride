const clamp=x=>Math.max(0,Math.min(1,x));
export function routeClimate(id,ratio,height,time,region){
 const wave=.5+.5*Math.sin(6*Math.PI*ratio+time/48);
 if(id==='fjord-frost')return {snow:.08+.92*wave,cover:.48+.44*wave+.08*clamp((height-420)/60)};
 const valley=/alpine-valley|greenfell/.test(id);
 const mountain=/stelvio|gardena|galibier|pordoi|telegraphe|croix|alpine/.test(id)||['france','sellaronda'].includes(region);
 const cold=valley?clamp((height-185)/230):mountain?clamp((height-850)/660):0;
 return {snow:cold*wave*.65,cover:cold*(.46+.33*wave)};
}

// The selected expedition also owns its connecting legs. Preserve the underlying
// weather clock so a storm resumes naturally once the rider leaves the tube.
export const warmRoute=id=>id==='emerald-canopy'||id==='coral-passage'||id==='emerald-canopy-access'||id==='coral-passage-access';
export const regionalSnowCover=(depth,climate,expedition,segment,submerged)=>
 submerged||warmRoute(expedition)||warmRoute(segment)?0:Math.max(depth,climate.cover);
export function weatherPool(options,id){
 return options.map(([name])=>name).filter(name=>!warmRoute(id)||!/snow/i.test(name));
}
export function localWeather(wx,expedition,segment,submerged,climate,profiles,blend,waterAmount,manualSnow=false){
 const warm=warmRoute(expedition)||warmRoute(segment);
 // Suppress snow before the portal blend; keep the original global weather intact.
 if(warm&&!manualSnow&&wx.snow)wx={...wx,snow:0};
 if(submerged||waterAmount>0){
   const water={...profiles.overcast,sun:1.6,sunCol:[.58,.85,.96],hemi:2.5,
    rain:0,hail:0,snow:0,storm:0,fog:.006,fogCol:[.008,.072,.105],
    dome:1,domeH:[.008,.072,.105],domeZ:[.006,.035,.065],cLit:[.02,.12,.17],cDark:[.008,.055,.08],
    mote:0,rays:0,cloud:0,stars:0,paint:0,rough:.96,tint:1};
   return waterAmount===undefined?water:blend(wx,water,waterAmount);
 }
 if(warm)return wx;
 if(segment==='fjord-frost'){
   const winter=blend(profiles.overcast,profiles.heavySnow,climate.snow);
   return {...winter,snow:climate.snow,rain:0,hail:0,storm:0};
 }
 if(climate.snow<=0)return wx;
 const mixed=blend(wx,profiles.heavySnow,climate.snow);
 mixed.snow=Math.max(wx.snow,climate.snow);
 return mixed;
}
