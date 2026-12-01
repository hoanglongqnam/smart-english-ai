export const gardenLevels=['Pre-A1','A1','A2','B1','B2','C1'] as const;
export type GardenLevel=typeof gardenLevels[number];
export type GardenQuestion={position:number;word:string;choices:string[]};
export type GardenSession={id:string;level:GardenLevel;completed:boolean;answered:number;correct:number;newCount:number;reviewCount:number;question:GardenQuestion|null};
export type GardenState={day:string;available:boolean;wateredDays:number;dew:number;streak:number;checkedIn:boolean;session:GardenSession|null;reason?:string;feedback?:{correct:boolean;meaning:string;example:string}};
export type GardenReply={ok:true;state:GardenState}|{ok:false;error:string};
export function isGardenLevel(value:unknown):value is GardenLevel{
 return typeof value==='string'&&(gardenLevels as readonly string[]).includes(value);
}
export function readGardenState(value:unknown):GardenState|null{
 if(!value||typeof value!=='object')return null;
 const s=value as Partial<GardenState>;
 if(typeof s.day!=='string'||typeof s.available!=='boolean'||typeof s.checkedIn!=='boolean'||!Number.isInteger(s.wateredDays)||!Number.isInteger(s.dew)||!Number.isInteger(s.streak)||!(s.session===null||typeof s.session==='object'))return null;
 return s as GardenState;
}
