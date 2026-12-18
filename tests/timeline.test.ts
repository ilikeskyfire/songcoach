import assert from 'node:assert/strict';
import { test } from 'node:test';

import { zhiDuiNiYouGanJue as song } from '../src/data/songs/zhi-dui-ni-you-gan-jue';
import { buildTimeline, formatTime, measureAt, noteAt } from '../src/lib/timeline';

const timeline = buildTimeline(song);
const beat = 60 / song.timing.bpm;

test('时间轴由 bpm / 拍号 / 预备拍推导，逐小节累加', () => {
  const totalMeasures = song.sections.reduce((sum, section) => sum + section.measures.length, 0);
  assert.equal(timeline.measures.length, totalMeasures);
  assert.equal(timeline.beatDuration, beat);
  assert.equal(timeline.leadIn, song.timing.leadInBeats * beat);

  // 第 1 小节从预备拍结束处开始
  assert.ok(Math.abs((timeline.measures[0]?.start ?? -1) - timeline.leadIn) < 1e-9);

  // 小节首尾相接
  for (let i = 1; i < timeline.measures.length; i += 1) {
    const prev = timeline.measures[i - 1];
    const current = timeline.measures[i];
    assert.ok(prev && current);
    assert.ok(Math.abs(prev.end - current.start) < 1e-9, `第 ${i} 小节与上一小节没有对齐`);
    assert.ok(Math.abs(prev.end - prev.start - song.timing.beatsPerBar * beat) < 1e-9);
  }

  // 音符首尾相接，且都落在所属小节内
  timeline.notes.forEach((note, index) => {
    const measure = timeline.measures[note.measureIndex];
    assert.ok(measure);
    assert.ok(note.start >= measure.start - 1e-9 && note.end <= measure.end + 1e-9);
    if (index > 0) {
      const prev = timeline.notes[index - 1];
      assert.ok(prev);
      assert.ok(Math.abs(prev.end - note.start) < 1e-9);
    }
  });

  const last = timeline.measures[timeline.measures.length - 1];
  assert.ok(last);
  assert.ok(Math.abs(timeline.duration - last.end) < 1e-9);
});

test('noteAt 落在正确音符上，预备拍与结尾返回 null', () => {
  assert.equal(noteAt(timeline, 0), null);
  assert.equal(noteAt(timeline, timeline.leadIn - 0.01), null);
  assert.equal(noteAt(timeline, timeline.duration + 0.1), null);

  const first = timeline.notes[0];
  assert.ok(first);
  assert.equal(noteAt(timeline, timeline.leadIn)?.id, first.id);
  assert.equal(noteAt(timeline, first.end + 0.001)?.id, timeline.notes[1]?.id ?? null);
  // 音符边界属于后一个音
  assert.equal(noteAt(timeline, first.end)?.id, timeline.notes[1]?.id ?? null);

  // 每个音的中点都命中自己
  timeline.notes.forEach((note) => {
    const middle = (note.start + note.end) / 2;
    assert.equal(noteAt(timeline, middle)?.id, note.id);
  });
});

test('measureAt 在边界处切换到下一小节', () => {
  const first = timeline.measures[0];
  const second = timeline.measures[1];
  assert.ok(first && second);
  assert.equal(measureAt(timeline, first.start)?.index, 0);
  assert.equal(measureAt(timeline, first.end)?.index, 1);
  assert.equal(measureAt(timeline, first.start - 0.01), null);
  assert.equal(measureAt(timeline, timeline.duration + 1), null);
});

test('formatTime 输出分:秒', () => {
  assert.equal(formatTime(0), '0:00.0');
  assert.equal(formatTime(9.44), '0:09.4');
  assert.equal(formatTime(75.5), '1:15.5');
  assert.equal(formatTime(Number.NaN), '0:00.0');
});
