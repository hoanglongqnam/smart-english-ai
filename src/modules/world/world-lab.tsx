'use client';
import dynamic from 'next/dynamic';
import {Component,useCallback,useEffect,useReducer,useState,type ReactNode} from 'react';
import {HOI_AN_LAB,validateWorld,chooseWorldMode} from './world-contract.mjs';

import {initialWorldInteraction,transitionWorld,worldGuide} from './world-interaction.mjs';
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
 const current=world.locations.find(l=>l.id===location)!;
 const fallback=useCallback(()=>{setMode('2d');setNotice('Không gian 3D bị gián đoạn. Đã chuyển về 2D; bạn có thể thử lại.');},[]);
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const changed=()=>{if(media.matches){setMode('2d');setNotice('Đã chuyển về 2D theo tùy chọn giảm chuyển động.');}};
  media.addEventListener('change',changed);return ()=>media.removeEventListener('change',changed);
 },[]);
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
  {mode==='2d'?<button type="button" onClick={enable3D}>Thử chế độ 3D</button>:<button type="button" onClick={()=>{setMode('2d');setNotice('Đang dùng chế độ 2D.');}}>Dùng chế độ 2D</button>}
  <p role="status">{notice}</p>
  <fieldset><legend>Góc nhìn 3D (không ảnh hưởng bài học)</legend><button type="button" aria-pressed={interaction.camera==='overview'} onClick={()=>dispatch({type:'camera',preset:'overview'})}>Toàn cảnh</button> <button type="button" aria-pressed={interaction.camera==='street'} onClick={()=>dispatch({type:'camera',preset:'street'})}>Góc phố</button></fieldset>
  {!missionPreview&&<section aria-label="Hội thoại thử nghiệm"><h3>{guide.name}</h3><p>Hội thoại mẫu, không chấm điểm.</p>{interaction.dialogue==='closed'?<button type="button" onClick={()=>dispatch({type:'talk'})}>Trò chuyện</button>:<><p role="status" lang="en">{guide.line}</p>{interaction.dialogue==='greeting'&&<button type="button" onClick={()=>dispatch({type:'directions'})}>Ask for directions / Hỏi đường</button>} <button type="button" onClick={()=>dispatch({type:'close'})}>Kết thúc trò chuyện</button></>}</section>}
  {mode==='3d'&&<RendererBoundary key={attempt} onFailure={fallback}><WorldScene locations={world.locations} currentId={location} interaction={interaction} onLost={fallback}/></RendererBoundary>}
 </section>;
}
