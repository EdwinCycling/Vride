import {compileFtpTimeline} from './training-power-core.mjs';
const canonical=entries=>compileFtpTimeline(entries).map(({effectiveAt,watts})=>({effectiveAt,watts}));
/** User-entered session FTP; explicit day (UTC), no defaults or persistence. */
export function addSessionFtp(entries,{day,watts,asOfDay}={}){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!asOfDay||day>asOfDay)throw Error('Kies een geldige ingangsdatum, niet na vandaag.');
 if(typeof watts!=='string'||!/^\d{1,4}$/.test(watts)||Number(watts)<1||Number(watts)>2000)throw Error('Vul de werkelijke FTP in hele watts in (1–2000).');
 const next={effectiveAt:day+'T00:00:00.000Z',watts:Number(watts)};
 if(entries.length>=365)throw Error('Maximaal 365 FTP-invoerregels per sessie.');
 if(entries.some(x=>x.effectiveAt===next.effectiveAt))throw Error('Deze datum bestaat al. Verwijder eerst de sessieregel om te wijzigen.');
 return canonical([...entries,next]);
}
export function mergeSessionFtp(stored=[],session=[]){
 // The session editor may not replace an explicitly persisted source entry.
 return canonical([...canonical(stored),...canonical(session)]);
}
