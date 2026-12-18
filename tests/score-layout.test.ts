import assert from 'node:assert/strict';
import { test } from 'node:test';

import { zhiDuiNiYouGanJue as song } from '../src/data/songs/zhi-dui-ni-you-gan-jue';
import { LAYOUT_METRICS, layoutScore } from '../src/lib/score-layout';
import { buildTimeline } from '../src/lib/timeline';

const timeline = buildTimeline(song);

function measureCount(): number {
  return song.sections.reduce((sum, section) => sum + section.measures.length, 0);
}

test('布局覆盖全部小节，行内小节不重叠且不出界', () => {
  [320, 390, 640, 900].forEach((width) => {
    const layout = layoutScore(song, width);
    const measures = layout.rows.flatMap((row) => row.measures);
    assert.equal(measures.length, measureCount());
    assert.equal(layout.rowByMeasure.length, measureCount());

    layout.rows.forEach((row) => {
      assert.ok(row.measures.length > 0);
      assert.ok(row.measures.length <= LAYOUT_METRICS.maxMeasuresPerRow);
      row.measures.forEach((measure, index) => {
        assert.ok(measure.x >= 0);
        assert.ok(measure.x + measure.width <= layout.width + 0.5, `小节超出画布宽度: ${width}`);
        if (index > 0) {
          const prev = row.measures[index - 1];
          assert.ok(prev);
          assert.ok(measure.x >= prev.x + prev.width - 0.5, '小节之间重叠');
        }
        assert.equal(layout.rowByMeasure[measure.index], row.index);
      });
    });

    // 行与行之间不重叠，总高度能容纳最后一行
    layout.rows.forEach((row, index) => {
      if (index === 0) return;
      const prev = layout.rows[index - 1];
      assert.ok(prev);
      assert.ok(row.y >= prev.y + prev.height - 0.5);
    });
    const lastRow = layout.rows[layout.rows.length - 1];
    assert.ok(lastRow);
    assert.ok(layout.height >= lastRow.y + lastRow.height);
  });
});

test('窄屏会换更多行，宽屏每行不超过上限', () => {
  const narrow = layoutScore(song, 330);
  const wide = layoutScore(song, 900);
  assert.ok(narrow.rows.length > wide.rows.length);
  wide.rows.forEach((row) => {
    assert.ok(row.measures.length <= LAYOUT_METRICS.maxMeasuresPerRow);
  });
});

test('音符 id 与时间轴一致，且落在所属小节内', () => {
  const layout = layoutScore(song, 390);
  const noteIds = layout.rows
    .flatMap((row) => row.measures)
    .flatMap((measure) => measure.notes.map((note) => note.id));
  assert.deepEqual(noteIds, timeline.notes.map((note) => note.id));

  layout.rows.forEach((row) => {
    row.measures.forEach((measure) => {
      measure.notes.forEach((note) => {
        assert.ok(note.x >= measure.x);
        assert.ok(note.x <= measure.x + measure.width);
        assert.ok(note.box.y < note.baselineY);
      });
    });
  });
});

test('时值决定下加线、延长线与附点', () => {
  const layout = layoutScore(song, 900);
  const notes = layout.rows.flatMap((row) => row.measures).flatMap((measure) => measure.notes);
  const byId = new Map(notes.map((note) => [note.id, note]));

  const quarter = byId.get('0-0');
  assert.ok(quarter);
  assert.equal(quarter.underlines.length, 0);
  assert.equal(quarter.dashes.length, 0);

  const eighth = byId.get('6-0');
  assert.ok(eighth);
  assert.equal(eighth.underlines.length, 1);

  const sixteenth = byId.get('9-1');
  assert.ok(sixteenth);
  assert.equal(sixteenth.underlines.length, 2);

  const dotted = byId.get('9-0');
  assert.ok(dotted);
  assert.ok(dotted.dot);

  const long = byId.get('15-0');
  assert.ok(long);
  assert.equal(long.dashes.length, 3);

  const half = byId.get('1-2');
  assert.ok(half);
  assert.equal(half.dashes.length, 1);
});

test('八度点按 octave 生成', () => {
  const layout = layoutScore(song, 900);
  const notes = layout.rows.flatMap((row) => row.measures).flatMap((measure) => measure.notes);
  const byId = new Map(notes.map((note) => [note.id, note]));

  assert.equal(byId.get('0-0')?.highDots.length, 0);
  assert.equal(byId.get('0-0')?.lowDots.length, 0);
  assert.equal(byId.get('8-0')?.highDots.length, 1);
  const low = byId.get('3-0');
  assert.ok(low);
  assert.equal(low.lowDots.length, 1);
  assert.ok(low.lowDots[0] && low.lowDots[0].y > low.baselineY);
});
