import type {Exercise} from '../exercises/renderer-contract.mjs';
export type ListeningPracticeResult={score:number;total:number;results:{correct:boolean;answer:string;explanation:string}[];transcript:string};
export function listeningPracticeQuestions():Exercise[];
export function gradeListeningPractice(answers:unknown):ListeningPracticeResult;
