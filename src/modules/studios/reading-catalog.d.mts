import type {Exercise} from '../exercises/renderer-contract.mjs';
export type ReadingLearnerView=Readonly<{exerciseVersionId:string;publicationId:string;title:string;passage:string;exercise:Exercise;grade:number;cefr:string}>;
export function assembleReadingCatalogEntry(snapshot:unknown):Readonly<{activity:unknown;learnerView:ReadingLearnerView}>;
