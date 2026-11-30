'use client';
import {useState} from 'react';
import {HOI_AN_LAB,validateWorld,moveWorld,chooseWorldMode} from './world-contract.mjs';
const world=validateWorld(HOI_AN_LAB);
export default function WorldLab(){
 const [location,setLocation]=useState(world.startId);
 const [probe,setProbe]=useState('Chưa kiểm tra khả năng WebGL.');
 const current=world.locations.find(l=>l.id===location)!;
 function checkWebGL(){
  const canvas=document.createElement('canvas');
  try{
   const gl=canvas.getContext('webgl2');
   const mode=chooseWorldMode({preferred:'3d',webglAvailable:!!gl,reducedMotion:window.matchMedia('(prefers-reduced-motion: reduce)').matches});
   setProbe(mode==='3d'?'WebGL2 khả dụng. Renderer Three.js chưa được tích hợp.':'Tiếp tục dùng chế độ 2D.');
   gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }catch{setProbe('Không thể khởi tạo WebGL2. Tiếp tục dùng chế độ 2D.');}
 }
 return <section className="tile" aria-label="Bản thử nghiệm điều hướng">
  <h2>Khám phá ở chế độ 2D</h2>
  <p>Không gian minh họa tổng hợp, không phải bản đồ địa lý chính xác. Chưa kết nối nhiệm vụ hay kết quả học tập.</p>
  <p role="status" aria-live="polite">Vị trí hiện tại: <strong>{current.label}</strong></p>
  <ul>{current.neighbors.map(id=>{const next=world.locations.find(l=>l.id===id)!;return <li key={id}><button type="button" onClick={()=>setLocation(moveWorld(world,location,id))}>{next.label}</button></li>})}</ul>
  <button type="button" onClick={()=>setLocation(world.startId)}>Về điểm bắt đầu</button>
  <p><button type="button" onClick={checkWebGL}>Kiểm tra WebGL2</button></p>
  <p role="status">{probe}</p>
 </section>
}
