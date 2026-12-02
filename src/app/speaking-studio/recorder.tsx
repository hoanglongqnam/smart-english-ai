'use client';
import {useEffect,useRef,useState} from 'react';
import type {SpeakingTask} from '@/modules/studios/speaking-practice.mjs';
const limitMs=20000;
export default function Recorder({task}:{task:SpeakingTask}){
 const [phase,setPhase]=useState<'idle'|'requesting'|'recording'|'ready'>('idle');
 const [error,setError]=useState('');
 const [url,setUrl]=useState('');
 const stream=useRef<MediaStream|null>(null);
 const recorder=useRef<MediaRecorder|null>(null);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const clip=useRef('');
 const generation=useRef(0);
 function clearClip(){
  if(clip.current)URL.revokeObjectURL(clip.current);
  clip.current='';setUrl('');
 }
 function stop(){
  if(timer.current){clearTimeout(timer.current);timer.current=null;}
  if(recorder.current?.state==='recording')recorder.current.stop();
  stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
 }
 function discard(){
  generation.current++;
  if(timer.current){clearTimeout(timer.current);timer.current=null;}
  const active=recorder.current;recorder.current=null;
  if(active){active.ondataavailable=null;active.onstop=null;active.onerror=null;if(active.state==='recording')active.stop();}
  stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
  clearClip();setError('');setPhase('idle');
 }
 useEffect(()=>{
  return ()=>{
   generation.current++;
   if(timer.current)clearTimeout(timer.current);
   const active=recorder.current;
   if(active){active.ondataavailable=null;active.onstop=null;active.onerror=null;if(active.state==='recording')active.stop();}
   stream.current?.getTracks().forEach(t=>t.stop());
   if(clip.current)URL.revokeObjectURL(clip.current);
  };
 },[]);
 async function start(){
  if(phase==='requesting'||phase==='recording')return;
  setError('');
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){setError('Trình duyệt chưa hỗ trợ ghi âm. Em vẫn có thể nghe mẫu và luyện nói.');return;}
  clearClip();setPhase('requesting');
  const run=++generation.current;
  try{
   const media=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
   if(run!==generation.current){media.getTracks().forEach(t=>t.stop());return;}
   stream.current=media;
   const active=new MediaRecorder(media);recorder.current=active;
   const chunks:Blob[]=[];
   active.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   active.onstop=()=>{
    if(run!==generation.current)return;
    if(timer.current){clearTimeout(timer.current);timer.current=null;}
    media.getTracks().forEach(t=>t.stop());stream.current=null;recorder.current=null;
    const blob=new Blob(chunks,{type:active.mimeType||'audio/webm'});
    if(!blob.size){setError('Chưa thu được âm thanh. Hãy thử lại.');setPhase('idle');return;}
    clip.current=URL.createObjectURL(blob);setUrl(clip.current);setPhase('ready');
   };
   active.onerror=()=>{if(run===generation.current){discard();setError('Ghi âm bị gián đoạn. Hãy thử lại.');}};
   active.start();setPhase('recording');timer.current=setTimeout(stop,limitMs);
  }catch(cause){
   if(run!==generation.current)return;
   discard();
   const name=cause instanceof DOMException?cause.name:'';
   setError(name==='NotAllowedError'?'Microphone chưa được cấp quyền. Em vẫn có thể luyện nói không ghi âm.':name==='NotFoundError'?'Không tìm thấy microphone. Em vẫn có thể luyện nói không ghi âm.':name==='NotReadableError'?'Microphone đang không khả dụng. Hãy thử lại.':'Không thể ghi âm trên trình duyệt này. Em vẫn có thể luyện nói không ghi âm.');
  }
 }
 return <section className="tile" aria-labelledby={task.id}>
 <h2 id={task.id}>{task.title}</h2><p>{task.instruction}</p>
 <p lang="en" className="studio-passage">{task.model}</p>
 <audio controls preload="metadata" aria-label="Giọng mẫu" src={'/speaking-lab/'+task.id+'.ogg'} style={{width:'100%'}}/>
 <p>Ghi âm tối đa 20 giây. Bản ghi chỉ ở bộ nhớ trang này, không tải lên máy chủ.</p>
 <div><button type="button" disabled={phase==='requesting'||phase==='recording'} onClick={start}>{phase==='requesting'?'Đang xin quyền microphone…':'Bắt đầu ghi âm'}</button>
 {phase==='recording'&&<button type="button" onClick={stop}>Dừng ghi âm</button>}
 {(phase==='requesting'||phase==='recording'||phase==='ready')&&<button type="button" onClick={discard}>Xóa bản ghi</button>}</div>
 <p role="status">{phase==='recording'?'Đang ghi âm…':phase==='ready'?'Có thể nghe lại bản ghi.':''}</p>
 {error&&<p role="alert">{error}</p>}
 {url&&<audio controls aria-label="Bản ghi của em" src={url} style={{width:'100%'}}/>}
 <h3>Tự kiểm tra</h3><ul>{task.checklist.map(item=><li key={item}><label><input type="checkbox"/>{item}</label></li>)}</ul>
 <p>Chưa có điểm phát âm tự động. Hãy so sánh với mẫu và luyện lại.</p>
 </section>;
}
