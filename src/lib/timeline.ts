import type { JianpuNote, SongConfig } from './types';

export interface TimedNote {
  id: string;
  measureIndex: number;
  indexInMeasure: number;
  sectionId: string;
  sectionLabel: string;
  /** 绝对时间（媒体时间，秒），已包含 leadIn */
  start: number;
  end: number;
  beats: number;
  /** 该音在小节内的起始拍（0 基） */
  beatInBar: number;
  note: JianpuNote;
}

export interface TimedMeasure {
  index: number;
  sectionId: string;
  sectionLabel: string;
  indexInSection: number;
  start: number;
  end: number;
  noteIds: string[];
}

export interface SongTimeline {
  notes: TimedNote[];
  measures: TimedMeasure[];
  bpm: number;
  beatsPerBar: number;
  beatDuration: number;
  leadIn: number;
  duration: number;
}

const EPSILON = 1e-6;

/**
 * 由歌曲配置推导出「音频时间 ↔ 音符/小节」的映射。
 * 谱面时间完全由 bpm、拍号、leadIn 推出，变速播放时媒体时间不变，
 * 因此高亮无需跟随速度档位重新计算。
 */
export function buildTimeline(song: SongConfig): SongTimeline {
  const { bpm, beatsPerBar, leadInBeats } = song.timing;
  if (!(bpm > 0)) throw new Error(`[song:${song.id}] bpm 必须大于 0`);
  if (!(beatsPerBar > 0)) throw new Error(`[song:${song.id}] beatsPerBar 必须大于 0`);

  const beatDuration = 60 / bpm;
  const leadIn = leadInBeats * beatDuration;

  const notes: TimedNote[] = [];
  const measures: TimedMeasure[] = [];
  let measureIndex = 0;
  let cursorBeat = 0;

  song.sections.forEach((section) => {
    section.measures.forEach((measure, indexInSection) => {
      const measureBeats = measure.notes.reduce((sum, note) => sum + note.beats, 0);
      if (Math.abs(measureBeats - beatsPerBar) > EPSILON) {
        throw new Error(
          `[song:${song.id}] 第 ${measureIndex + 1} 小节共 ${measureBeats} 拍，与 beatsPerBar=${beatsPerBar} 不一致`,
        );
      }

      const start = leadIn + cursorBeat * beatDuration;
      const noteIds: string[] = [];
      let beatInBar = 0;

      measure.notes.forEach((note, indexInMeasure) => {
        const id = `${measureIndex}-${indexInMeasure}`;
        const noteStart = start + beatInBar * beatDuration;
        notes.push({
          id,
          measureIndex,
          indexInMeasure,
          sectionId: section.id,
          sectionLabel: section.label,
          start: noteStart,
          end: noteStart + note.beats * beatDuration,
          beats: note.beats,
          beatInBar,
          note,
        });
        noteIds.push(id);
        beatInBar += note.beats;
      });

      measures.push({
        index: measureIndex,
        sectionId: section.id,
        sectionLabel: section.label,
        indexInSection,
        start,
        end: start + measureBeats * beatDuration,
        noteIds,
      });

      cursorBeat += measureBeats;
      measureIndex += 1;
    });
  });

  return {
    notes,
    measures,
    bpm,
    beatsPerBar,
    beatDuration,
    leadIn,
    duration: leadIn + cursorBeat * beatDuration,
  };
}

/** 找到某个时间点正在发声的音符；预备拍或尾奏返回 null */
export function noteAt(timeline: SongTimeline, time: number): TimedNote | null {
  const { notes } = timeline;
  if (notes.length === 0) return null;
  const first = notes[0];
  const last = notes[notes.length - 1];
  if (!first || !last) return null;
  if (time < first.start || time >= last.end) return null;

  let low = 0;
  let high = notes.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const note = notes[mid];
    if (!note) break;
    if (time < note.start) {
      high = mid - 1;
    } else if (time >= note.end) {
      low = mid + 1;
    } else {
      return note;
    }
  }
  return null;
}

/** 找到某个时间点所在的小节 */
export function measureAt(timeline: SongTimeline, time: number): TimedMeasure | null {
  const { measures } = timeline;
  if (measures.length === 0) return null;
  const first = measures[0];
  const last = measures[measures.length - 1];
  if (!first || !last) return null;
  if (time < first.start || time >= last.end) return null;

  let low = 0;
  let high = measures.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const measure = measures[mid];
    if (!measure) break;
    if (time < measure.start) {
      high = mid - 1;
    } else if (time >= measure.end) {
      low = mid + 1;
    } else {
      return measure;
    }
  }
  return null;
}

export function measureStart(timeline: SongTimeline, measureIndex: number): number {
  const measure = timeline.measures[measureIndex];
  if (!measure) throw new Error(`小节序号越界: ${measureIndex}`);
  return measure.start;
}

/** 格式化媒体时间，如 83.4s → "1:23.4" */
export function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}
