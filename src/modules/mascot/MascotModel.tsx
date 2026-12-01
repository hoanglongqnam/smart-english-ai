'use client';

import {useEffect,useRef,useState} from 'react';
import styles from './mascot.module.css';

/** A small SVG preserves the original identity even when WebGL is unavailable. */
export function MascotFallback(){
  return <svg viewBox="0 0 150 176" aria-hidden="true" className={styles.fallback}>
    <defs>
      <linearGradient id="mascot-shell" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#bea8f0"/></linearGradient>
      <linearGradient id="mascot-visor" x1="0" y1="0" x2="0.6" y2="1"><stop stopColor="#343064"/><stop offset="1" stopColor="#12162f"/></linearGradient>
    </defs>
    <ellipse cx="75" cy="158" rx="35" ry="7" fill="#9673ed" opacity=".25"/>
    <ellipse cx="75" cy="148" rx="29" ry="6" fill="none" stroke="#80deff" strokeWidth="2" opacity=".72"/>
    <path d="M47 103q-22-3-24 19t24 2m56-21q22-3 24 19t-24 2" fill="none" stroke="#a78ce8" strokeWidth="11" strokeLinecap="round"/>
    <ellipse cx="75" cy="113" rx="34" ry="31" fill="url(#mascot-shell)" stroke="#b8a2eb" strokeWidth="2"/>
    <circle cx="75" cy="113" r="12" fill="#5550a1" stroke="#a2f5ff" strokeWidth="3"/>
    <path d="m75 107 6 6-6 6-6-6z" fill="white"/>
    <rect x="18" y="49" width="17" height="35" rx="8" fill="#8062d7"/>
    <rect x="115" y="49" width="17" height="35" rx="8" fill="#8062d7"/>
    <rect x="28" y="30" width="94" height="73" rx="29" fill="url(#mascot-shell)" stroke="#b8a2eb" strokeWidth="2"/>
    <rect x="36" y="41" width="78" height="51" rx="22" fill="url(#mascot-visor)" stroke="#bba6f2" strokeWidth="2"/>
    <ellipse cx="57" cy="63" rx="6" ry="9" fill="#b6fbff"/>
    <ellipse cx="93" cy="63" rx="6" ry="9" fill="#b6fbff"/>
    <path d="M67 76q8 7 16 0" stroke="#b6fbff" strokeWidth="3" strokeLinecap="round" fill="none"/>
    <path d="m47 30 28-17 30 17-30 10z" fill="#8d69e6" stroke="#6349ae" strokeWidth="2"/>
    <circle cx="108" cy="32" r="3.5" fill="#ffd46a"/>
  </svg>;
}
export default function MascotModel(){
  const host=useRef<HTMLDivElement>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let cancelled=false;
    let cleanup:(()=>void)|undefined;
    // Delay the 3D chunk so the public learning preview paints first.
    const timer=window.setTimeout(()=>{
      void import('./scene').then(({createMascotScene})=>{
        if(cancelled||!host.current)return;
        try{
          cleanup=createMascotScene(host.current,()=>{if(!cancelled)setReady(false);});
          if(!cancelled)setReady(true);
        }catch{if(!cancelled)setReady(false);}
      }).catch(()=>{if(!cancelled)setReady(false);});
    },650);
    return ()=>{cancelled=true;window.clearTimeout(timer);cleanup?.();};
  },[]);
  return <div className={styles.model} aria-hidden="true">
    <div className={styles.canvasHost} ref={host}/>
    {!ready&&<MascotFallback/>}
  </div>;
}
