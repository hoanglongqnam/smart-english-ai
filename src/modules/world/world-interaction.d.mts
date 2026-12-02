export type WorldInteraction={locationId:string;camera:'overview'|'street';dialogue:'closed'|'greeting'|'directions'};
export type WorldAction={type:'move';destinationId:string}|{type:'camera';preset:'overview'|'street'}|{type:'reset'|'talk'|'directions'|'close'};
export function initialWorldInteraction():WorldInteraction;
export function transitionWorld(state:WorldInteraction,action:WorldAction):WorldInteraction;
export function worldGuide(state:WorldInteraction):{name:string;line:string|null};
export function worldCamera(state:WorldInteraction):{position:[number,number,number];target:[number,number,number]};
