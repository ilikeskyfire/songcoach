/**
 * 曲库数据模型。
 * 所有歌曲信息（简谱 / 时间轴 / 音频路径）都在 src/data/songs/* 中以纯数据描述，
 * 页面与音频引擎不直接写死任何歌曲内容。
 */

/** 简谱音级：0 = 休止符，1-7 = do re mi fa sol la si */
export type JianpuDegree = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface JianpuNote {
  degree: JianpuDegree;
  /** 八度位移：0 = 中音区（无点），1 = 高八度（上加点），-1 = 低八度（下加点） */
  octave?: number;
  /** 变音记号 */
  accidental?: '#' | 'b';
  /** 时值，单位：拍（相对当前 bpm 的一拍） */
  beats: number;
  /** 附点音符（渲染为 数字后一个小点） */
  dotted?: boolean;
  /** 与下一个音连音（MVP 仅保留数据位，渲染不做连音线） */
  tie?: boolean;
}

export interface JianpuMeasure {
  notes: JianpuNote[];
}

export interface JianpuSection {
  id: string;
  /** 段落标签，如「乐句 A」 */
  label: string;
  measures: JianpuMeasure[];
}

export interface SongTiming {
  bpm: number;
  beatsPerBar: number;
  /**
   * 音频开头的预备拍数（不计入谱面）。
   * 谱面第 1 小节的绝对时间 = leadInBeats * 60 / bpm。
   */
  leadInBeats: number;
}

export interface SongAudioTrack {
  /** 资源路径；后续接 Supabase Storage / CDN 时整体替换为完整 URL 即可 */
  src: string;
  label: string;
}

export interface SongAudio {
  /** 原唱（含引导旋律）轨 */
  guide: SongAudioTrack;
  /** 伴奏轨（与原唱轨共用同一套伴奏素材，保证切换无缝） */
  accompaniment: SongAudioTrack;
}

/** 默认循环片段，用小节序号表达，避免把秒数写死 */
export interface LoopHint {
  /** 起始小节（0 基，含） */
  fromMeasure: number;
  /** 结束小节（0 基，含） */
  toMeasure: number;
}

/** 仅用于本地合成 demo 音轨的和弦配置 */
export interface DemoChord {
  /** 和弦根音级数（1-7），仅 demo 音频生成脚本使用 */
  degree: Exclude<JianpuDegree, 0>;
  minor?: boolean;
}

export interface SongConfig {
  id: string;
  title: string;
  artist: string;
  key: string;
  timing: SongTiming;
  audio: SongAudio;
  sections: JianpuSection[];
  /**
   * 谱面可信度：
   * - demo：占位示例谱，仅用于演示能力，不代表原曲
   * - verified：已按可靠来源校对
   */
  scoreStatus: 'demo' | 'verified';
  /** 谱面来源说明，会展示在页面与 README 中 */
  scoreNote: string;
  defaultLoop?: LoopHint;
  /** 仅用于本地合成 demo 音轨的和声进行，每小节一个；接真实音源后可删除 */
  demoChords?: DemoChord[];
}
