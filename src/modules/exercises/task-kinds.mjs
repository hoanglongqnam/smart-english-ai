import {blankCount} from './multi-blank-contract.mjs';
// Pedagogical variants are distinct from the response/scoring interaction.
export const TASK_KINDS=Object.freeze({
 'reading-comprehension':{interaction:'single-choice',label:'Đọc hiểu'},
 'true-false':{interaction:'single-choice',label:'Đúng / sai'},
 'odd-one-out':{interaction:'single-choice',label:'Tìm từ khác loại'},
 'ipa-pronounced-differently':{interaction:'single-choice',label:'Phát âm khác biệt (dạng viết)'},
 'ipa-stressed-syllable':{interaction:'single-choice',label:'Trọng âm (dạng viết)'},
 'fill-in-blank':{interaction:'short-answer',label:'Điền một chỗ trống'},
 'word-form':{interaction:'short-answer',label:'Dạng từ'},
 'sentence-transformation':{interaction:'short-answer',label:'Viết lại câu'},
 'sentence-combining':{interaction:'short-answer',label:'Nối câu'},
 'proofreading':{interaction:'short-answer',label:'Sửa lỗi sai'},
 'trios':{interaction:'short-answer',label:'Trios – một từ chung cho ba chỗ trống'},
 'open-cloze':{interaction:'multi-blank',label:'Open Cloze – điền từ theo đoạn'}
});
export function validateTaskKind(exercise){
 const kind=exercise.taskKind;
 if(!Object.hasOwn(exercise,'taskKind'))return;
 if(typeof kind!=='string'||!Object.hasOwn(TASK_KINDS,kind)||TASK_KINDS[kind].interaction!==exercise.type)throw new TypeError('invalid task kind');
 if(kind==='true-false'&&(exercise.options.length!==2||exercise.options[0].id!=='true'||exercise.options[0].label!=='True'||exercise.options[1].id!=='false'||exercise.options[1].label!=='False'))throw new TypeError('invalid true-false options');
 if(kind==='fill-in-blank'&&blankCount(exercise.prompt)!==1)throw new TypeError('one blank required');
 if(kind==='trios'&&blankCount(exercise.prompt)!==3)throw new TypeError('three blanks required');
}
