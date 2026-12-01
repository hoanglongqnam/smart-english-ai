// Monotonic browser clock, called only by user events and the interval callback.
export function readPlacementClock():number {
 return performance.now();
}
