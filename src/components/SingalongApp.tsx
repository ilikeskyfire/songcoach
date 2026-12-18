'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { PLAYER_CONFIG } from '../config/player';
import { DualTrackEngine, type EngineSnapshot, type TrackId } from '../lib/audio-engine';
import { alignToLoop, createLoop, type LoopRange } from '../lib/loop';
import { layoutScore } from '../lib/score-layout';
import { buildTimeline, formatTime, measureAt, noteAt } from '../lib/timeline';
import type { SongConfig } from '../lib/types';
import { ControlPanel } from './ControlPanel';
import { ScoreView } from './ScoreView';
import { Transport } from './Transport';

const EMPTY_SNAPSHOT: EngineSnapshot = { time: 0, duration: 0, playing: false, ready: false };

export function SingalongApp({ song }: { song: SongConfig }) {
  const timeline = useMemo(() => buildTimeline(song), [song]);
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(EMPTY_SNAPSHOT);
  const [rate, setRate] = useState<number>(PLAYER_CONFIG.defaultSpeed);
  const [track, setTrack] = useState<TrackId>('guide');
  const [marks, setMarks] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [scoreWidth, setScoreWidth] = useState(0);

  const engineRef = useRef<DualTrackEngine | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // 引擎生命周期：只在歌曲变化时重建
  useEffect(() => {
    const engine = new DualTrackEngine({
      audio: song.audio,
      crossfadeMs: PLAYER_CONFIG.crossfadeMs,
      masterGain: PLAYER_CONFIG.masterGain,
      syncToleranceSec: PLAYER_CONFIG.syncToleranceSec,
    });
    engine.init();
    engineRef.current = engine;

    const fps = PLAYER_CONFIG.uiFps;
    const unsubscribe = engine.subscribe((next) => {
      setSnapshot((prev) => {
        const time = Math.round(next.time * fps) / fps;
        const same =
          prev.playing === next.playing &&
          prev.ready === next.ready &&
          prev.time === time &&
          Math.abs(prev.duration - next.duration) < 0.01;
        return same ? prev : { time, duration: next.duration, playing: next.playing, ready: next.ready };
      });
    });

    return () => {
      unsubscribe();
      engine.destroy();
      engineRef.current = null;
    };
  }, [song]);

  useEffect(() => {
    engineRef.current?.setRate(rate);
  }, [rate]);

  useEffect(() => {
    engineRef.current?.setActiveTrack(track);
  }, [track]);

  const { a, b } = marks;
  const loop: LoopRange | null = useMemo(
    () => (a !== null && b !== null ? createLoop(a, b, PLAYER_CONFIG.loopMinGapSec) : null),
    [a, b],
  );

  const loopNotice = useMemo(() => {
    if (a === null) return null;
    if (b === null) return `A 点 ${formatTime(a)} 已设，播放到终点后再点「设 B」`;
    return `A / B 距离太近（至少 ${PLAYER_CONFIG.loopMinGapSec}s），请重新打点`;
  }, [a, b]);

  useEffect(() => {
    engineRef.current?.setLoop(loopEnabled ? loop : null);
  }, [loop, loopEnabled]);

  const time = snapshot.time;
  const activeNote = useMemo(() => noteAt(timeline, time), [timeline, time]);
  const activeMeasure = useMemo(() => measureAt(timeline, time), [timeline, time]);

  // 谱面布局跟随容器宽度
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const update = () => setScoreWidth(element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(() => layoutScore(song, scoreWidth), [song, scoreWidth]);
  const activeRowIndex = activeMeasure ? layout.rowByMeasure[activeMeasure.index] ?? null : null;

  // 当前行自动滚动到可视区域中间
  useEffect(() => {
    if (activeRowIndex === null) return;
    const container = scrollRef.current;
    const row = layout.rows[activeRowIndex];
    if (!container || !row) return;
    const top = row.y + row.height / 2 - container.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [activeRowIndex, layout]);

  const handleTogglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.playing) {
      engine.pause();
      return;
    }
    setPlaybackError(null);
    const activeLoop = loopEnabled ? loop : null;
    if (activeLoop) engine.seek(alignToLoop(engine.currentTime, activeLoop));
    engine.play().catch(() => {
      setPlaybackError('浏览器阻止了播放，请再点一次播放按钮。');
    });
  }, [loop, loopEnabled]);

  const handleSeek = useCallback((next: number) => {
    engineRef.current?.seek(next);
  }, []);

  const handleSelectMeasure = useCallback(
    (index: number) => {
      const measure = timeline.measures[index];
      if (!measure) return;
      engineRef.current?.seek(measure.start);
    },
    [timeline],
  );

  const handleMarkA = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setMarks((prev) => ({ ...prev, a: engine.currentTime }));
  }, []);

  const handleMarkB = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setMarks((prev) => (prev.a === null ? prev : { ...prev, b: engine.currentTime }));
  }, []);

  const handleToggleLoop = useCallback(() => {
    const next = !loopEnabled;
    setLoopEnabled(next);
    const engine = engineRef.current;
    if (next && loop && engine) {
      const current = engine.currentTime;
      if (current < loop.a || current >= loop.b) engine.seek(loop.a);
    }
  }, [loop, loopEnabled]);

  const handlePracticeLoop = useCallback(() => {
    const hint = song.defaultLoop;
    if (!hint) return;
    const from = timeline.measures[hint.fromMeasure];
    const to = timeline.measures[hint.toMeasure];
    if (!from || !to) return;
    setMarks({ a: from.start, b: to.end });
    setLoopEnabled(true);
    engineRef.current?.seek(from.start);
  }, [song, timeline]);

  const handleClearLoop = useCallback(() => {
    setMarks({ a: null, b: null });
    setLoopEnabled(false);
  }, []);

  // 空格键播放/暂停
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return;
      event.preventDefault();
      handleTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay]);

  const positionText = useMemo(() => {
    if (!snapshot.ready) return '加载中…';
    if (!activeMeasure) return time < timeline.leadIn ? '预备拍' : '间奏';
    const beat = Math.min(
      song.timing.beatsPerBar,
      Math.floor((time - activeMeasure.start) / timeline.beatDuration) + 1,
    );
    return `第 ${activeMeasure.index + 1} 小节 · ${activeMeasure.sectionLabel} · 第 ${beat} 拍`;
  }, [activeMeasure, snapshot.ready, song.timing.beatsPerBar, time, timeline]);

  const duration = snapshot.duration || timeline.duration;

  return (
    <div className="app">
      <header className="hero">
        <div className="badges">
          {song.scoreStatus === 'demo' ? <span className="badge badge--demo">DEMO 谱面</span> : null}
          <span className="badge">{song.key} 调</span>
          <span className="badge">{song.timing.bpm} BPM</span>
          <span className="badge">{song.timing.beatsPerBar}/4</span>
        </div>
        <h1 className="hero-title">{song.title}</h1>
        <p className="hero-artist">{song.artist}</p>
        <p className="hero-note">{song.scoreNote}</p>
      </header>

      <section className="card score-card" aria-label="简谱">
        <div className="score-head">
          <span className="score-title">简谱</span>
          <span className="score-position" aria-live="polite">
            {positionText}
          </span>
        </div>
        <div className="score-scroll" ref={scrollRef}>
          <ScoreView
            layout={layout}
            activeNoteId={activeNote?.id ?? null}
            activeMeasureIndex={activeMeasure?.index ?? null}
            activeRowIndex={activeRowIndex}
            onSelectMeasure={handleSelectMeasure}
          />
        </div>
        <p className="score-tip">点击任意小节可跳转；播放时当前音符与所在小节会高亮</p>
      </section>

      <ControlPanel
        song={song}
        rate={rate}
        rates={PLAYER_CONFIG.speedPresets}
        track={track}
        marks={marks}
        loop={loop}
        loopEnabled={loopEnabled}
        loopNotice={loopNotice}
        onRateChange={setRate}
        onTrackChange={setTrack}
        onMarkA={handleMarkA}
        onMarkB={handleMarkB}
        onToggleLoop={handleToggleLoop}
        onPracticeLoop={handlePracticeLoop}
        onClearLoop={handleClearLoop}
      />

      {playbackError ? (
        <p className="error-note" role="alert">
          {playbackError}
        </p>
      ) : null}

      <Transport
        time={time}
        duration={duration}
        playing={snapshot.playing}
        loop={loopEnabled ? loop : null}
        onSeek={handleSeek}
        onTogglePlay={handleTogglePlay}
      />
    </div>
  );
}
