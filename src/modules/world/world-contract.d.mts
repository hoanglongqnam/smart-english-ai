export const INITIAL_SCENE_MAX_BYTES:number;
export type WorldLocation={id:string;label:string;x:number;z:number;neighbors:string[]};
export type WorldAsset={id:string;path:string;bytes:number;license:'original'|'CC0-1.0'|'CC-BY-4.0';source:string};
export type WorldManifest={version:1;id:string;title:string;startId:string;locations:WorldLocation[];assets:WorldAsset[]};
export const HOI_AN_LAB:Readonly<WorldManifest>;
export function validateWorld(input:unknown):WorldManifest;
export function chooseWorldMode(input?:{preferred?:'2d'|'3d';webglAvailable?:boolean;reducedMotion?:boolean;contextLost?:boolean}):'2d'|'3d';
export function moveWorld(world:unknown,currentId:string,destinationId:string):string;
