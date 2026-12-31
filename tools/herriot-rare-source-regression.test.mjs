import test from 'node:test';
import assert from 'node:assert/strict';
import {createHerriotRareSource} from './herriot-rare-source.mjs';
import {planHerriotRareEncounters} from '../assets/landscape-objects/herriot/rare-encounters.mjs';

const session={mode:'single',peloton:false,live:false,activity:'free-ride',paused:false};
const perchId='["herriot-dales-road","dales-verge-stone"]:perch:0.25';
for(const routeId of ['herriot-swaledale','herriot-swaledale-reverse']){
  test(routeId+' measured Dales perch and off-road flight',async()=>{
    const source=await createHerriotRareSource({routeId,detail:85});
    try{
      const plan=planHerriotRareEncounters({...source,session,
        birdSurvey:{leadMeters:35,sameSideOnly:true},
        candidateAllowed:c=>c.kind==='bird'&&c.perch?.id===perchId});
      assert.equal(plan.events.length,1,plan.reason);
      const e=plan.events[0];
      assert.equal(e.kind,'bird');
      assert.ok(Math.abs(e.pathLength-33.8533)<.03);
      assert.ok(e.points.every(p=>Number.isFinite(p.y)&&source.env.roadDistance(p.x,p.z)>=2.5));
      assert.ok(e.points.every(p=>typeof p.ownerId==='string'&&p.ownerId.length));
    }finally{source.dispose();}
  });
}
