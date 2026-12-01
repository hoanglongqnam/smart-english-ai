'use client';

import {useEffect,useRef,useState,useSyncExternalStore,type FormEvent,type KeyboardEvent,type MouseEvent,type PointerEvent} from 'react';
import MascotModel,{MascotFallback} from './MascotModel';
import {clampPosition,isDrag,nextPractice,topics,type Point,type Topic} from './dialogue.mjs';
import styles from './mascot.module.css';

type Message = {id:number;sender:'guide'|'learner';text:string};
type Drag = {id:number;startX:number;startY:number;left:number;top:number;moved:boolean};
const firstMessage=(topic:Topic):Message=>({id:0,sender:'guide',text:topics[topic].turns[0].question});
const topicKeys:Topic[]=['hobbies','school','directions'];
const compactQuery='(max-width: 900px)';
function subscribeCompact(callback:()=>void){
  const media=window.matchMedia(compactQuery);
  media.addEventListener('change',callback);
  return ()=>media.removeEventListener('change',callback);
}
const getCompact=()=>window.matchMedia(compactQuery).matches;
const getServerCompact=()=>false;

export default function Mascot(){
  const compact=useSyncExternalStore(subscribeCompact,getCompact,getServerCompact);
  const [position,setPosition]=useState<Point|null>(null);
  const [open,setOpen]=useState(false);
  const [minimized,setMinimized]=useState(false);
  const [topic,setTopic]=useState<Topic>('hobbies');
  const [turn,setTurn]=useState(0);
  const [draft,setDraft]=useState('');
  const [messages,setMessages]=useState<Message[]>(()=>[firstMessage('hobbies')]);
  const [speechNote,setSpeechNote]=useState('');
  const root=useRef<HTMLDivElement>(null);
  const launcher=useRef<HTMLButtonElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const drag=useRef<Drag|null>(null);
  const suppressClick=useRef(false);
  const utterance=useRef<SpeechSynthesisUtterance|null>(null);
  const finished=turn>=topics[topic].turns.length;
  const currentQuestion=finished?messages[messages.length-1].text:topics[topic].turns[turn].question;

  function bounded(x:number,y:number){
    const rect=root.current?.getBoundingClientRect();
    return clampPosition(x,y,rect?.width??156,rect?.height??218,window.innerWidth,window.innerHeight);
  }
  useEffect(()=>{
    function resize(){
      const rect=root.current?.getBoundingClientRect();
      if(!rect)return;
      setPosition(previous=>previous?clampPosition(previous.x,previous.y,rect.width,rect.height,window.innerWidth,window.innerHeight):null);
    }
    window.addEventListener('resize',resize);
    return ()=>window.removeEventListener('resize',resize);
  },[]);
  useEffect(()=>{
    if(open)heading.current?.focus();
  },[open]);
  useEffect(()=>{
    const el=list.current;if(el)el.scrollTop=el.scrollHeight;
  },[messages,open]);
  useEffect(()=>()=>{if(utterance.current&&'speechSynthesis' in window){utterance.current=null;window.speechSynthesis.cancel();}},[]);

  function stopSpeech(){
    if(utterance.current&&'speechSynthesis' in window){utterance.current=null;window.speechSynthesis.cancel();}
  }
  function close(){
    stopSpeech();setOpen(false);launcher.current?.focus();
  }
  function onPointerDown(event:PointerEvent<HTMLButtonElement>){
    if(compact||event.button!==0||!event.isPrimary||!root.current)return;
    const rect=root.current.getBoundingClientRect();
    suppressClick.current=false;
    drag.current={id:event.pointerId,startX:event.clientX,startY:event.clientY,left:rect.left,top:rect.top,moved:false};
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event:PointerEvent<HTMLButtonElement>){
    const d=drag.current;if(compact||!d||d.id!==event.pointerId)return;
    const dx=event.clientX-d.startX,dy=event.clientY-d.startY;
    if(!d.moved&&!isDrag(dx,dy))return;
    d.moved=true;suppressClick.current=true;
    setPosition(bounded(d.left+dx,d.top+dy));
  }
  function onPointerEnd(event:PointerEvent<HTMLButtonElement>){
    if(drag.current?.id!==event.pointerId)return;
    drag.current=null;
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function toggle(event:MouseEvent<HTMLButtonElement>){
    if(!compact&&event.detail!==0&&suppressClick.current){suppressClick.current=false;return;}
    suppressClick.current=false;
    if(open)close();else setOpen(true);
  }
  function keyboardMove(event:KeyboardEvent<HTMLButtonElement>){
    const offsets:Record<string,[number,number]>={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]};
    const delta=offsets[event.key];
    if(compact||!delta||!root.current)return;
    event.preventDefault();
    const r=root.current.getBoundingClientRect();setPosition(bounded(r.left+delta[0],r.top+delta[1]));
  }
  function minimize(){
    stopSpeech();setOpen(false);setPosition(null);setMinimized(v=>!v);
  }
  function chooseTopic(value:Topic){
    stopSpeech();setTopic(value);setTurn(0);setDraft('');setSpeechNote('');setMessages([firstMessage(value)]);
  }
  function send(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(finished||!draft.trim()||draft.length>280)return;
    const response=nextPractice(topic,turn,draft);
    const answer=draft.trim();
    setMessages(previous=>[...previous,{id:previous.length,sender:'learner',text:answer},{id:previous.length+1,sender:'guide',text:response.reply}]);
    setDraft('');setTurn(response.nextTurn);setSpeechNote('');
  }
  function hint(){
    if(!finished)setDraft(topics[topic].turns[turn].hint);
  }
  function listen(){
    setSpeechNote('');
    if(!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined'){
      setSpeechNote('Thiết bị chưa hỗ trợ giọng đọc.');return;
    }
    // Never send student text or even model prompts to a remote voice in this public demo.
    const voice=window.speechSynthesis.getVoices().find(v=>v.localService&&/^en(?:-|$)/i.test(v.lang));
    if(!voice){setSpeechNote('Chưa có giọng tiếng Anh offline trên thiết bị.');return;}
    stopSpeech();
    const speech=new SpeechSynthesisUtterance(currentQuestion);
    speech.voice=voice;speech.lang=voice.lang;speech.rate=0.87;utterance.current=speech;
    speech.onend=()=>{if(utterance.current===speech)utterance.current=null;};
    speech.onerror=()=>{if(utterance.current===speech){utterance.current=null;setSpeechNote('Không phát được giọng đọc offline.');}};
    window.speechSynthesis.speak(speech);
  }
  return <>
    <div ref={root} className={[styles.widget,!compact&&minimized?styles.mini:''].join(' ')}
      style={position&&!compact?{left:position.x,top:position.y,right:'auto',bottom:'auto'}:undefined}>
      {!open&&!minimized&&!compact&&<div className={styles.bubble}><strong>Hi! Let&apos;s practise.</strong><span>Luyện hội thoại cùng robot nhé!</span></div>}
      <button id="mascot-launcher" ref={launcher} className={styles.launcher} type="button"
        aria-label={open?'Đóng hội thoại mẫu':compact?'Mở hội thoại mẫu':'Mở hội thoại mẫu; dùng phím mũi tên để di chuyển robot'}
        aria-controls="mascot-dialogue" aria-expanded={open}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
        onLostPointerCapture={()=>{drag.current=null;}} onClick={toggle} onKeyDown={keyboardMove}>
        {compact?<><span className={styles.mobileModel} aria-hidden="true"><MascotFallback/></span><span className={styles.mobileCopy}><strong>English Companion</strong><small>{open?'Thu gọn khung hội thoại':'Luyện hội thoại mẫu cùng robot'}</small></span><span className={styles.mobileArrow} aria-hidden="true">{open?'−':'→'}</span></>:<>{minimized?<span className={styles.miniMark} aria-hidden="true">✦</span>:<MascotModel/>}<span className={styles.name}>{minimized?'Robot':'AI Companion'}</span></>}
      </button>
      {!compact&&<button className={styles.sizeButton} type="button" aria-label={minimized?'Mở rộng robot':'Thu nhỏ robot'} onClick={minimize}>{minimized?'+':'−'}</button>}
    </div>
    {open&&<section id="mascot-dialogue" className={styles.panel} aria-labelledby="mascot-dialogue-title" onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();close();}}}>
      <div className={styles.panelTop}>
        <span className={styles.avatar} aria-hidden="true">✦</span>
        <div><h2 id="mascot-dialogue-title" ref={heading} tabIndex={-1}>English Companion</h2><p>Hội thoại mẫu · AI trực tuyến chưa mở</p></div>
        <button className={styles.closeButton} type="button" aria-label="Đóng hội thoại" onClick={close}>×</button>
      </div>
      <div className={styles.topics} role="group" aria-label="Chủ đề hội thoại">
        {topicKeys.map(key=><button key={key} type="button" aria-pressed={topic===key} onClick={()=>chooseTopic(key)}>{topics[key].title}</button>)}
      </div>
      <p className={styles.disclaimer}>Kịch bản luyện tập 3 lượt, không chấm điểm, không gửi hoặc lưu tin nhắn lên máy chủ. Không nhập thông tin cá nhân.</p>
      <div ref={list} className={styles.messages} role="log" aria-label="Nội dung hội thoại" aria-live="polite">
        {messages.map(message=><div key={message.id} className={message.sender==='guide'?styles.guide:styles.learner}><span>{message.sender==='guide'?'Robot mẫu':'Bạn'}</span><p lang="en">{message.text}</p></div>)}
      </div>
      <div className={styles.tools}>
        <button type="button" onClick={listen}>▶ Nghe mẫu</button>
        <button type="button" onClick={hint} disabled={finished}>Chèn câu gợi ý</button>
        <button type="button" onClick={()=>chooseTopic(topic)}>Luyện lại</button>
      </div>
      <p className={styles.speechNote} role="status">{speechNote|| (finished?'Hoàn thành lượt luyện mẫu.':'Bạn có thể tự viết câu hoặc dùng gợi ý.')}</p>
      <form className={styles.composer} onSubmit={send}>
        <label htmlFor="mascot-answer">Trả lời bằng tiếng Anh</label>
        <div><input id="mascot-answer" value={draft} onChange={event=>setDraft(event.target.value)} placeholder="Type your answer…" maxLength={280} autoComplete="off" disabled={finished}/><button type="submit" disabled={finished||!draft.trim()}>Gửi</button></div>
      </form>
    </section>}
  </>;
}
