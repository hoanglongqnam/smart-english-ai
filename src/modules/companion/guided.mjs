// Original synthetic lessons. No external provider or learner free text.
const lessons=[
 {id:'daily-routine',title:'Thói quen hằng ngày',prompt:'Mai / walk / to school / every morning.',goal:'Viết câu ở thì hiện tại đơn.',hints:[
 ['Chủ ngữ Mai là ngôi thứ mấy?','Em hãy tìm chủ ngữ trước khi chia động từ.'],
 ['Với she hoặc tên một người, động từ thường ở hiện tại đơn thay đổi thế nào?','Hãy thử thêm -s vào động từ walk.']],
 example:'Mai walks to school every morning.',explanation:'Mai là ngôi thứ ba số ít. Walk thêm -s thành walks.'},
 {id:'directions',title:'Hỏi đường lịch sự',prompt:'Ask someone how to get to the library.',goal:'Tạo câu hỏi đường lịch sự.',hints:[
 ['Em có thể bắt đầu bằng lời thu hút sự chú ý nào?','Hãy nghĩ đến một cụm mở đầu lịch sự.'],
 ['Sau lời mở đầu, em có thể hỏi cách đi đến thư viện bằng How can I…?','Dùng get to để diễn đạt đi đến một địa điểm.']],
 example:'Excuse me, how can I get to the library?',explanation:'Excuse me mở đầu lịch sự; how can I get to… dùng để hỏi đường.'}
];
export function companionLessons(){return lessons.map(({id,title,prompt,goal})=>({id,title,prompt,goal}))}
export function createLabQuota({limit=8,windowMs=60000,maxKeys=128,clock=Date.now}={}){
 const entries=new Map();
 return key=>{
  const now=clock();
  for(const [k,v] of entries)if(now>=v.until)entries.delete(k);
  let slot=entries.get(key);
  if(!slot){if(entries.size>=maxKeys)return false;slot={used:0,until:now+windowMs};entries.set(key,slot)}
  if(slot.used>=limit)return false;
  slot.used++;return true;
 };
}
// Provider can select only one reviewed hint index. No untrusted generated text is shown.
// Real provider is disabled; injected fake providers exercise timeout/fallback in tests.
export async function guide({lessonId,stage,provider,timeoutMs=1200}){
 const lesson=lessons.find(x=>x.id===lessonId);
 if(!lesson||!Number.isInteger(stage)||stage<1||stage>3)throw new TypeError('invalid guide request');
 if(stage===3)return {stage,kind:'example',text:lesson.example,explanation:lesson.explanation,source:'reviewed'};
 const hints=lesson.hints[stage-1];
 let index=0,source='reviewed';
 if(provider){
  const controller=new AbortController();let timer;
  try{
   const selected=await Promise.race([Promise.resolve().then(()=>provider({lessonId,stage,hints:[...hints]},controller.signal)),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('timeout'))},timeoutMs)})]);
   if(!Number.isInteger(selected)||selected<0||selected>=hints.length)throw new TypeError('invalid hint selection');
   index=selected;source='selected';
  }catch{source='fallback'}finally{clearTimeout(timer)}
 }
 return {stage,kind:'hint',text:hints[index],explanation:null,source};
}
