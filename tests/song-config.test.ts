import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { PLAYER_CONFIG } from '../src/config/player';
import { getDefaultSong, songCatalog } from '../src/data/songs';
import { buildTimeline } from '../src/lib/timeline';

const song = getDefaultSong();

test('曲库里至少有一首歌，默认曲目可取到', () => {
  assert.ok(songCatalog.length >= 1);
  assert.equal(song.id, 'zhi-dui-ni-you-gan-jue');
  assert.ok(song.sections.length > 0);
});

test('每小节拍数与 beatsPerBar 一致（buildTimeline 会校验）', () => {
  const timeline = buildTimeline(song);
  assert.ok(timeline.notes.length > 0);
  assert.ok(timeline.duration > 0);
});

test('demo 谱面必须显式标注，避免被误认为原曲', () => {
  assert.equal(song.scoreStatus, 'demo');
  assert.match(song.scoreNote, /DEMO/);
});

test('音频资源存在于 public 目录', () => {
  [song.audio.guide.src, song.audio.accompaniment.src].forEach((src) => {
    const filePath = path.resolve(process.cwd(), 'public', src.replace(/^\//, ''));
    assert.ok(existsSync(filePath), `缺少音频文件: ${src}`);
  });
});

test('变速档位覆盖产品要求的 0.5 / 0.75 / 0.9 / 1.0', () => {
  assert.deepEqual([...PLAYER_CONFIG.speedPresets], [0.5, 0.75, 0.9, 1]);
  assert.ok(PLAYER_CONFIG.speedPresets.includes(PLAYER_CONFIG.defaultSpeed));
});

test('默认循环片段落在曲目范围内，且 demoChords 小节数匹配', () => {
  const timeline = buildTimeline(song);
  const hint = song.defaultLoop;
  assert.ok(hint);
  const from = timeline.measures[hint.fromMeasure];
  const to = timeline.measures[hint.toMeasure];
  assert.ok(from && to);
  assert.ok(to.end > from.start);
  assert.equal(song.demoChords?.length, timeline.measures.length);
});
