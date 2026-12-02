import type {MissionSummary} from '../missions/server';
import type {ObjectiveEvidenceSummary} from './objective-evidence.mjs';
export function missionProgress(items:MissionSummary[]):{total:number;completed:number;inProgress:number;next:MissionSummary|null};
export function rootObjectiveSuggestion(summary:ObjectiveEvidenceSummary):'diagnostic'|'review'|'guided-practice'|'transfer-practice'|null;
