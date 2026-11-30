export type StudioCommand =
 | {action:'submit';itemCode:string;version:number;sourceId:string;objectiveId:string;title:string;body:string}
 | {action:'review';revisionId:string;dimension:'pedagogy'|'rights';decision:'approve'|'reject';note:string}
 | {action:'publish';revisionId:string}
 | {action:'withdraw';revisionId:string;note:string};
export function parseStudioCommand(value:unknown):StudioCommand;
