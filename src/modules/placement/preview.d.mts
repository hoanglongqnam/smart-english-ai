export type Difficulty='easy'|'medium'|'hard';
export type Group='foundation'|'core'|'advanced';
export interface PlacementQuestion {id:number;prompt:string;choices:string[]}
export interface PlacementAnswer {id:number;choice:number|null;elapsedMs:number}
export interface PlacementSubmission {version:string;seed:string;answers:PlacementAnswer[]}
interface Aggregate {label:string;correct:number;total:number;points:number;max:number}
export interface PlacementResult {version:string;correct:number;total:number;answered:number;points:number;max:number;percent:number;group:Group;difficulty:(Aggregate & {key:Difficulty})[];breakdown:Aggregate[];review:{id:number;prompt:string;selected:string|null;answer:string;explanation:string}[];rows:{id:number;difficulty:Difficulty;topic:string;correct:boolean;answered:boolean;points:number;max:number;elapsedMs:number}[]}
export const placementVersion:string;
export const durationMs:number;
export interface PlacementExam {seed:string;questions:PlacementQuestion[]}
export const questionCount:number;
export function getQuestions(seed:string):PlacementQuestion[];
export function createExam():PlacementExam;
export function questionPoints(difficulty:Difficulty,elapsedMs:number,correct:boolean):number;
export function scorePlacement(input:unknown):PlacementResult;
