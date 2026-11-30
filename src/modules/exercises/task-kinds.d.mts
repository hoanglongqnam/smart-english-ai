export type TaskKind='reading-comprehension'|'true-false'|'odd-one-out'|'ipa-pronounced-differently'|'ipa-stressed-syllable'|'fill-in-blank'|'word-form'|'sentence-transformation'|'sentence-combining'|'proofreading'|'trios'|'open-cloze';
export const TASK_KINDS:Readonly<Record<TaskKind,{interaction:'single-choice'|'short-answer'|'multi-blank';label:string}>>;
export function validateTaskKind(exercise:unknown):void;
