import type {MissionSummary} from './server';
export function filterMissionCatalog(items:MissionSummary[],query:unknown,filter:unknown):{query:string;filter:'all'|'new'|'active'|'completed';counts:Record<'all'|'new'|'active'|'completed',number>;visible:MissionSummary[]};
