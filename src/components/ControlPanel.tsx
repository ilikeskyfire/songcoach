'use client';

import type { LoopRange } from '../lib/loop';
import { formatTime } from '../lib/timeline';
import type { SongConfig } from '../lib/types';
import type { TrackId } from '../lib/audio-engine';

interface ControlPanelProps {
  song: SongConfig;
  rate: number;
  rates: readonly number[];
  track: TrackId;
  marks: { a: number | null; b: number | null };
  loop: LoopRange | null;
  loopEnabled: boolean;
  loopNotice: string | null;
  onRateChange: (rate: number) => void;
  onTrackChange: (track: TrackId) => void;
  onMarkA: () => void;
  onMarkB: () => void;
  onToggleLoop: () => void;
  onPracticeLoop: () => void;
  onClearLoop: () => void;
}

function formatRate(rate: number): string {
  return rate === 1 ? '1.0x' : `${rate}x`;
}

export function ControlPanel({
  song,
  rate,
  rates,
  track,
  marks,
  loop,
  loopEnabled,
  loopNotice,
  onRateChange,
  onTrackChange,
  onMarkA,
  onMarkB,
  onToggleLoop,
  onPracticeLoop,
  onClearLoop,
}: ControlPanelProps) {
  const wallClock = loop ? loop.b - loop.a : 0;

  return (
    <section className="card controls" aria-label="播放设置">
      <div className="control-group">
        <div className="control-head">
          <span className="control-title">速度</span>
          <span className="control-hint">变速不变调</span>
        </div>
        <div className="segmented" role="group" aria-label="播放速度">
          {rates.map((preset) => (
            <button
              key={preset}
              type="button"
              className={preset === rate ? 'seg is-active' : 'seg'}
              aria-pressed={preset === rate}
              onClick={() => onRateChange(preset)}
            >
              {formatRate(preset)}
            </button>
          ))}
        </div>
      </div>

      <div className="control-group">
        <div className="control-head">
          <span className="control-title">音轨</span>
          <span className="control-hint">
            {track === 'guide' ? song.audio.guide.label : song.audio.accompaniment.label}
          </span>
        </div>
        <div className="segmented segmented--two" role="group" aria-label="音轨切换">
          <button
            type="button"
            className={track === 'guide' ? 'seg is-active' : 'seg'}
            aria-pressed={track === 'guide'}
            onClick={() => onTrackChange('guide')}
          >
            原唱
          </button>
          <button
            type="button"
            className={track === 'accompaniment' ? 'seg is-active' : 'seg'}
            aria-pressed={track === 'accompaniment'}
            onClick={() => onTrackChange('accompaniment')}
          >
            伴奏
          </button>
        </div>
      </div>

      <div className="control-group control-group--loop">
        <div className="control-head">
          <span className="control-title">A-B 循环</span>
          <span className={loopEnabled && loop ? 'control-hint is-on' : 'control-hint'}>
            {loopEnabled && loop ? '循环中' : '未开启'}
          </span>
        </div>
        <div className="button-row">
          <button type="button" className="chip" onClick={onMarkA}>
            设 A
          </button>
          <button type="button" className="chip" onClick={onMarkB} disabled={marks.a === null}>
            设 B
          </button>
          <button
            type="button"
            className={loopEnabled ? 'chip chip--toggle is-on' : 'chip chip--toggle'}
            onClick={onToggleLoop}
            disabled={!loop}
            aria-pressed={loopEnabled}
          >
            {loopEnabled ? '关闭循环' : '开启循环'}
          </button>
        </div>
        <div className="button-row button-row--secondary">
          <button type="button" className="chip chip--ghost" onClick={onPracticeLoop}>
            练这一段
          </button>
          <button type="button" className="chip chip--ghost" onClick={onClearLoop}>
            清除
          </button>
        </div>
        <p className="loop-meta">
          {loop ? (
            <>
              A {formatTime(loop.a)} · B {formatTime(loop.b)} · 片段 {wallClock.toFixed(1)}s
              {rate !== 1 ? `（${formatRate(rate)} 下需 ${(wallClock / rate).toFixed(1)}s）` : ''}
            </>
          ) : (
            loopNotice ?? '播放到想反复练的位置，点「设 A」再点「设 B」'
          )}
        </p>
      </div>
    </section>
  );
}
