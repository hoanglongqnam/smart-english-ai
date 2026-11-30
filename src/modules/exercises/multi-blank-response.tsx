'use client';
import {useState} from 'react';
import type {Exercise} from '@/modules/exercises/renderer-contract.mjs';
import {blankCount} from './multi-blank-contract.mjs';
export default function MultiBlankResponse({exercise}:{exercise:Exercise}){
 const count=blankCount(exercise.prompt);
 const [values,setValues]=useState<string[]>(()=>Array(count).fill(''));
 const encoded=JSON.stringify(values);
 const valid=values.every(v=>v.trim()&&v.length<=60&&!/[\u0000-\u001f\u007f]/u.test(v))&&encoded.length<=500;
 return <fieldset><legend>Điền từ vào từng chỗ trống theo thứ tự</legend>
 {values.map((value,i)=><label key={i}>Chỗ trống {i+1}<input required maxLength={60} autoComplete="off" value={value} onChange={e=>setValues(prev=>prev.map((v,j)=>j===i?e.target.value:v))}/></label>)}
 <input type="hidden" name="response" value={valid?encoded:''}/>
 <button disabled={!valid}>Gửi câu trả lời</button>
 </fieldset>;
}
