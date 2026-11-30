import {CEFR_LEVELS} from '../../contracts/learning.mjs';
export const SKILLS=Object.freeze(['listening','reading','speaking','writing','interaction','mediation']);
const code=/^[a-z0-9][a-z0-9-]{1,79}$/;
const cleanText=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=n;
export function validateObjective(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw new TypeError('objective');
 const fields=['code','grade','cefr','skill','statement'];
 if(Object.keys(value).some(k=>!fields.includes(k)))throw new TypeError('unexpected field');
 const {code:slug,grade,cefr,skill,statement}=value;
 if(typeof slug!=='string'||!code.test(slug)||!Number.isInteger(grade)||grade<6||grade>9||!CEFR_LEVELS.includes(cefr)||!SKILLS.includes(skill)||!cleanText(statement,600))throw new TypeError('invalid objective');
 return Object.freeze({code:slug,grade,cefr,skill,statement:statement.trim()});
}
export function validateConceptEdges(concepts,edges){
 const ranks=new Map();
 for(const {code:slug,rank} of concepts){
  if(typeof slug!=='string'||!code.test(slug)||!Number.isSafeInteger(rank)||rank<0||rank>2147483647||ranks.has(slug))throw new TypeError('invalid concept');
  ranks.set(slug,rank);
 }
 const seen=new Set();
 for(const {prerequisite,target} of edges){
  const key=prerequisite+'>'+target;
  if(!ranks.has(prerequisite)||!ranks.has(target)||ranks.get(prerequisite)>=ranks.get(target)||seen.has(key))throw new TypeError('invalid edge');
  seen.add(key);
 }
 return true;
}
