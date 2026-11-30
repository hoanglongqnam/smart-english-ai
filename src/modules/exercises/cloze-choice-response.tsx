'use client';
import {useState} from 'react';
import type {Exercise} from './renderer-contract.mjs';
export default function ClozeChoiceResponse({exercise}:{exercise:Exercise}){
 const slots=exercise.slots??[];
 const [values,setValues]=useState<string[]>(()=>slots.map(()=> ''));
 const encoded=JSON.stringify(values);
 const valid=slots.length>=2&&slots.length<=4&&slots.every((slot,i)=>slot.some(o=>o.id===values[i]))&&encoded.length<=500;
 return <fieldset><legend>Chọn đáp án cho từng chỗ trống theo thứ tự</legend>
 {slots.map((slot,i)=><div key={i}><label htmlFor={'cloze-slot-'+i}>Chỗ trống {i+1}</label><select id={'cloze-slot-'+i} required value={values[i]} onChange={e=>setValues(prev=>prev.map((v,j)=>i===j?e.target.value:v))}><option value="">Chọn đáp án</option>{slot.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></div>)}
 <input type="hidden" name="response" value={valid?encoded:''}/>
 <button disabled={!valid}>Gửi câu trả lời</button></fieldset>;
}
