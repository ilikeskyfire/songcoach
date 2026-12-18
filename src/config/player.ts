/** 播放器行为配置（与歌曲数据解耦） */
export const PLAYER_CONFIG = {
  /** 变速档位，1 = 原速 */
  speedPresets: [0.5, 0.75, 0.9, 1],
  defaultSpeed: 1,
  /** 原唱/伴奏切换的 gain 过渡时长（毫秒） */
  crossfadeMs: 90,
  /** 总音量 */
  masterGain: 0.9,
  /** A-B 循环最小片段长度（秒，媒体时间） */
  loopMinGapSec: 0.4,
  /** 双路时间轴允许的偏差（秒），超出则重新对齐 */
  syncToleranceSec: 0.04,
  /** 进度与高亮的 UI 刷新率，避免每帧重渲染整页 */
  uiFps: 30,
} as const;

export type PlayerConfig = typeof PLAYER_CONFIG;
