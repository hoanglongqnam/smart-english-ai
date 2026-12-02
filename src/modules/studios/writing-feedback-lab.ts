import 'server-only';
import {writingStudioLabLearner} from '../shared-learning/local-app-mode.mjs';
import {createLabQuota} from '../companion/guided.mjs';
import {createWritingFeedbackGateway,writingFeedback,writingFixtureFetch} from './writing-feedback.mjs';
const take=createLabQuota();
export async function paragraphFeedback(draft:string){
 const learner=writingStudioLabLearner(process.env);
 if(!learner||process.env.WRITING_FEEDBACK_MODE!=='fixture'||!take(learner))return writingFeedback(draft);
 const provider=createWritingFeedbackGateway({provider:'9router-local',model:'fixture/writing-review',apiKey:'synthetic-only',fetcher:writingFixtureFetch});
 return writingFeedback(draft,{provider});
}
