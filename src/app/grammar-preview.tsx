'use client';

import { useRef, useState } from 'react';
import { grammarDemo, evaluateDemoAnswer } from '@/modules/home/grammar-demo.mjs';
import styles from './home.module.css';

export default function GrammarPreview(){
  const [position,setPosition]=useState(0);
  const [selected,setSelected]=useState<number|null>(null);
  const [score,setScore]=useState(0);
  const questionHeading=useRef<HTMLHeadingElement>(null);
  const complete=position===grammarDemo.length;
  const question=grammarDemo[Math.min(position,grammarDemo.length-1)];
  const result=selected===null?null:evaluateDemoAnswer(question.id,selected);
  const total=grammarDemo.length;
  const answered=complete?total:position+(selected===null?0:1);

  function choose(index:number){
    if(selected!==null||complete)return;
    const evaluation=evaluateDemoAnswer(question.id,index);
    setSelected(index);
    if(evaluation.correct)setScore(previous=>previous+1);
  }

  function next(){
    if(selected===null)return;
    setSelected(null);
    setPosition(previous=>previous+1);
    requestAnimationFrame(()=>questionHeading.current?.focus());
  }

  function reset(){
    setPosition(0);
    setSelected(null);
    setScore(0);
    requestAnimationFrame(()=>questionHeading.current?.focus());
  }

  return <><section id="grammar-preview" className={styles.preview} aria-label="Bài tập ngữ pháp minh họa">
    <div className={styles.previewTop}>
      <div className={styles.previewTitle}>
        <span className={styles.targetIcon} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="m12 12 9-9M17 3h4v4" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
        <div><strong>Luyện tập ngữ pháp</strong><span>Trải nghiệm mẫu · Không lưu điểm</span></div>
      </div>
      <span className={styles.counter} aria-label={`Câu ${Math.min(position+1,total)} trên ${total}`}>{Math.min(position+1,total)}/{total}</span>
    </div>
    <div className={styles.progressTrack} role="progressbar" aria-label="Tiến độ bài mẫu" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}>
      <span className={styles.progressFill} style={{width:`${answered/total*100}%`}}/>
    </div>
    {complete?<div className={styles.completed}>
      <span className={styles.celebrate} aria-hidden="true">✦</span>
      <h2 ref={questionHeading} tabIndex={-1}>Bạn đã hoàn thành!</h2>
      <p><strong>{score}/{total}</strong> câu đúng trong lần thử này. Mỗi lỗi sai đều là một cơ hội học thêm.</p>
      <button type="button" className={styles.nextButton} onClick={reset}>Luyện lại bài mẫu <span aria-hidden="true">↻</span></button>
    </div>:<>
      <h2 ref={questionHeading} tabIndex={-1} className={styles.question}><span className={styles.level}>{question.level} · Grammar</span>{question.sentence}</h2>
      <div className={styles.choices} role="group" aria-label="Chọn một đáp án">
        {question.choices.map((choice,index)=>{
          const isCorrect=result!==null&&index===result.answer;
          const isWrong=result!==null&&index===selected&&!result.correct;
          return <button key={choice} type="button" aria-pressed={selected===index} disabled={selected!==null} onClick={()=>choose(index)}
            className={[styles.choice,isCorrect?styles.correct:'',isWrong?styles.incorrect:''].filter(Boolean).join(' ')}>
            <span className={styles.choiceLetter}>{String.fromCharCode(65+index)}.</span><span>{choice}</span>
            {isCorrect?<span className={styles.mark} aria-label="Đáp án đúng">✓</span>:isWrong?<span className={styles.mark} aria-label="Đáp án chưa đúng">×</span>:null}
          </button>;
        })}
      </div>
      <div className={styles.feedback} role="status" aria-live="polite" aria-atomic="true">
        <strong><span aria-hidden="true">✧</span> {result?result.correct?'Chính xác!':'Cùng hiểu lỗi sai nhé!':'Giải thích bài mẫu'}</strong>
        <p>{result?result.explanation:'Chọn một đáp án để xem giải thích và tiếp tục câu tiếp theo. Không cần đăng nhập.'}</p>
      </div>
      <button type="button" className={styles.nextButton} onClick={next} disabled={selected===null}>{selected===null?'Hãy chọn một đáp án':position+1===total?'Xem kết quả':'Câu tiếp theo'}<span aria-hidden="true">→</span></button>
    </>}
  </section>
  <section className={styles.journeyBar} aria-label="Thành tích trong bài tập mẫu">
    <div><span className={styles.sprite+' '+styles.journeySymbol} data-icon="level" aria-hidden="true"/><span><small>Cấp độ bài mẫu</small><b>A1</b><span className={styles.miniTrack} aria-hidden="true"><span style={{width:`${answered/total*100}%`}}/></span></span></div>
    <div><span className={styles.sprite+' '+styles.journeySymbol} data-icon="streak" aria-hidden="true"/><span><small>Tiến độ bài mẫu</small><b>{answered}/{total} câu đã làm</b></span></div>
    <div><span className={styles.sprite+' '+styles.journeySymbol} data-icon="xp" aria-hidden="true"/><span><small>Kết quả bài mẫu</small><b>{score}/{total} câu đúng</b></span></div>
    <div><span className={styles.sprite+' '+styles.journeySymbol} data-icon="badge" aria-hidden="true"/><span><small>Thử thách nhỏ</small><b>{complete?'Hoàn thành!':'Cố lên nhé!'}</b></span></div>
  </section></>;
}
