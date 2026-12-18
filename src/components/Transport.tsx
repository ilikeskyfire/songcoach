'use client';

import { useCallback, useRef, useState } from 'react';

import type { LoopRange } from '../lib/loop';
import { formatTime } from '../lib/timeline';

interface TransportProps {
  time: number;
  duration: number;
  playing: boolean;
  loop: LoopRange | null;
  onSeek: (time: number) => void;
  onTogglePlay: () => void;
}

export function Transport({ time, duration, playing, loop, onSeek, onTogglePlay }: TransportProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || duration <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      onSeek(ratio * duration);
    },
    [duration, onSeek],
  );

  const progress = duration > 0 ? Math.min(1, Math.max(0, time / duration)) : 0;
  const loopLeft = loop && duration > 0 ? (loop.a / duration) * 100 : 0;
  const loopWidth = loop && duration > 0 ? ((loop.b - loop.a) / duration) * 100 : 0;

  return (
    <div className="transport" role="group" aria-label="播放控制">
      <div className="transport-inner">
        <button
          type="button"
          className="play-button"
          onClick={onTogglePlay}
          aria-label={playing ? '暂停' : '播放'}
          aria-pressed={playing}
        >
          {playing ? (
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1.4" fill="currentColor" />
              <rect x="14" y="5" width="4" height="14" rx="1.4" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
              <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
            </svg>
          )}
        </button>

        <div className="transport-body">
          <div className="transport-meta">
            <span className="time-current">{formatTime(time)}</span>
            <span className="time-total">{duration > 0 ? formatTime(duration) : '--:--'}</span>
          </div>
          <div
            ref={trackRef}
            className={dragging ? 'scrubber is-dragging' : 'scrubber'}
            role="slider"
            tabIndex={0}
            aria-label="播放进度"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(time)}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(true);
              seekFromClientX(event.clientX);
            }}
            onPointerMove={(event) => {
              if (dragging) seekFromClientX(event.clientX);
            }}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') onSeek(Math.min(duration, time + 1));
              if (event.key === 'ArrowLeft') onSeek(Math.max(0, time - 1));
            }}
          >
            <div className="scrubber-rail" />
            <div className="scrubber-fill" style={{ width: `${progress * 100}%` }} />
            {loop ? (
              <div
                className="scrubber-loop"
                style={{ left: `${loopLeft}%`, width: `${loopWidth}%` }}
                aria-hidden="true"
              />
            ) : null}
            <div className="scrubber-thumb" style={{ left: `${progress * 100}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}
