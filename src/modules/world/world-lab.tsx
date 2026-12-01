'use client';
import dynamic from 'next/dynamic';
import {Component,useCallback,useEffect,useReducer,useState,type ReactNode} from 'react';
import {HOI_AN_LAB,validateWorld,chooseWorldMode} from './world-contract.mjs';

import {initialWorldInteraction,transitionWorld,worldGuide} from './world-interaction.mjs';
import type {FrameReport} from './world-performance.mjs';
const world=validateWorld(HOI_AN_LAB);
const WorldScene=dynamic(()=>import('./world-scene'),{ssr:false,loading:()=> <p role="status">Đang tải không gian 3D…</p>});

class RendererBoundary extends Component<{children:ReactNode;onFailure:()=>void},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(){this.props.onFailure();}
 render(){return this.state.failed?null:this.props.children;}
}

export default function WorldLab({missionPreview=false}:{missionPreview?:boolean}){
 const [interaction,dispatch]=useReducer(transitionWorld,undefined,initialWorldInteraction);
 const location=interaction.locationId;
 const guide=worldGuide(interaction);
 const [mode,setMode]=useState<'2d'|'3d'>('2d');
 const [notice,setNotice]=useState('Đang dùng chế độ 2D.');
 const [attempt,setAttempt]=useState(0);
 const [measuring,setMeasuring]=useState(false);
 const [frameReport,setFrameReport]=useState<FrameReport|null>(null);
 const [measurementMessage,setMeasurementMessage]=useState('');
 const onMeasured=useCallback((result:FrameReport|null)=>{setMeasuring(false);setFrameReport(result);setMeasurementMessage(result?'Đã đo nhịp khung hình thử nghiệm.':'Phép đo bị gián đoạn hoặc quá thời gian.');},[]);
 const stopMeasurement=useCallback(()=>{setMeasuring(false);setFrameReport(null);setMeasurementMessage('');},[]);
 const current=world.locations.find(l=>l.id===location)!;
 const fallback=useCallback(()=>{stopMeasurement();setMode('2d');setNotice('Không gian 3D bị gián đoạn. Đã chuyển về 2D; bạn có thể thử lại.');},[stopMeasurement]);
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const changed=()=>{if(media.matches){stopMeasurement();setMode('2d');setNotice('Đã chuyển về 2D theo tùy chọn giảm chuyển động.');}};
  media.addEventListener('change',changed);return ()=>media.removeEventListener('change',changed);
 },[stopMeasurement]);
 function enable3D(){
  try{
   const canvas=document.createElement('canvas');
   const gl=canvas.getContext('webgl2');
   const next=chooseWorldMode({preferred:'3d',webglAvailable:!!gl,reducedMotion:window.matchMedia('(prefers-reduced-motion: reduce)').matches});
   gl?.getExtension('WEBGL_lose_context')?.loseContext();
   if(next==='3d'){setAttempt(value=>value+1);setNotice('Đang dùng chế độ 3D.');setMode('3d');}
   else{setMode('2d');setNotice('3D không khả dụng hoặc đang bật giảm chuyển động. Tiếp tục dùng 2D.');}
  }catch{setMode('2d');setNotice('Không thể khởi tạo WebGL2. Tiếp tục dùng 2D.');}
 }
 return <section className="tile" aria-label={missionPreview?"Không gian minh họa nhiệm vụ":"Bản thử nghiệm điều hướng"} data-world-purpose={missionPreview?"mission-preview":"navigation-lab"}>
  <h2>Khám phá ở chế độ {mode.toUpperCase()}</h2>
  <p>{missionPreview?'Không gian minh họa tùy chọn, không phải dữ kiện để trả lời. Bài tập, tiến độ và kết quả không thay đổi khi chuyển 2D/3D.':'Không gian minh họa tổng hợp, không phải bản đồ địa lý chính xác. Chưa kết nối nhiệm vụ hay kết quả học tập.'}</p>
  <p role="status" aria-live="polite">Vị trí hiện tại: <strong>{current.label}</strong></p>
  <ul>{current.neighbors.map(id=>{const next=world.locations.find(l=>l.id===id)!;return <li key={id}><button type="button" onClick={()=>dispatch({type:'move',destinationId:id})}>{next.label}</button></li>})}</ul>
  <button type="button" onClick={()=>dispatch({type:'reset'})}>Về điểm bắt đầu</button>
  {mode==='2d'?<button type="button" onClick={enable3D}>Thử chế độ 3D</button>:<button type="button" onClick={()=>{stopMeasurement();setMode('2d');setNotice('Đang dùng chế độ 2D.');}}>Dùng chế độ 2D</button>}
  <p role="status">{notice}</p>
  <fieldset><legend>Góc nhìn 3D (không ảnh hưởng bài học)</legend><button type="button" aria-pressed={interaction.camera==='overview'} onClick={()=>dispatch({type:'camera',preset:'overview'})}>Toàn cảnh</button> <button type="button" aria-pressed={interaction.camera==='street'} onClick={()=>dispatch({type:'camera',preset:'street'})}>Góc phố</button></fieldset>
  {!missionPreview&&<section aria-label="Hội thoại thử nghiệm"><h3>{guide.name}</h3><p>Hội thoại mẫu, không chấm điểm.</p>{interaction.dialogue==='closed'?<button type="button" onClick={()=>dispatch({type:'talk'})}>Trò chuyện</button>:<><p role="status" lang="en">{guide.line}</p>{interaction.dialogue==='greeting'&&<button type="button" onClick={()=>dispatch({type:'directions'})}>Ask for directions / Hỏi đường</button>} <button type="button" onClick={()=>dispatch({type:'close'})}>Kết thúc trò chuyện</button></>}</section>}
  {!missionPreview&&mode==='3d'&&<section aria-label="Đo hiệu năng lab"><p>Đo 60 khoảng khung hình liên tục của cảnh tĩnh; không phải FPS khi chơi game. Chỉ đo trên thiết bị đang dùng.</p><button type="button" disabled={measuring} onClick={()=>{setFrameReport(null);setMeasurementMessage('Đang đo…');setMeasuring(true);}}>Đo hiệu năng 3D</button><p role="status">{measurementMessage}</p>{frameReport&&<p data-frame-report={JSON.stringify(frameReport)}>{frameReport.observedFps.toFixed(1)} FPS quan sát · p95 {frameReport.p95Ms.toFixed(1)} ms · {frameReport.samples} mẫu</p>}</section>}
  {mode==='3d'&&<RendererBoundary key={attempt} onFailure={fallback}><WorldScene locations={world.locations} currentId={location} interaction={interaction} onLost={fallback} measuring={!missionPreview&&measuring} onMeasured={onMeasured}/></RendererBoundary>}
 </section>;
}
