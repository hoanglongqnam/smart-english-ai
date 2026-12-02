// One existing audited provider; legacy daily state is deliberately not writable here.
import {fsrsProvider} from '../mastery/fsrs-provider.mjs';
import {createRecallReviewService} from '../mastery/recall-review-contract.mjs';
import {RECALL_POLICIES} from './identity-contract.mjs';
export function sharedRecallProvider(policy){
 if(policy!==RECALL_POLICIES.exercise||fsrsProvider.id!==policy)throw new TypeError('unsupported writable recall policy');
 return fsrsProvider;
}
export function createSharedRecallReviewService(policy,{verifyActor,store,clock}={}){
 return createRecallReviewService({verifyActor,store,clock,scheduler:sharedRecallProvider(policy)});
}
