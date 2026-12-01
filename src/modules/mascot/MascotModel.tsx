'use client';

import {useEffect,useRef,useState} from 'react';
import styles from './mascot.module.css';

/** A small SVG preserves the original identity even when WebGL is unavailable. */
export function MascotFallback(){
  return <svg viewBox="0 0 150 176" aria-hidden="true" className={styles.fallback}>
    <defs>
      <linearGradient id="mascot-shell" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#e6bc87"/></linearGradient>
      <linearGradient id="mascot-visor" x1="0" y1="0" x2="0.6" y2="1"><stop stopColor="#16404a"/><stop offset="1" stopColor="#071923"/></linearGradient>
      <linearGradient id="mascot-plasma" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#baffef" stopOpacity=".9"/><stop offset=".45" stopColor="#17cfc2" stopOpacity=".68"/><stop offset="1" stopColor="#ffba51" stopOpacity=".26"/></linearGradient>
      <radialGradient id="mascot-lift-disc"><stop stopColor="#0af5d4" stopOpacity=".74"/><stop offset="1" stopColor="#0f766e" stopOpacity=".14"/></radialGradient>
    </defs>
    <ellipse cx="75" cy="160" rx="41" ry="10" fill="url(#mascot-lift-disc)" stroke="#eea033" strokeWidth="2"/>
    <ellipse cx="75" cy="160" rx="29" ry="7" fill="none" stroke="#18e6cd" strokeWidth="2" opacity=".95"/>
    <path d="M67 129 Q64 147 45 159 Q75 168 105 159 Q86 147 83 129Z" fill="url(#mascot-plasma)"/>
    <path d="M72 130L65 160H85L78 130Z" fill="#cefff2" opacity=".78"/>
    <ellipse cx="75" cy="160" rx="10" ry="3" fill="#cefff2"/>
    <g transform="translate(0 -8)"><g className={styles.fallbackRobot}>
    <ellipse cx="75" cy="113" rx="57" ry="15" transform="rotate(-12 75 113)" fill="none" stroke="#f5a82b" strokeWidth="2" opacity=".65"/>
    <circle cx="127" cy="104" r="3" fill="#39ffe1"/>
    <path d="M47 103q-22-3-24 19t24 2m56-21q22-3 24 19t-24 2" fill="none" stroke="#e66c12" strokeWidth="11" strokeLinecap="round"/>
    <ellipse cx="75" cy="113" rx="34" ry="31" fill="url(#mascot-shell)" stroke="#22636c" strokeWidth="2"/>
    <circle cx="75" cy="113" r="12" fill="#124a55" stroke="#39ffe1" strokeWidth="3"/>
    <path d="m75 107 6 6-6 6-6-6z" fill="white"/>
    <rect x="18" y="49" width="17" height="35" rx="8" fill="#d56212"/>
    <rect x="115" y="49" width="17" height="35" rx="8" fill="#d56212"/>
    <rect x="28" y="30" width="94" height="73" rx="29" fill="url(#mascot-shell)" stroke="#22636c" strokeWidth="2"/>
    <rect x="36" y="41" width="78" height="51" rx="22" fill="url(#mascot-visor)" stroke="#c65c18" strokeWidth="2"/>
    <ellipse cx="57" cy="63" rx="6" ry="9" fill="#39ffe1"/>
    <ellipse cx="93" cy="63" rx="6" ry="9" fill="#39ffe1"/>
    <path d="M67 76q8 7 16 0" stroke="#39ffe1" strokeWidth="3" strokeLinecap="round" fill="none"/>
    <path d="m47 30 28-17 30 17-30 10z" fill="#f08724" stroke="#124a55" strokeWidth="2"/>
    <circle cx="108" cy="32" r="3.5" fill="#ffd46a"/>
    </g></g>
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
    <span className={styles.energyAura} aria-hidden="true"/>
    <div className={styles.canvasHost} ref={host}/>
    <span className={styles.energySparkles} aria-hidden="true"/>
    {!ready&&<MascotFallback/>}
  </div>;
}
