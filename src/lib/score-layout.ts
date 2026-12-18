import type { JianpuNote, SongConfig } from './types';

/** 简谱排版度量，集中在一处方便调参 */
export interface LayoutMetrics {
  pagePadding: number;
  measureGap: number;
  barPadding: number;
  beatWidth: number;
  minNoteWidth: number;
  numberSize: number;
  rowHeight: number;
  labelHeight: number;
  maxMeasuresPerRow: number;
}

export const LAYOUT_METRICS: LayoutMetrics = {
  pagePadding: 14,
  measureGap: 6,
  barPadding: 8,
  beatWidth: 22,
  minNoteWidth: 20,
  numberSize: 24,
  rowHeight: 84,
  labelHeight: 24,
  maxMeasuresPerRow: 4,
};

export interface LayoutNote {
  id: string;
  degreeText: string;
  accidental: string | null;
  /** 数字中心 x */
  x: number;
  /** 数字基线 y */
  baselineY: number;
  width: number;
  /** 下加线数量（8 分音符 1 条，16 分音符 2 条） */
  underlines: number[];
  /** 上加点（高八度）坐标 */
  highDots: { x: number; y: number }[];
  /** 下加点（低八度）坐标 */
  lowDots: { x: number; y: number }[];
  /** 附点坐标 */
  dot: { x: number; y: number } | null;
  /** 延长线（"-"）坐标 */
  dashes: { x: number; y: number }[];
  /** 高亮/触摸命中框 */
  box: { x: number; y: number; width: number; height: number };
}

export interface LayoutMeasure {
  index: number;
  sectionId: string;
  sectionLabel: string;
  x: number;
  width: number;
  /** 小节号（1 基），显示在谱面上方 */
  barNumber: number;
  notes: LayoutNote[];
  /** 记谱区纵向范围，用于画小节线 */
  contentTop: number;
  contentBottom: number;
}

export interface LayoutRow {
  index: number;
  y: number;
  height: number;
  measures: LayoutMeasure[];
  /** 段落标签（仅在该行开启新段落时存在） */
  label: { text: string; x: number; y: number } | null;
}

export interface ScoreLayout {
  width: number;
  height: number;
  rows: LayoutRow[];
  /** measureIndex → rowIndex，用于自动滚动 */
  rowByMeasure: number[];
}

const ACCIDENTAL_TEXT: Record<string, string> = { '#': '♯', b: '♭' };

function noteUnderlines(note: JianpuNote): number {
  if (note.beats < 0.375) return 2;
  if (note.beats < 1) return 1;
  return 0;
}

function noteDashes(note: JianpuNote): number {
  return note.beats >= 2 ? Math.round(note.beats) - 1 : 0;
}

export function measureWidth(notes: JianpuNote[], metrics: LayoutMetrics = LAYOUT_METRICS): number {
  const slots = notes.reduce(
    (sum, note) => sum + Math.max(metrics.minNoteWidth, metrics.beatWidth * note.beats + 10),
    0,
  );
  return slots + metrics.barPadding * 2;
}

/**
 * 把歌曲谱面排成若干行：按容器宽度贪心换行，并限制每行最多 maxMeasuresPerRow 小节。
 * 纯函数，尺寸变化时重算即可，方便单测。
 */
