export type DemoQuestion = Readonly<{id:string;level:string;sentence:string;choices:readonly string[];answer:number;explanation:string}>;
export const grammarDemo: readonly DemoQuestion[];
export function evaluateDemoAnswer(id:string,index:number):{correct:boolean;answer:number;explanation:string};
