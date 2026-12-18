import { shouldWrap, type LoopRange } from './loop';
import type { SongAudio } from './types';

export type TrackId = 'guide' | 'accompaniment';

export interface AudioEngineOptions {
  audio: SongAudio;
  /** 双轨 gain 交叉时长（毫秒） */
  crossfadeMs: number;
  masterGain: number;
  /** 两轨允许的最大偏差（秒），超出即重新对齐 */
  syncToleranceSec: number;
}

export interface EngineSnapshot {
  time: number;
  duration: number;
  playing: boolean;
  /** 两轨是否已经同步就绪（元数据加载完成） */
  ready: boolean;
}

const TRACK_IDS: TrackId[] = ['guide', 'accompaniment'];

type MaybeLegacyAudioElement = HTMLAudioElement & {
  webkitPreservesPitch?: boolean;
  mozPreservesPitch?: boolean;
};

/**
 * 双路音频引擎：
 * - 两条 track 各自一个 <audio>，同时播放、始终 seek 到同一时间点；
 * - 通过 Web Audio 的 GainNode 做交叉淡入淡出，实现原唱/伴奏无缝切换；
 * - 变速使用 HTMLMediaElement 的 playbackRate + preservesPitch（浏览器原生变速不变调），
 *   媒体时间因此不随速度变化，谱面高亮和 A-B 循环点无需换算。
 */
export class DualTrackEngine {
  private readonly options: AudioEngineOptions;
  private elements: Record<TrackId, HTMLAudioElement> | null = null;
  private context: AudioContext | null = null;
  private gains: Partial<Record<TrackId, GainNode>> = {};

  private activeTrack: TrackId = 'guide';
  private loop: LoopRange | null = null;
  private rate = 1;
  private isPlaying = false;
  private rafId = 0;
  private disposed = false;
  private listeners = new Set<(snapshot: EngineSnapshot) => void>();

  constructor(options: AudioEngineOptions) {
    this.options = options;
  }

  get playing(): boolean {
    return this.isPlaying;
  }

  get duration(): number {
    const value = this.elements?.guide.duration;
    return value !== undefined && Number.isFinite(value) ? value : 0;
  }

  get currentTime(): number {
    return this.elements?.guide.currentTime ?? 0;
  }

  /** 创建 <audio> 元素（仅客户端调用，页面卸载时 destroy） */
  init(): void {
    if (this.elements || typeof window === 'undefined') return;

    const create = (src: string): HTMLAudioElement => {
      const element = new Audio();
      element.src = src;
      element.preload = 'auto';
      element.setAttribute('playsinline', '');
      element.addEventListener('loadedmetadata', this.handleLoadedMetadata);
      element.addEventListener('timeupdate', this.handleTimeUpdate);
      element.addEventListener('ended', this.handleEnded);
      element.addEventListener('error', this.handleError);
      return element;
    };

    this.elements = {
      guide: create(this.options.audio.guide.src),
      accompaniment: create(this.options.audio.accompaniment.src),
    };
    TRACK_IDS.forEach((id) => this.applyRate(this.elements?.[id]));
  }

  /** 在用户手势中解锁 AudioContext（移动端自动播放策略） */
  async unlock(): Promise<void> {
    this.init();
    this.ensureGraph();
    if (this.context && this.context.state !== 'running') {
      await this.context.resume().catch(() => undefined);
    }
  }

  async play(): Promise<void> {
    if (this.disposed) return;
    await this.unlock();
    const elements = this.elements;
    if (!elements) return;

    this.seekInternal(this.currentTime);
    this.applyRate(elements.guide);
    this.applyRate(elements.accompaniment);

    try {
      await Promise.all([elements.guide.play(), elements.accompaniment.play()]);
    } catch (error) {
      this.pause();
      throw error;
    }

    this.isPlaying = true;
    this.startTicker();
    this.emit();
  }

  pause(): void {
    this.isPlaying = false;
    this.stopTicker();
    if (this.elements) {
      TRACK_IDS.forEach((id) => this.elements?.[id].pause());
    }
    this.emit();
  }

  seek(time: number): void {
    this.seekInternal(time);
    this.emit();
  }

  setRate(rate: number): void {
    if (!(rate > 0)) return;
    this.rate = rate;
    if (this.elements) {
      TRACK_IDS.forEach((id) => this.applyRate(this.elements?.[id]));
    }
    this.emit();
  }

  /** 切换原唱/伴奏：只改 gain，不打断播放，切换点听起来是无缝的 */
  setActiveTrack(track: TrackId): void {
    this.activeTrack = track;
    this.rampGains();
  }

  setLoop(loop: LoopRange | null): void {
    this.loop = loop;
  }

