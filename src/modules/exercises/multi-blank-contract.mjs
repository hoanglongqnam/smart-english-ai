// Multiple free-text blanks; response is an ordered JSON array of short strings.
export function blankCount(prompt){
 if(typeof prompt!=='string'||prompt.includes('____'))throw new TypeError('invalid blank markers');
 return prompt.split('___').length-1;
}
export function validateMultiBlank(exercise){
 const count=blankCount(exercise.prompt);
 if(count<2||count>4||exercise.options.length!==0)throw new TypeError('two to four blanks required');
 return count;
}
const validText=v=>typeof v==='string'&&v.trim().length>0&&v.length<=60&&!/[\u0000-\u001f\u007f]/u.test(v);
export function validateSlotKey(exercise,key){
 const count=validateMultiBlank(exercise);
 if(!key||typeof key!=='object'||Array.isArray(key)||Object.keys(key).length!==4||!['exerciseId','version','type','acceptedSlots'].every(k=>Object.hasOwn(key,k))||key.exerciseId!==exercise.id||key.version!==exercise.version||key.type!==exercise.type||!Array.isArray(key.acceptedSlots)||key.acceptedSlots.length!==count||key.acceptedSlots.some(a=>!Array.isArray(a)||a.length<1||a.length>8||a.some(v=>!validText(v))))throw new TypeError('invalid slot key');
 return key.acceptedSlots;
}
export function scoreMultiBlank(exercise,key,response,normalize){
 const expected=validateSlotKey(exercise,key);
 let actual;try{actual=JSON.parse(response)}catch{throw new TypeError('invalid slot response JSON')}
 if(!Array.isArray(actual)||actual.length!==expected.length||actual.some(v=>!validText(v)))throw new TypeError('invalid slot response');
 return expected.every((variants,i)=>variants.some(v=>normalize(v)===normalize(actual[i])));
}