export function layoutScore(
  song: SongConfig,
  containerWidth: number,
  metrics: LayoutMetrics = LAYOUT_METRICS,
): ScoreLayout {
  const width = Math.max(240, Math.round(containerWidth) || 360);

  type Pending = {
    index: number;
    sectionId: string;
    sectionLabel: string;
    sectionStartsHere: boolean;
    notes: JianpuNote[];
    width: number;
  };

  const pending: Pending[] = [];
  song.sections.forEach((section) => {
    section.measures.forEach((measure, indexInSection) => {
      pending.push({
        index: pending.length,
        sectionId: section.id,
        sectionLabel: section.label,
        sectionStartsHere: indexInSection === 0,
        notes: measure.notes,
        width: measureWidth(measure.notes, metrics),
      });
    });
  });

  const rows: LayoutRow[] = [];
  const rowByMeasure: number[] = new Array(pending.length).fill(0);

  let cursor = 0;
  let y = 4;
  while (cursor < pending.length) {
    const group: Pending[] = [];
    let used = 0;
    while (cursor < pending.length) {
      const item = pending[cursor];
      if (!item) break;
      if (group.length > 0) {
        const nextUsed = used + metrics.measureGap + item.width;
        if (
          group.length >= metrics.maxMeasuresPerRow ||
          metrics.pagePadding * 2 + nextUsed > width
        ) {
          break;
        }
        used = nextUsed;
      } else {
        used = item.width;
      }
      group.push(item);
      cursor += 1;
    }

    const hasLabel = group[0]?.sectionStartsHere ?? false;
    const rowIndex = rows.length;
    const contentTop = y + (hasLabel ? metrics.labelHeight : 0);
    const height = metrics.rowHeight + (hasLabel ? metrics.labelHeight : 0);

    let x = metrics.pagePadding;
    const measures: LayoutMeasure[] = group.map((item) => {
      const measureX = x;
      x += item.width + metrics.measureGap;
      rowByMeasure[item.index] = rowIndex;
      return {
        index: item.index,
        sectionId: item.sectionId,
        sectionLabel: item.sectionLabel,
        x: measureX,
        width: item.width,
        barNumber: item.index + 1,
        notes: layoutNotes(item.notes, item.index, measureX, contentTop, metrics),
        contentTop,
        contentBottom: contentTop + metrics.rowHeight - 24,
      };
    });

    rows.push({
      index: rowIndex,
      y,
      height,
      measures,
      label: hasLabel
        ? {
            text: group[0]?.sectionLabel ?? '',
            x: metrics.pagePadding,
            y: y + 15,
          }
        : null,
    });

    y += height;
  }

  return {
    width,
    height: Math.max(y + 4, metrics.rowHeight),
    rows,
    rowByMeasure,
  };
}

function layoutNotes(
  notes: JianpuNote[],
  measureIndex: number,
  measureX: number,
  contentTop: number,
  metrics: LayoutMetrics,
): LayoutNote[] {
  const baselineY = contentTop + 52;
  let cursor = measureX + metrics.barPadding;

  return notes.map((note, index) => {
    const slot = Math.max(metrics.minNoteWidth, metrics.beatWidth * note.beats + 10);
    const x = cursor + Math.min(16, slot / 2);
    cursor += slot;

    const underlines = noteUnderlines(note);
    const underlineYs: number[] = [];
    for (let i = 0; i < underlines; i += 1) {
      underlineYs.push(baselineY + 10 + i * 6);
    }
    const underlineBottom = underlineYs[underlineYs.length - 1] ?? baselineY + 6;

    const octave = note.octave ?? 0;
    const highDots: { x: number; y: number }[] = [];
    for (let i = 0; i < Math.max(0, octave); i += 1) {
      highDots.push({ x, y: baselineY - metrics.numberSize - 4 - i * 7 });
    }
    const lowDots: { x: number; y: number }[] = [];
    for (let i = 0; i < Math.max(0, -octave); i += 1) {
      lowDots.push({ x, y: underlineBottom + 9 + i * 7 });
    }

    const dashes: { x: number; y: number }[] = [];
    const dashCount = noteDashes(note);
    for (let i = 0; i < dashCount; i += 1) {
      dashes.push({ x: x + 24 + i * 24, y: baselineY - 9 });
    }

    return {
      id: `${measureIndex}-${index}`,
      degreeText: note.degree === 0 ? '0' : String(note.degree),
      accidental: note.accidental ? (ACCIDENTAL_TEXT[note.accidental] ?? null) : null,
      x,
      baselineY,
      width: slot,
      underlines: underlineYs,
      highDots,
      lowDots,
      dot: note.dotted ? { x: x + 11, y: baselineY - 2 } : null,
      dashes,
      box: {
        x: x - 17,
        y: baselineY - metrics.numberSize - 10,
        width: 34,
        height: metrics.numberSize + 26,
      },
    };
  });
}
