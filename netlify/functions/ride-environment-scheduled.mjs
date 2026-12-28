import {environmentAdmin} from './ride-environment/admin.mjs';
import {runEnvironmentPurgeSchedule} from './ride-environment/worker.mjs';

// The daily quota pause suspends all automatic enrichment; an explicitly
// requested deletion must still finish. This scheduler may query purge jobs only.
export default async function scheduled(){
 try{const {store}=environmentAdmin();await runEnvironmentPurgeSchedule({store});return new Response(null,{status:204});}
 catch{return new Response(null,{status:503});}
}
export const config={schedule:'*/5 * * * *'};
