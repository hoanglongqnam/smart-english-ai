import 'server-only';
import {createHintGateway} from './gateway.mjs';
import {companionLabLearner} from '../shared-learning/local-app-mode.mjs';
// Only an isolated synthetic transport can be selected from the learner-facing action.
// The live adapter is deliberately not reachable until durable quota/privacy review.
export function labHintProvider(){
 if(!companionLabLearner(process.env)||process.env.COMPANION_GATEWAY_MODE!=='fixture')return undefined;
 return createHintGateway({provider:'9router-local',model:'fixture/hint-selector',apiKey:'synthetic-fixture-only',fetcher:async()=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:'1'}}]}),{headers:{'Content-Type':'application/json'}})});
}
