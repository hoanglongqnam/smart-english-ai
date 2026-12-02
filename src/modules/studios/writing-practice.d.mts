export type WritingTask={id:string;title:string;prompt:string;instruction:string};
export type WritingReview={kind:'sentence';matches:boolean;feedback:string;example:string}|{kind:'paragraph';wordCount:number;withinTarget:boolean;checklist:string[]};
export function writingTasks():WritingTask[];
export function reviewWriting(id:unknown,response:unknown):WritingReview;
