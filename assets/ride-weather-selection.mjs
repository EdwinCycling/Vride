/** Deterministic weather selection keeps precipitation variety without making
 * the number of menu entries determine the chance of a rainy ride. */
export function chooseRideWeather(names,previous,random=Math.random){
 // Weight individual conditions so a large number of rain variants does not
 // make wet weather dominate. Rare snow and hail remain available.
 const weights={golden:20,clear:18,lightCloud:20,partlyCloudy:20,overcast:14,mist:3,cloudRide:1,starry:1,
  drizzle:3,lightRain:3,moderateRain:1.5,rain:1,storm:.5,lightHail:.3,hail:.1,heavyHail:.05,
  lightSnow:1,snow:.6,heavySnow:.2};
 const available=names.filter(id=>id!==previous).map(id=>[id,weights[id]??1]);
 if(!available.length)return names[0];
 const total=available.reduce((sum,[,weight])=>sum+weight,0);
 let pick=random()*total;
 for(const [id,weight] of available){pick-=weight;if(pick<0)return id;}
 return available.at(-1)[0];
}
