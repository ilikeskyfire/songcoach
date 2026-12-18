import type { JianpuNote, SongConfig } from '../../lib/types';

/**
 * 《只对你有感觉》— MVP 曲目。
 *
 * 重要说明：
 * 本文件中的简谱为「DEMO 占位片段」，是为了打通「谱面 ↔ 音频 ↔ 变速 / 切换 / 循环」
 * 整条链路而编写的示例旋律，**不是原曲的完整或片段简谱**，也未参考任何正式出版物。
 * 原曲谱面需要以可靠来源（正版简谱出版物 / 授权曲谱）校对后再替换：
 *   1. 用真实谱面改写下方 sections 的 notes（degree / octave / beats / lyric）；
 *   2. 把小节数、beatsPerBar、bpm 改成实际值；
 *   3. 把 audio 指向已授权的原唱 / 伴奏音源；
 *   4. 将 scoreStatus 改为 'verified' 并填写 scoreNote 的来源。
 * 详细步骤见 README「替换成完整谱面与真实音源」。
 */
export const zhiDuiNiYouGanJue: SongConfig = {
  id: 'zhi-dui-ni-you-gan-jue',
  title: '只对你有感觉',
  artist: '飞轮海 / Hebe',
  key: 'C',
  scoreStatus: 'demo',
  scoreNote:
    'DEMO 占位谱：旋律与音源均由本地脚本按示例数据合成，仅用于演示功能，不代表原曲。',
  timing: {
    bpm: 88,
    beatsPerBar: 4,
    leadInBeats: 4,
  },
  audio: {
    guide: {
      src: '/audio/demo/zhi-dui-ni-you-gan-jue-guide.mp3',
      label: '原唱（含引导旋律）',
    },
    accompaniment: {
      src: '/audio/demo/zhi-dui-ni-you-gan-jue-accompaniment.mp3',
      label: '伴奏',
    },
  },
  defaultLoop: {
    fromMeasure: 0,
    toMeasure: 3,
  },
  /** 仅用于 scripts/generate-demo-audio.ts 合成伴奏，接真实音源后可直接删除 */
  demoChords: [
    { degree: 1 },
    { degree: 5 },
    { degree: 6, minor: true },
    { degree: 4 },
    { degree: 1 },
    { degree: 5 },
    { degree: 4 },
    { degree: 5 },
    { degree: 1 },
    { degree: 5 },
    { degree: 6, minor: true },
    { degree: 4 },
    { degree: 4 },
    { degree: 5 },
    { degree: 1 },
    { degree: 1 },
  ],
  sections: [
    {
      id: 'a',
      label: '乐句 A',
      measures: [
        { notes: [n(3), n(3), n(4), n(5)] },
        { notes: [n(5), n(3), n(2, { beats: 2 })] },
        { notes: [n(1), n(2), n(3), n(4)] },
        { notes: [n(5, { beats: 0.5, octave: -1 }), n(1, { beats: 0.5 }), n(2), n(1, { beats: 2 })] },
        { notes: [n(6), n(5), n(4), n(3)] },
        { notes: [n(2), n(3), n(4, { beats: 0.5 }), n(5, { beats: 0.5 }), n(3)] },
        { notes: [n(5, { beats: 0.5 }), n(6, { beats: 0.5 }), n(5), n(3), n(2)] },
        { notes: [n(1, { beats: 2 }), n(0, { beats: 2 })] },
      ],
    },
    {
      id: 'b',
      label: '乐句 B',
      measures: [
        { notes: [n(5, { octave: 1 }), n(5, { octave: 1 }), n(6), n(5)] },
        { notes: [n(3, { beats: 0.75, dotted: true }), n(5, { beats: 0.25 }), n(6, { beats: 2 }), n(5)] },
        { notes: [n(7), n(6), n(5), n(3)] },
        { notes: [n(2, { beats: 2 }), n(3, { beats: 2 })] },
        { notes: [n(4, { beats: 0.5 }), n(3, { beats: 0.5 }), n(2), n(1, { beats: 2 })] },
        { notes: [n(1), n(2), n(3, { beats: 2 })] },
        { notes: [n(5), n(3), n(2), n(1)] },
        { notes: [n(1, { beats: 4 })] },
      ],
    },
  ],
};

/** 简写构造：默认一拍、中音区 */
function n(
  degree: JianpuNote['degree'],
  extra: { beats?: number; octave?: number; dotted?: boolean } = {},
): JianpuNote {
  const note: JianpuNote = { degree, beats: extra.beats ?? 1 };
  if (extra.octave !== undefined) note.octave = extra.octave;
  if (extra.dotted) note.dotted = true;
  return note;
}
