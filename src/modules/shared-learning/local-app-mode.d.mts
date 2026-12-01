export function sharedGardenLabLearner(env:Record<string,string|undefined>):string|null;
export function sharedMissionLabLearner(env:Record<string,string|undefined>):string|null;
export function readingStudioLabConfig(env:Record<string,string|undefined>):Readonly<{learnerId:string;exerciseId:string}>|null;
export function readingAssessmentLabConfig(env:Record<string,string|undefined>):Readonly<{learnerId:string;exerciseId:string;missionId:string}>|null;
export function vocabularyStudioLabLearner(env:Record<string,string|undefined>):string|null;
export function readingAssessmentLabActivities(env:Record<string,string|undefined>):readonly Readonly<{key:string;learnerId:string;exerciseId:string;missionId:string}>[];
export function listeningMissionLabConfig(env:Record<string,string|undefined>):Readonly<{learnerId:string;missionId:string}>|null;
export function writingStudioLabLearner(env:Record<string,string|undefined>):string|null;
export function writingMissionLabConfig(env:Record<string,string|undefined>):Readonly<{learnerId:string;missionId:string}>|null;
export function speakingStudioLabLearner(env:Record<string,string|undefined>):string|null;
export function companionLabLearner(env:Record<string,string|undefined>):string|null;

export function engagementMissionLabConfigs(env:Record<string,string|undefined>):Readonly<{key:string;learnerId:string;missionId:string;objectiveId:string}>[];
