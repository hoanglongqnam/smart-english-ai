'use client';
import {useState} from 'react';
import type {Exercise} from '@/modules/exercises/renderer-contract.mjs';
export default function StructuredResponse({exercise}:{exercise:Exercise}){
 const multiple=exercise.type==='multiple-answer';
 const [values,setValues]=useState<string[]>(()=>multiple?[]:Array(exercise.options.length).fill(''));
 const matching=exercise.type==='matching';
 const valid=values.length>0&&values.every(Boolean)&&new Set(values).size===values.length&&(multiple||values.length===exercise.options.length);
 const ordered=multiple?exercise.options.map(o=>o.id).filter(id=>values.includes(id)):values;
 return <fieldset><legend>{multiple?'Chọn tất cả đáp án phù hợp':matching?'Nối từng vế với một đáp án':'Sắp xếp các mục theo đúng thứ tự'}</legend>
 {multiple?exercise.options.map(o=><label className="choice" key={o.id}><input type="checkbox" checked={values.includes(o.id)} onChange={e=>setValues(prev=>e.target.checked?[...prev,o.id]:prev.filter(id=>id!==o.id))}/>{o.label}</label>):
 values.map((value,i)=><div key={i}><label htmlFor={'structured-position-'+i}>{matching?exercise.leftItems?.[i]?.label:'Vị trí '+(i+1)}</label><select id={'structured-position-'+i} required value={value} onChange={e=>setValues(prev=>prev.map((v,j)=>j===i?e.target.value:v))}><option value="">Chọn</option>{exercise.options.map(o=><option key={o.id} value={o.id} disabled={values.includes(o.id)&&value!==o.id}>{o.label}</option>)}</select></div>)}
 <input type="hidden" name="response" value={valid?JSON.stringify(ordered):''}/>
 <button disabled={!valid}>Gửi câu trả lời</button></fieldset>;
}
