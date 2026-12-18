export const RIDE_PERIODS = ['week','month','year','previousYear'];
const folded = value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function localDayKey(date) {
  const d=new Date(date);
  if(!Number.isFinite(d.getTime()))return '';
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function ridePeriods(now = new Date()) {
  const n=new Date(now), y=n.getFullYear(), m=n.getMonth();
  const day=new Date(y,m,n.getDate());
  const week=new Date(day);week.setDate(day.getDate()-(day.getDay()+6)%7);
  const afterWeek=new Date(week);afterWeek.setDate(week.getDate()+7);
  return { week:[+week,+afterWeek], month:[+new Date(y,m,1),+new Date(y,m+1,1)],
    year:[+new Date(y,0,1),+new Date(y+1,0,1)], previousYear:[+new Date(y-1,0,1),+new Date(y,0,1)] };
}
export function filterRideHistory(rides,{route='',query='',period='',day=''}={},now=new Date()) {
  const bounds=ridePeriods(now)[period], term=folded(query).trim();
  return rides.filter(ride=>{
    const stamp=+new Date(ride.startedAt);
    return (!route||String(ride.routeName)===route)
      &&(!term||folded(ride.routeName).includes(term))
      &&(!bounds||(stamp>=bounds[0]&&stamp<bounds[1]))
      &&(!day||localDayKey(ride.startedAt)===day);
  }).sort((a,b)=>(+new Date(b.startedAt)||0)-(+new Date(a.startedAt)||0));
}
export function summarizeRideHistory(rides) {
  const m={count:0,distance:0,ascent:0,time:0,withAscent:0};
  for(const ride of rides){
    m.count++;
    m.distance+=Math.max(0,Number(ride.distanceMeters)||0);
    m.time+=Math.max(0,Number(ride.durationSeconds)||0);
    if(ride.ascentMeters!=null&&Number.isFinite(Number(ride.ascentMeters))) {
      m.withAscent++;
      m.ascent+=Math.max(0,Number(ride.ascentMeters));
    }
  }
  return m;
}
export function rideCalendarDays(year,month,rides) {
  const first=new Date(year,month,1), offset=(first.getDay()+6)%7;
  const counts=new Map();
  for(const ride of rides) {
    const key=localDayKey(ride.startedAt);
    if(key) counts.set(key,(counts.get(key)||0)+1);
  }
  const lastDay=new Date(year,month+1,0).getDate();
  const size=Math.ceil((offset+lastDay)/7)*7;
  return Array.from({length:size},(_,i)=>{
    const date=new Date(year,month,i-offset+1), key=localDayKey(date);
    return {date,key,inMonth:date.getMonth()===month,count:counts.get(key)||0};
  });
}
export function removeRideSnapshot(current,legacy,id) {
  if(typeof id!=='string'||!id)return {current,legacy,changed:false};
  const next=current.filter(ride=>ride?.id!==id);
  const legacyNext=legacy.filter(ride=>'legacy-'+ride?.t!==id);
  return {current:next,legacy:legacyNext,changed:next.length!==current.length||legacyNext.length!==legacy.length};
}
