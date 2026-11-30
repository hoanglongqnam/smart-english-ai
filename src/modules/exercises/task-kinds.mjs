// Pedagogical variants are distinct from the response/scoring interaction.
export const TASK_KINDS=Object.freeze({
 'true-false':{interaction:'single-choice',label:'Đúng / sai'},
 'odd-one-out':{interaction:'single-choice',label:'Tìm từ khác loại'},
 'ipa-pronounced-differently':{interaction:'single-choice',label:'Phát âm khác biệt (dạng viết)'},
 'ipa-stressed-syllable':{interaction:'single-choice',label:'Trọng âm (dạng viết)'},
 'fill-in-blank':{interaction:'short-answer',label:'Điền một chỗ trống'},
 'word-form':{interaction:'short-answer',label:'Dạng từ'}
});
export function validateTaskKind(exercise){
 const kind=exercise.taskKind;
 if(!Object.hasOwn(exercise,'taskKind'))return;
 if(typeof kind!=='string'||!Object.hasOwn(TASK_KINDS,kind)||TASK_KINDS[kind].interaction!==exercise.type)throw new TypeError('invalid task kind');
 if(kind==='true-false'&&(exercise.options.length!==2||exercise.options[0].id!=='true'||exercise.options[0].label!=='True'||exercise.options[1].id!=='false'||exercise.options[1].label!=='False'))throw new TypeError('invalid true-false options');
 if(kind==='fill-in-blank'&&(exercise.prompt.includes('____')||exercise.prompt.split('___').length!==2))throw new TypeError('one blank required');
}
