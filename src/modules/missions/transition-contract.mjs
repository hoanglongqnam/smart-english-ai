// Phase 04 candidate contract: pure transition only. Database owns actual state,
// attempt binding, authorization, revision checks, idempotency and reward transactions.
const code=/^[a-z0-9][a-z0-9-]{1,79}$/;
export function startMission(spec){
 if(!spec||typeof spec.id!=='string'||!code.test(spec.id)||!Number.isInteger(spec.version)||spec.version<1||!Array.isArray(spec.steps)||!spec.steps.length||spec.steps.length>30||spec.steps.some(x=>typeof x!=='string'||!code.test(x))||new Set(spec.steps).size!==spec.steps.length)throw new TypeError('invalid mission');
 return Object.freeze({id:spec.id,version:spec.version,steps:Object.freeze([...spec.steps]),index:0,revision:0,status:'in_progress'});
}
export function advanceMission(state,event){
 if(!event||event.missionId!==state.id||event.missionVersion!==state.version||event.expectedRevision!==state.revision||state.status!=='in_progress'||event.stepId!==state.steps[state.index]||event.accepted!==true)throw new Error('TRANSITION_DENIED');
 const index=state.index+1;
 return Object.freeze({...state,index,revision:state.revision+1,status:index===state.steps.length?'completed':'in_progress'});
}
