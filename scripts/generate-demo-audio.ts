/**
 * 本地合成 demo 音轨（不依赖外网、不使用任何版权音源）。
 *
 * 输入：src/data/songs/<song>.ts 的简谱与 demoChords
 * 输出：public/audio/demo/<song>-guide.mp3        原唱轨（伴奏 + 引导旋律）
 *       public/audio/demo/<song>-accompaniment.mp3 伴奏轨（仅伴奏）
 *
 * 两条轨道共用同一份伴奏素材，逐样本一致，因此播放时用 gain 线性交叉即可无缝切换。
 * 用法：pnpm demo:audio（需要 ffmpeg，用于把合成的 WAV 编码成 mp3）
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { zhiDuiNiYouGanJue as song } from '../src/data/songs/zhi-dui-ni-you-gan-jue';
import { buildTimeline } from '../src/lib/timeline';

const SAMPLE_RATE = 44100;
const TAIL_SECONDS = 1.6;
const PEAK = 0.9;

const OUT_DIR = path.resolve(process.cwd(), 'public/audio/demo');
const TMP_DIR = path.resolve(process.cwd(), '.tmp-audio');

const DEGREE_SEMITONES: Record<number, number> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 };
const C4 = 261.6255653005986;
const BEAT_SECONDS = 60 / song.timing.bpm;

function noteFreq(degree: number, octave = 0): number {
  const semitones = DEGREE_SEMITONES[degree];
  if (semitones === undefined) return 0;
  return C4 * Math.pow(2, semitones / 12) * Math.pow(2, octave);
}

interface ToneOptions {
  attack?: number;
  release?: number;
  harmonics?: [number, number][];
  vibrato?: number;
}

/** 叠加一个带包络的合成音 */
function tone(
  buffer: Float32Array,
  startSec: number,
  durationSec: number,
  freq: number,
  gain: number,
  options: ToneOptions = {},
): void {
  if (freq <= 0 || durationSec <= 0) return;
  const start = Math.round(startSec * SAMPLE_RATE);
  const length = Math.round(durationSec * SAMPLE_RATE);
  const attack = options.attack ?? 0.02;
  const release = Math.min(options.release ?? 0.08, durationSec);
  const harmonics = options.harmonics ?? [[1, 1]];
  const vibrato = options.vibrato ?? 0;

  for (let i = 0; i < length; i += 1) {
    const index = start + i;
    if (index < 0) continue;
    if (index >= buffer.length) break;
    const t = i / SAMPLE_RATE;
    const remaining = durationSec - t;

    let env = Math.min(1, t / attack);
    if (remaining < release) env *= Math.max(0, remaining / release);

    const vib = vibrato > 0 ? 1 + vibrato * Math.sin(2 * Math.PI * 5 * t) : 1;
    let sample = 0;
    for (const [multiple, amplitude] of harmonics) {
      sample += Math.sin(2 * Math.PI * freq * multiple * vib * t) * amplitude;
    }
    buffer[index] = (buffer[index] ?? 0) + sample * env * gain;
  }
}

/** 噪声打击（hi-hat），用差分做简易高通 */
function noiseHit(buffer: Float32Array, startSec: number, durationSec: number, gain: number): void {
  const start = Math.round(startSec * SAMPLE_RATE);
  const length = Math.round(durationSec * SAMPLE_RATE);
  let previous = 0;
  for (let i = 0; i < length; i += 1) {
    const index = start + i;
    if (index >= buffer.length) break;
    const white = Math.random() * 2 - 1;
    const high = white - previous * 0.92;
    previous = white;
    const env = Math.exp(-(i / SAMPLE_RATE) * 55);
    buffer[index] = (buffer[index] ?? 0) + high * env * gain;
  }
}

/** 底鼓（带频率下扫） */
function kick(buffer: Float32Array, startSec: number, gain: number): void {
  const start = Math.round(startSec * SAMPLE_RATE);
  const length = Math.round(0.24 * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < length; i += 1) {
    const index = start + i;
    if (index >= buffer.length) break;
    const t = i / SAMPLE_RATE;
    const freq = 46 + 96 * Math.exp(-t * 22);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    buffer[index] = (buffer[index] ?? 0) + Math.sin(phase) * Math.exp(-t * 13) * gain;
  }
}

/** 预备拍提示音 */
function click(buffer: Float32Array, startSec: number, gain: number): void {
  tone(buffer, startSec, 0.05, 1760, gain, { attack: 0.002, release: 0.045 });
}

function writeWav(filePath: string, samples: Float32Array): void {
  const dataBytes = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i] ?? 0));
    buffer.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
  }
  writeFileSync(filePath, buffer);
}

function encodeMp3(wavPath: string, mp3Path: string): void {
  const result = spawnSync(
    'ffmpeg',
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', wavPath, '-codec:a', 'libmp3lame', '-b:a', '160k', mp3Path],
    { stdio: 'inherit' },
  );
  if (result.status !== 0) {
    throw new Error('ffmpeg 编码失败：请确认已安装 ffmpeg 且包含 libmp3lame。');
  }
}

