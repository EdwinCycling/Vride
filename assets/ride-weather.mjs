// Weather profiles share the lighting, fog and surface parameters used by the scene.
const clamp = n => Math.max(0, Math.min(1, n));
export function blendWeather(a,b,t){
 t=clamp(t);
 return Object.fromEntries(Object.keys(a).map(k=>[k,Array.isArray(a[k])
  ?a[k].map((v,i)=>v+((b[k]?.[i]??v)-v)*t)
  :a[k]+((b[k]??a[k])-a[k])*t]));
}
export const WEATHER_OPTIONS=Object.freeze([
 ['golden','Sunny'],['clear','Clear sky'],['lightCloud','Light cloud'],['partlyCloudy','Partly cloudy'],['overcast','Overcast'],['drizzle','Drizzle'],['lightRain','Light rain'],
 ['moderateRain','Steady rain'],['rain','Heavy rain'],['storm','Thunderstorm'],['lightHail','Light hail'],['hail','Hail'],
 ['heavyHail','Heavy hail'],['lightSnow','Light snow'],['snow','Snow'],['heavySnow','Heavy snow'],
 ['mist','Mist'],['cloudRide','Inside a cloud'],['starry','Starry night']
]);
export function extendWeatherProfiles(w){
 for(const p of Object.values(w)){for(const key of ['snow','hail','storm','stars'])p[key]??=0;p.skyDome??=p.dome;}
 const mix=(a,b,t,extra={})=>({...blendWeather(a,b,t),...extra});
 const sun=w.golden,cloud=w.overcast,rain=w.rain;
 w.clear={...sun,cloud:0,rain:0,skyDome:0};
 w.lightCloud=mix(w.clear,cloud,.24,{cloud:.24,rain:0,skyDome:.06});
 w.partlyCloudy=mix(w.clear,cloud,.58,{cloud:.58,rain:0,skyDome:.11});
 w.drizzle=mix(cloud,rain,.28,{rain:.18});
 w.lightRain=mix(cloud,rain,.57,{rain:.52});
 w.moderateRain=mix(cloud,rain,.78,{rain:.76});
 w.storm=mix(rain,cloud,.08,{rain:1,storm:1,expo:rain.expo*.72,hemi:rain.hemi*.78,
  ground:rain.ground*.83,domeH:rain.domeH.map(v=>v*.68),domeZ:rain.domeZ.map(v=>v*.65)});
 w.lightHail=mix(cloud,rain,.34,{hail:.25});
 w.hail=mix(cloud,rain,.63,{hail:.62,rain:.18});
 w.heavyHail=mix(w.storm,rain,.45,{hail:1,rain:.3,storm:.25,expo:rain.expo*.77});
 const snow=w.snow;
 // A snow-bearing nimbostratus deck is neutral to cool, unlike the original
 // Christmas-dusk palette. Keep the actual light/time and surface physics;
 // only the cloud radiance and full-sky cosmetic cover are changed.
 const coolSnow={...snow};
 if(Array.isArray(cloud.cLit))coolSnow.cLit=cloud.cLit.map((v,i)=>v*[.94,.98,1.045][i]);
 if(Array.isArray(cloud.cDark))coolSnow.cDark=cloud.cDark.map((v,i)=>v*[.90,.96,1.065][i]);
 w.lightSnow=mix(cloud,coolSnow,.36,{snow:.3,skyDome:.72});
 w.snow=mix(cloud,coolSnow,.8,{snow:.65,skyDome:.84});
 w.heavySnow=mix(w.snow,rain,.35,{snow:1,rain:0,expo:snow.expo*.78,ground:.9,skyDome:.96});
 w.cloudRide=mix(w.mist,cloud,.42,{fog:.022,dome:1,skyDome:1,cloud:1,rays:0,hemi:4,expo:.48});
 w.starry={...sun,stars:1,cloud:0,mote:0,rays:0,paint:0};
 return w;
}
// Showers vary slowly during a ride, avoiding frame-to-frame flicker.
export function showerVariation(seconds){
 return .78+.15*Math.sin(seconds*.19)+.07*Math.sin(seconds*.071+1.4);
}
