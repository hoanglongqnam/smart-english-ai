// Bounded local diagnostic: observed R3F frame pacing, not a proficiency or production metric.
export const FRAME_WARMUP=10;
export const FRAME_SAMPLES=60;
export const FRAME_TIMEOUT_MS=12000;
export const MAX_RENDER_DPR=1.25;
export function summarizeFrameIntervals(intervals){
 if(!Array.isArray(intervals)||intervals.length!==FRAME_SAMPLES||intervals.some(x=>!Number.isFinite(x)||x<=0||x>FRAME_TIMEOUT_MS))throw new TypeError('invalid frame sample');
 const sorted=[...intervals].sort((a,b)=>a-b);
 const p95Ms=sorted[Math.ceil(sorted.length*0.95)-1];
 const meanMs=intervals.reduce((sum,x)=>sum+x,0)/intervals.length;
 return {samples:intervals.length,meanMs,p95Ms,observedFps:1000/meanMs};
}
