/** Deterministic weather selection keeps precipitation variety without making
 * the number of menu entries determine the chance of a rainy ride. */
export function chooseRideWeather(names,previous,random=Math.random){
 const groups=[
  [0.50,['golden','overcast','mist','cloudRide','starry']],
  [0.30,['drizzle','lightRain','moderateRain','rain','storm']],
  [0.15,['lightSnow','snow','heavySnow']],
  [0.05,['lightHail','hail','heavyHail']]
 ];
 const available=groups.map(([weight,ids])=>[weight,ids.filter(id=>names.includes(id)&&id!==previous)]).filter(([,ids])=>ids.length);
 if(!available.length)return names.find(id=>id!==previous)??names[0];
 const total=available.reduce((s,[w])=>s+w,0);let pick=random()*total;
 for(const [weight,ids] of available){pick-=weight;if(pick<0)return ids[Math.min(ids.length-1,Math.floor(random()*ids.length))];}
 return available.at(-1)[1][0];
}