function main(): void {
  const timeline = buildTimeline(song);
  const totalSeconds = timeline.duration + TAIL_SECONDS;
  const frames = Math.ceil(totalSeconds * SAMPLE_RATE);

  const accompaniment = new Float32Array(frames);
  const melody = new Float32Array(frames);

  // 1. 预备拍（两条轨完全一致，保证任何时刻切换都没有爆音）
  for (let beat = 0; beat < song.timing.leadInBeats; beat += 1) {
    click(accompaniment, beat * BEAT_SECONDS, beat === 0 ? 0.16 : 0.09);
  }

  // 2. 伴奏：和弦垫音 + 低音 + 轻鼓
  timeline.measures.forEach((measure, index) => {
    const chord = song.demoChords?.[index] ?? { degree: 1 };
    const duration = measure.end - measure.start;
    const root = noteFreq(chord.degree, 0);
    const third = chord.minor ? 3 : 4;

    [0, third, 7].forEach((semitones, voiceIndex) => {
      const freq = root * Math.pow(2, semitones / 12);
      const voiceGain = voiceIndex === 0 ? 0.05 : 0.042;
      // 两个轻微失谐的振荡器叠加，声音更厚
      tone(accompaniment, measure.start, duration * 0.98, freq * 0.997, voiceGain, {
        attack: 0.09,
        release: 0.22,
        harmonics: [
          [1, 1],
          [2, 0.16],
        ],
      });
      tone(accompaniment, measure.start, duration * 0.98, freq * 1.003, voiceGain, {
        attack: 0.12,
        release: 0.22,
        harmonics: [
          [1, 1],
          [2, 0.16],
        ],
      });
    });

    // 低音：每小节两个二分音符
    const bass = root / 2;
    [0, 2].forEach((beat) => {
      tone(accompaniment, measure.start + beat * BEAT_SECONDS, BEAT_SECONDS * 1.8, bass, 0.15, {
        attack: 0.012,
        release: 0.2,
        harmonics: [
          [1, 1],
          [2, 0.28],
        ],
      });
    });

    // 轻鼓：正拍底鼓 + 八分音符 hi-hat
    kick(accompaniment, measure.start, 0.1);
    kick(accompaniment, measure.start + 2 * BEAT_SECONDS, 0.08);
    for (let eighth = 0; eighth < song.timing.beatsPerBar * 2; eighth += 1) {
      noiseHit(accompaniment, measure.start + (eighth * BEAT_SECONDS) / 2, 0.06, eighth % 2 === 0 ? 0.028 : 0.018);
    }
  });

  // 3. 引导旋律：按简谱逐音合成（原唱轨独有）
  timeline.notes.forEach((timed) => {
    const { note } = timed;
    if (note.degree === 0) return;
    let freq = noteFreq(note.degree, note.octave ?? 0);
    if (note.accidental === '#') freq *= Math.pow(2, 1 / 12);
    if (note.accidental === 'b') freq *= Math.pow(2, -1 / 12);
    tone(melody, timed.start, (timed.end - timed.start) * 0.94, freq, 0.2, {
      attack: 0.014,
      release: 0.07,
      harmonics: [
        [1, 1],
        [2, 0.32],
        [3, 0.12],
      ],
      vibrato: 0.0025,
    });
  });

  // 4. 归一化：两条轨用同一个系数，保证切换时伴奏电平不变
  let peak = 0;
  for (let i = 0; i < frames; i += 1) {
    const value = (accompaniment[i] ?? 0) + (melody[i] ?? 0);
    peak = Math.max(peak, Math.abs(value));
  }
  const scale = peak > 0 ? PEAK / peak : 1;

  const guide = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    guide[i] = ((accompaniment[i] ?? 0) + (melody[i] ?? 0)) * scale;
    accompaniment[i] = (accompaniment[i] ?? 0) * scale;
  }

  mkdirSync(TMP_DIR, { recursive: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const tracks: { name: string; data: Float32Array }[] = [
    { name: 'guide', data: guide },
    { name: 'accompaniment', data: accompaniment },
  ];

  tracks.forEach(({ name, data }) => {
    const wavPath = path.join(TMP_DIR, `${song.id}-${name}.wav`);
    const mp3Path = path.join(OUT_DIR, `${song.id}-${name}.mp3`);
    writeWav(wavPath, data);
    encodeMp3(wavPath, mp3Path);
    const size = statSync(mp3Path).size;
    console.log(
      `✓ ${path.relative(process.cwd(), mp3Path)}  ${(size / 1024).toFixed(0)} KB  ${totalSeconds.toFixed(2)}s`,
    );
  });

  rmSync(TMP_DIR, { recursive: true, force: true });
  console.log(`完成：bpm=${song.timing.bpm}，小节数=${timeline.measures.length}，时长=${totalSeconds.toFixed(2)}s`);
}

main();
