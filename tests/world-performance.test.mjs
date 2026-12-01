import test from 'node:test';
import assert from 'node:assert/strict';
import {FRAME_SAMPLES,FRAME_TIMEOUT_MS,MAX_RENDER_DPR,summarizeFrameIntervals} from '../src/modules/world/world-performance.mjs';
test('frame report uses measured intervals, nearest-rank p95 and average pacing',()=>{
 const intervals=Array(FRAME_SAMPLES).fill(20);intervals[0]=100;intervals[1]=80;intervals[2]=60;intervals[3]=40;
 const report=summarizeFrameIntervals(intervals);
 assert.equal(report.samples,60);assert.equal(report.p95Ms,40);assert.equal(report.meanMs,23.333333333333332);assert.ok(Math.abs(report.observedFps-42.85714285714286)<1e-9);
 assert.equal(intervals[0],100);assert.equal(MAX_RENDER_DPR,1.25);
});
test('incomplete, zero, negative, nonfinite and out-of-window samples fail closed',()=>{
 for(const values of [[],Array(FRAME_SAMPLES-1).fill(20),Array(FRAME_SAMPLES+1).fill(20),...[0,-1,NaN,Infinity,FRAME_TIMEOUT_MS+1,'20'].map(x=>[x,...Array(FRAME_SAMPLES-1).fill(20)])])assert.throws(()=>summarizeFrameIntervals(values));
});
test('constant 30 fps intervals report 30 fps within numerical precision',()=>{const report=summarizeFrameIntervals(Array(FRAME_SAMPLES).fill(1000/30));assert.ok(Math.abs(report.observedFps-30)<1e-9);});
