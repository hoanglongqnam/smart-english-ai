import type {Journey} from '../mastery/journey-server';
import type {GardenReply} from '../garden/contract';
export function engagementProjection(journey:Journey,garden:GardenReply):{
 missions:null|{total:number;completed:number;inProgress:number;next:null|{title:string;sessionId:string|null}};
 evidence:null|{label:string;independent:number;correct:number};
 reading:null|{total:number;completed:number;partial:boolean};
 daily:null|{day:string;checkedIn:boolean;reviewCompleted:boolean;available:boolean};
 rewards:null|{dew:number;streak:number;wateredDays:number};
};
