export interface PlacementQuestion {id:number;topic:string;prompt:string;choices:string[]}
export interface PlacementResult {version:string;correct:number;total:number;breakdown:{label:string;correct:number;total:number}[];review:{id:number;prompt:string;selected:string;answer:string;explanation:string}[]}
export const placementVersion:string;
export function getQuestions():PlacementQuestion[];
export function scorePlacement(answers:unknown):PlacementResult;
