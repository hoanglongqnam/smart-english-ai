export const FRAME_WARMUP:number;
export const FRAME_SAMPLES:number;
export const FRAME_TIMEOUT_MS:number;
export const MAX_RENDER_DPR:number;
export type FrameReport={samples:number;meanMs:number;p95Ms:number;observedFps:number};
export function summarizeFrameIntervals(intervals:number[]):FrameReport;
