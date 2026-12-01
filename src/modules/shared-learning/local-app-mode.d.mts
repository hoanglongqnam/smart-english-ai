export function sharedGardenLabLearner(env:Record<string,string|undefined>):string|null;
export function sharedMissionLabLearner(env:Record<string,string|undefined>):string|null;
export function readingStudioLabConfig(env:Record<string,string|undefined>):Readonly<{learnerId:string;exerciseId:string}>|null;
export function readingAssessmentLabConfig(env:Record<string,string|undefined>):Readonly<{learnerId:string;exerciseId:string;missionId:string}>|null;
export function vocabularyStudioLabLearner(env:Record<string,string|undefined>):string|null;