  subscribe(listener: (snapshot: EngineSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  destroy(): void {
    this.disposed = true;
    this.pause();
    this.listeners.clear();
    if (this.elements) {
      TRACK_IDS.forEach((id) => {
        const element = this.elements?.[id];
        if (!element) return;
        element.removeEventListener('loadedmetadata', this.handleLoadedMetadata);
        element.removeEventListener('timeupdate', this.handleTimeUpdate);
        element.removeEventListener('ended', this.handleEnded);
        element.removeEventListener('error', this.handleError);
        element.pause();
        element.removeAttribute('src');
        element.load();
      });
    }
    this.elements = null;
    this.gains = {};
    const context = this.context;
    this.context = null;
    void context?.close().catch(() => undefined);
  }

  private ensureGraph(): void {
    if (this.context || typeof window === 'undefined') return;
    this.init();
    const elements = this.elements;
    if (!elements) return;

    const AudioContextCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;

    const context = new AudioContextCtor({ latencyHint: 'interactive' });
    const master = context.createGain();
    master.gain.value = Math.min(Math.max(this.options.masterGain, 0), 1);
    master.connect(context.destination);

    TRACK_IDS.forEach((id) => {
      const source = context.createMediaElementSource(elements[id]);
      const gain = context.createGain();
      gain.gain.value = id === this.activeTrack ? 1 : 0;
      source.connect(gain);
      gain.connect(master);
      this.gains[id] = gain;
    });

    this.context = context;
  }

  private rampGains(): void {
    const context = this.context;
    if (!context) return;
    const now = context.currentTime;
    const seconds = Math.max(0.01, this.options.crossfadeMs / 1000);
    TRACK_IDS.forEach((id) => {
      const gain = this.gains[id];
      if (!gain) return;
      const target = id === this.activeTrack ? 1 : 0;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(target, now + seconds);
    });
  }

  private applyRate(element: HTMLAudioElement | undefined): void {
    if (!element) return;
    const media = element as MaybeLegacyAudioElement;
    media.playbackRate = this.rate;
    media.defaultPlaybackRate = this.rate;
    // 保持音高不变；不同浏览器属性名不同，逐个尝试
    try {
      media.preservesPitch = true;
      media.webkitPreservesPitch = true;
      media.mozPreservesPitch = true;
    } catch {
      // 老浏览器不支持时退化为普通变速（会变调）
    }
  }

  private seekInternal(time: number): void {
    const duration = this.duration;
    const max = duration > 0 ? Math.max(0, duration - 0.02) : Number.POSITIVE_INFINITY;
    const target = Math.min(Math.max(0, time), max);
    if (!Number.isFinite(target)) return;
    if (!this.elements) return;
    TRACK_IDS.forEach((id) => {
      const element = this.elements?.[id];
      if (!element) return;
      try {
        element.currentTime = target;
      } catch {
        // 元数据未就绪时忽略，loadedmetadata 后会再对齐
      }
    });
  }

  private startTicker(): void {
    if (this.rafId || typeof window === 'undefined') return;
    const tick = () => {
      if (this.disposed || !this.isPlaying) {
        this.rafId = 0;
        return;
      }
      this.rafId = window.requestAnimationFrame(tick);

      const guide = this.elements?.guide;
      const accompaniment = this.elements?.accompaniment;
      if (!guide || !accompaniment) return;

      if (Math.abs(accompaniment.currentTime - guide.currentTime) > this.options.syncToleranceSec) {
        try {
          accompaniment.currentTime = guide.currentTime;
        } catch {
          // 忽略：下一帧继续校正
        }
      }

      if (this.loop && shouldWrap(guide.currentTime, this.loop)) {
        this.seekInternal(this.loop.a);
        this.emit();
        return;
      }

      this.emit();
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopTicker(): void {
    if (this.rafId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
    }
    this.rafId = 0;
  }

  private snapshot(): EngineSnapshot {
    return {
      time: this.currentTime,
      duration: this.duration,
      playing: this.isPlaying,
      ready: !!this.elements && Number.isFinite(this.elements.guide.duration),
    };
  }

  private emit(): void {
    if (this.disposed) return;
    const snapshot = this.snapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private handleLoadedMetadata = (): void => {
    TRACK_IDS.forEach((id) => this.applyRate(this.elements?.[id]));
    this.seekInternal(this.currentTime);
    this.emit();
  };

  private handleTimeUpdate = (): void => {
    if (!this.isPlaying || !this.loop) return;
    const guide = this.elements?.guide;
    if (guide && shouldWrap(guide.currentTime, this.loop)) {
      this.seekInternal(this.loop.a);
    }
  };

  private handleEnded = (): void => {
    this.isPlaying = false;
    this.stopTicker();
    this.emit();
  };

  private handleError = (): void => {
    this.isPlaying = false;
    this.stopTicker();
    this.emit();
  };
}
