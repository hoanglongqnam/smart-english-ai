export type PracticeSet={id:string;title:string;description:string;items:{id:string;version:number;type:string;prompt:string;options:{id:string;label:string}[]}[]};
export type PracticeFeedback={itemId:string;correct:boolean;explanation:string};
export function practiceSets():PracticeSet[];
export function practiceFeedback(setId:string,itemId:string,choice:string):PracticeFeedback;
