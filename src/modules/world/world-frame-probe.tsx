'use client';
import {useFrame,useThree} from '@react-three/fiber';
import {useEffect,useRef} from 'react';
import {FRAME_WARMUP,FRAME_SAMPLES,FRAME_TIMEOUT_MS,summarizeFrameIntervals,type FrameReport} from './world-performance.mjs';

export default function WorldFrameProbe({onResult}:{onResult:(result:FrameReport|null)=>void}){
 const invalidate=useThree(s=>s.invalidate);
 const last=useRef<number|null>(null),warmup=useRef(0),intervals=useRef<number[]>([]),finished=useRef(false);
 const finish=useRef(onResult);
 useEffect(()=>{finish.current=onResult;},[onResult]);
 useEffect(()=>{
  const abort=()=>{if(!finished.current){finished.current=true;finish.current(null);}};
  const visibility=()=>{if(document.hidden)abort();};
  const timeout=window.setTimeout(abort,FRAME_TIMEOUT_MS);
  document.addEventListener('visibilitychange',visibility);
  if(document.hidden)abort();else invalidate();
  return ()=>{window.clearTimeout(timeout);document.removeEventListener('visibilitychange',visibility);};
 },[invalidate]);
 useFrame(()=>{
  if(finished.current)return;
  const now=performance.now(),previous=last.current;last.current=now;
  if(previous!==null){
   if(warmup.current<FRAME_WARMUP)warmup.current++;
   else if(now>previous)intervals.current.push(now-previous);
  }
  if(intervals.current.length===FRAME_SAMPLES){
   finished.current=true;
   let report:FrameReport|null=null;
   try{report=summarizeFrameIntervals(intervals.current);}catch{}
   finish.current(report);
   return;
  }
  invalidate();
 });
 return null;
}
