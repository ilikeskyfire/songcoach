/** A-B 循环的纯函数工具，便于单测与后续替换存储方式 */

export interface LoopRange {
  /** 起点（媒体时间，秒） */
  a: number;
  /** 终点（媒体时间，秒） */
  b: number;
}

export function loopLength(loop: LoopRange): number {
  return Math.max(0, loop.b - loop.a);
}

/** 实际耗时：同一段音频在更慢的速度下需要更长的墙钟时间 */
export function loopWallClockLength(loop: LoopRange, rate: number): number {
  const safeRate = rate > 0 ? rate : 1;
  return loopLength(loop) / safeRate;
}

/**
 * 生成合法循环区间：自动按大小排序，并保证最小长度。
 * 不满足条件时返回 null（页面据此提示用户重新选点）。
 */
export function createLoop(a: number, b: number, minGap: number): LoopRange | null {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const start = Math.max(0, Math.min(a, b));
  const end = Math.max(a, b);
  if (end - start < minGap) return null;
  return { a: start, b: end };
}

/** 是否已经到达 B 点，需要跳回 A 点 */
export function shouldWrap(time: number, loop: LoopRange | null): boolean {
  if (!loop) return false;
  return time >= loop.b - 1e-3;
}

/** 播放前把游标放进循环区间内 */
export function alignToLoop(time: number, loop: LoopRange | null): number {
  if (!loop) return time;
  if (time < loop.a || time >= loop.b) return loop.a;
  return time;
}
