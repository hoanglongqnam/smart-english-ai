import type {StructuredType} from './structured-contract.mjs';
import type {TaskKind} from './task-kinds.mjs';
export type Exercise={id:string;version:number;type:'single-choice'|'short-answer'|'multi-blank'|'cloze-choice'|StructuredType;taskKind?:TaskKind;prompt:string;options:readonly {id:string;label:string}[];leftItems?:readonly {id:string;label:string}[];slots?:readonly (readonly {id:string;label:string}[])[]};
export const EXERCISE_TYPES:readonly string[];
export function parseExercise(value:unknown):Exercise;
