'use server';
import {scorePlacement} from '@/modules/placement/preview.mjs';
export async function submitPlacement(answers:unknown){
 return scorePlacement(answers);
}
