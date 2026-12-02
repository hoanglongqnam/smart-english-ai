export type StructuredType='multiple-answer'|'sentence-order'|'matching'|'gapped-text';
export const STRUCTURED_TYPES:readonly StructuredType[];
export function isStructured(type:unknown):type is StructuredType;
export function validateStructuredItems(items:unknown):void;
export function gappedTextCount(exercise:{prompt:string;options:readonly {id:string;label:string}[]}):number;
export function validateVector(exercise:{type:string;prompt:string;options:readonly {id:string;label:string}[]},value:unknown):string[];
export function structuredKeyField(type:StructuredType):'correctOptionIds'|'correctOrder'|'correctMatches'|'correctGaps';
export function scoreStructured(exercise:unknown,key:unknown,response:string):boolean;
