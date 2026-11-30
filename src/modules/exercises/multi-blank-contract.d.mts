export function blankCount(prompt:string):number;
export function validateMultiBlank(exercise:{prompt:string;options:readonly unknown[]}):number;
export function validateSlotKey(exercise:unknown,key:unknown):string[][];
export function scoreMultiBlank(exercise:unknown,key:unknown,response:string,normalize:(v:string)=>string):boolean;
