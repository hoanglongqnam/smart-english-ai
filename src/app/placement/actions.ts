'use server';
import {createExam,scorePlacement} from '@/modules/placement/preview.mjs';
export async function submitPlacement(answers:unknown){
 return scorePlacement(answers);
}

export async function beginPlacement(){return createExam();}
