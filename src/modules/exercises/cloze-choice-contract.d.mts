import type {Exercise} from './renderer-contract.mjs';
export function parseClozeChoice(value:unknown):Exercise;
export function validateClozeChoiceKey(exercise:unknown,key:unknown):readonly string[];
export function scoreClozeChoice(exercise:unknown,key:unknown,response:unknown):Readonly<{correct:boolean;modelVersion:'deterministic-v1'}>;
