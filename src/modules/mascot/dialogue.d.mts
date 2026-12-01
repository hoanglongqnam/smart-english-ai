export type Topic = 'hobbies' | 'school' | 'directions';
export type Point = { x: number; y: number };
export const topics: Readonly<Record<Topic, { title: string; turns: readonly {question:string;hint:string}[] }>>;
export function nextPractice(topic: Topic, turn: number, answer: string): {mode:'scripted';reply:string;nextTurn:number;finished:boolean};
export function clampPosition(x:number,y:number,width:number,height:number,viewportWidth:number,viewportHeight:number,margin?:number):Point;
export function isDrag(dx:number,dy:number):boolean;
