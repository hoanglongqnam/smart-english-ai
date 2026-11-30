import type {TaskKind} from './task-kinds.mjs';
export type Exercise={id:string;version:number;type:'single-choice'|'short-answer';taskKind?:TaskKind;prompt:string;options:readonly {id:string;label:string}[]};
export const EXERCISE_TYPES:readonly string[];
export function parseExercise(value:unknown):Exercise;
