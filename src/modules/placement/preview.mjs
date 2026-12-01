// Original, unreviewed demonstration items. Not a published assessment bank.
const topics = {be:'Động từ to be',present:'Hiện tại đơn',past:'Quá khứ đơn',structure:'Cấu trúc câu thông dụng'};
const bank = [
  [
    "be",
    "My sister ___ twelve years old.",
    [
      "am",
      "is",
      "are"
    ],
    1,
    "Động từ to be với chủ ngữ số ít dùng is."
  ],
  [
    "be",
    "We ___ in the school library.",
    [
      "is",
      "am",
      "are"
    ],
    2,
    "Chủ ngữ we đi với are."
  ],
  [
    "be",
    "___ your friends at home?",
    [
      "Are",
      "Is",
      "Am"
    ],
    0,
    "Đảo are lên đầu khi hỏi với chủ ngữ số nhiều."
  ],
  [
    "present",
    "Mai ___ her bike to school every day.",
    [
      "rides",
      "ride",
      "riding"
    ],
    0,
    "Hiện tại đơn với ngôi thứ ba số ít: rides."
  ],
  [
    "present",
    "They ___ football on Mondays.",
    [
      "plays",
      "play",
      "playing"
    ],
    1,
    "Chủ ngữ they dùng động từ nguyên mẫu."
  ],
  [
    "present",
    "___ Nam like English?",
    [
      "Do",
      "Is",
      "Does"
    ],
    2,
    "Câu hỏi hiện tại đơn với Nam dùng does."
  ],
  [
    "past",
    "Yesterday, we ___ a new song.",
    [
      "learn",
      "learned",
      "learning"
    ],
    1,
    "Yesterday chỉ thời gian đã qua; dùng learned."
  ],
  [
    "past",
    "I ___ to the museum last Sunday.",
    [
      "went",
      "go",
      "going"
    ],
    0,
    "Quá khứ của go là went."
  ],
  [
    "past",
    "She didn't ___ her lunch at school.",
    [
      "ate",
      "eats",
      "eat"
    ],
    2,
    "Sau didn't dùng động từ nguyên mẫu."
  ],
  [
    "structure",
    "There ___ some books on the desk.",
    [
      "is",
      "are",
      "am"
    ],
    1,
    "There are dùng với danh từ số nhiều."
  ],
  [
    "structure",
    "This bag is ___ than that one.",
    [
      "lighter",
      "lightest",
      "light"
    ],
    0,
    "So sánh hơn của light là lighter."
  ],
  [
    "structure",
    "You ___ wear a helmet when riding a bike.",
    [
      "are",
      "does",
      "should"
    ],
    2,
    "Should dùng để đưa ra lời khuyên."
  ]
];
export const placementVersion = 'grammar-preview-v1';
export function getQuestions(){
 return bank.map(([topic,prompt,choices],i)=>({id:i+1,topic:topics[topic],prompt,choices:[...choices]}));
}
export function scorePlacement(answers){
 if(!Array.isArray(answers)||answers.length!==bank.length||Array.from(answers).some((a,i)=>!Number.isInteger(a)||a<0||a>=bank[i][2].length)) throw new Error('Invalid placement responses');
 const breakdown=Object.entries(topics).map(([key,label])=>({label,correct:bank.filter((q,i)=>q[0]===key&&answers[i]===q[3]).length,total:bank.filter(q=>q[0]===key).length}));
 const review=bank.flatMap((q,i)=>answers[i]===q[3]?[]:[{id:i+1,prompt:q[1],selected:q[2][answers[i]],answer:q[2][q[3]],explanation:q[4]}]);
 return {version:placementVersion,correct:bank.length-review.length,total:bank.length,breakdown,review};
}
