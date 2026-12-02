// Lab-only evidence description. This is not a proficiency or mastery score.
// Caller must use an owner-bound trusted projection; this function authenticates no one.
import {summarizeObjectiveEvidence} from './objective-evidence.mjs';

export function describeExperimentalIps(rows,scope) {
  const summary=summarizeObjectiveEvidence(rows,scope);
  const {independent,hinted,assisted,independentCorrect,independentIncorrect}=summary.counts;
  return {
    model:'ips-2-experimental-evidence-v1',
    objectiveId:summary.objectiveId,
    evidence:{uniqueAttempts:summary.uniqueAttempts,independent,hinted,assisted,independentCorrect,independentIncorrect,
      distinctIndependentExerciseVersions:summary.coverage.distinctExerciseVersions},
    evidenceStatus:summary.status,
    uncertainty:'unquantified',
    coverageLimits:['exercise-versions-are-not-concept-coverage','repetition-is-not-transfer','observation-is-not-proficiency'],
    proficiency:'unknown',mastery:'unknown',transfer:'unknown',calibration:'not-performed',
    permittedUse:'lab-research-only'
  };
}
