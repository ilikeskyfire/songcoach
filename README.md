# singalong · 只对你有感觉（MVP）

流行歌跟唱教学网站的最小可用版本：简谱跟随高亮、0.5x–1.0x 变速不变调、原唱/伴奏无缝切换、A-B 片段循环，移动端优先。

> **DEMO 声明**
> 本仓库**不包含《只对你有感觉》的原曲谱面与任何版权音源**。
> 页面上的简谱是一段自写的、明确标注为 DEMO 的示例旋律；音频由本地脚本按该示例合成。
> 它们只用于验证「谱面 ↔ 音频 ↔ 交互」整条链路，**不代表原曲**。
> 替换成已授权的完整谱面与真实音源的步骤见 [替换成完整谱面与真实音源](#替换成完整谱面与真实音源)。

## 快速开始

要求 Node.js >= 20.9，包管理器固定为 **pnpm**（`packageManager` 字段 + `pnpm-lock.yaml` 双重锁定）。

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

生产构建：

```bash
pnpm build
pnpm start      # 默认 http://localhost:3000
```

其它脚本：

```bash
pnpm typecheck    # tsc --noEmit
pnpm test         # 时间轴 / 排版 / A-B 循环 / 曲库配置的单测
pnpm demo:audio   # 重新合成 demo 音轨（需要 ffmpeg + libmp3lame）
```

### Windows 一键启动

发布包解压后双击 `start-windows.bat`：脚本会检查 Node.js（≥ 20.9）与 pnpm，首次运行自动安装依赖并构建，然后以生产模式在 3000 端口启动并打开浏览器。

```bat
start-windows.bat            :: 首次运行自动安装 + 构建 + 启动
start-windows.bat rebuild    :: 强制重新构建后再启动
```

详细步骤与常见问题见 [DEPLOY-WINDOWS.md](./DEPLOY-WINDOWS.md)。

## 已实现功能

| 需求 | 实现 |
| --- | --- |
| 简谱显示 + 播放高亮 | SVG 渲染简谱（数字、高低八度点、下加线、附点、延长线、小节线、小节号），当前音符与所在小节高亮，当前行自动滚入视口 |
| 变速 0.5x / 0.75x / 0.9x / 1.0x | Web Audio 图内使用 `HTMLMediaElement.playbackRate` + `preservesPitch`，浏览器原生变速不变调，不需要服务端多档音频 |
| 原唱/伴奏无缝切换 | 两条音轨同时播放、始终对齐到同一媒体时间，通过两路 `GainNode` 90ms 线性交叉淡入淡出切换 |
| A-B 循环 | 用媒体时间打点，循环片段反复播放；A/B 时间点不随速度变化，界面按当前档位换算实际耗时 |
| 移动端优先单页 | 单页响应式布局，底部常驻播放条，触摸区域 ≥ 44px，适配 `safe-area` |

其它：点击任意小节跳转、进度条拖拽/键盘微调、空格键播放暂停、播放中实时显示「第几小节 / 第几拍」。

## 关键实现

### 时间轴对齐

`src/lib/timeline.ts` 从歌曲配置推导出每个音符/小节的绝对时间：

```
第 i 小节起点 = leadInBeats * 60/bpm + i * beatsPerBar * 60/bpm
```

- 变速只改变**墙钟速度**，媒体时间 `currentTime` 不变，所以谱面高亮、A-B 循环点都不需要随速度重算。
- `noteAt()` / `measureAt()` 用二分查找，30fps 刷新时开销可忽略。
- 音频开头的预备拍（`leadInBeats`）不计入谱面，因此第一小节的第 1 个音永远对齐预备拍结束处。

### 变速不变调

`src/lib/audio-engine.ts` 把两个 `<audio>` 元素通过 `MediaElementAudioSourceNode` 接进 Web Audio 图：

```
<audio> ──MediaElementSource──▶ GainNode(原唱) ──┐
                                                 ├──▶ masterGain ──▶ destination
<audio> ──MediaElementSource──▶ GainNode(伴奏) ──┘
```

变速用 `element.playbackRate = rate` 并同时置 `preservesPitch = true`（兼容 `webkitPreservesPitch`）。
这是浏览器内置的、保持音高的时间伸缩，和「Web Audio 图 + gain 切换」可以共存，音质与稳定性都优于自研 phase vocoder。

### 双路同步与无缝切换

- 两路始终同时 `play()`，非激活轨只把 gain 拉到 0，因此切换是纯音量交叉，没有 `play()` 延迟和爆音。
- 以原唱轨为时钟：每帧检查两路 `currentTime` 偏差，超过 40ms 立刻把伴奏轨 seek 回同一位置。
- 线性（而非等功率）交叉：两条轨的伴奏素材逐样本一致，线性交叉期间伴奏电平恒定，只有人声/旋律淡入淡出。

### A-B 循环

- `src/lib/loop.ts` 负责打点合法性（排序、最小 0.4s）、墙钟时长换算、回绕判断。
- 回绕由 `requestAnimationFrame` 主循环 + `timeupdate` 兜底双重检测，切到后台标签页也不会失效。
- 界面同时显示片段媒体时长与「当前速度下需要多久」，例如 `片段 10.9s（0.5x 下需 21.8s）`。

### 简谱排版

`src/lib/score-layout.ts` 是纯函数：按容器宽度贪心换行（每行最多 4 小节），输出每个音符的数字坐标、八度点、下加线、附点、延长线和命中框，`src/components/ScoreView.tsx` 只负责画。

## 目录结构

```
src/
├── app/
│   ├── layout.tsx            # 元信息 / viewport
│   ├── page.tsx              # 读取曲库，渲染单页
│   ├── globals.css           # 移动端优先样式
│   └── icon.svg
├── components/
│   ├── SingalongApp.tsx      # 状态编排：引擎、速度、音轨、A-B、自动滚动
│   ├── ScoreView.tsx         # SVG 简谱（按行 memo，高亮只重绘当前行）
│   ├── ControlPanel.tsx      # 速度 / 音轨 / A-B 循环
│   └── Transport.tsx         # 底部播放条与进度条
├── config/player.ts          # 速度档位、交叉时长、同步容差等播放器参数
├── data/songs/
│   ├── index.ts              # 曲库入口（后续接 Supabase 的替换点）
│   └── zhi-dui-ni-you-gan-jue.ts  # 单曲配置：简谱 + 时间轴 + 音频路径
└── lib/
    ├── types.ts              # 歌曲数据模型
    ├── timeline.ts           # 音符/小节 ↔ 时间
    ├── score-layout.ts       # 简谱 SVG 排版
    ├── loop.ts               # A-B 循环纯函数
    └── audio-engine.ts       # 双路 Web Audio 引擎
public/audio/demo/            # 本地合成的 demo 音轨（脚本生成）
scripts/generate-demo-audio.ts
tests/                        # node:test 单测
```

## 数据配置

每首歌一个文件（`src/data/songs/<id>.ts`），页面与引擎不写死任何歌曲内容。新增歌曲：

1. 复制 `zhi-dui-ni-you-gan-jue.ts`，修改 `id / title / artist / timing / audio / sections`；
2. 在 `src/data/songs/index.ts` 的 `songCatalog` 里注册；
3. 把音频放到 `public/audio/...` 并更新 `audio.guide.src` / `audio.accompaniment.src`。

简谱字段：

| 字段 | 含义 |
| --- | --- |
| `degree` | `0` 休止，`1`–`7` 对应 do–si |
| `octave` | `0` 中音区，`1` 高八度（上加点），`-1` 低八度（下加点） |
| `beats` | 时值（拍）。`< 0.375` 画两条下加线，`< 1` 画一条，`>= 2` 画延长线 |
| `dotted` | 附点 |
| `accidental` | `#` / `b` |
| `tie` | 连音标记（MVP 仅保留数据位，不画连音线） |

约束：**每个小节的 `beats` 之和必须等于 `timing.beatsPerBar`**，否则 `buildTimeline()` 会直接抛错（`tests/song-config.test.ts` 会先拦下来）。

## 替换成完整谱面与真实音源

### 1. 换成真实谱面

本仓库没有原曲的可靠谱面来源，所以**没有编造整首谱**，只放了明确标注的 DEMO 片段。拿到正版/授权简谱后：

1. 按小节改写 `sections[].measures[].notes`，保持每小节拍数正确；
2. 更新 `timing.bpm`、`timing.beatsPerBar`、`key`；
3. 如果音频不是从第 1 小节 0 秒开始（例如有前奏），把前奏长度换算成拍数写进 `leadInBeats`，或把前奏也写成小节；
4. 删除 `demoChords`（它只服务于本地合成音源）；
5. 把 `scoreStatus` 改为 `'verified'`，在 `scoreNote` 写清来源（出版物 / 授权方 / 校对日期），页面顶部的「DEMO 谱面」徽章会自动消失。

> 当前时间轴假设全曲恒定 bpm、单一拍号。若真实谱面中途变速度，需要在 `buildTimeline()` 中扩展为按段落记录 bpm（数据模型预留了 `sections`，改动局限在这一个函数内）。

### 2. 换成真实音源

1. 准备**原唱轨**与**伴奏轨**两个文件，要求：同一版本编曲、同一长度、同一时间起点（第 1 小节对齐）。最稳妥的做法是用 Demucs 等工具从同一份母带分离，或使用同一份伴奏 + 人声对齐混音；
2. 放到 `public/audio/<song-id>/`（或上传到 Supabase Storage / CDN），更新 `audio.guide.src` 与 `audio.accompaniment.src`；
3. 若改为跨域 CDN，需要在 `src/lib/audio-engine.ts` 创建 `<audio>` 时设置 `element.crossOrigin = 'anonymous'`，并在存储侧配置 CORS（否则 `createMediaElementSource` 会静音）。

### 3. 接 Supabase（预留位置）

目前曲库是本地静态配置，接入点只有两处：

- `src/data/songs/index.ts`：把 `getSong()` 换成异步 loader（`songs` 表 + Storage 拼出同样的 `SongConfig`），页面消费方式不变；
- `audio.*.src`：直接改成 Storage/CDN 的完整 URL。

## Demo 音频的生成方式

`scripts/generate-demo-audio.ts` 读取同一份歌曲配置，按简谱逐音合成引导旋律，按 `demoChords` 合成和弦垫音 / 低音 / 轻鼓，再叠加预备拍，输出两条 mp3：

- `public/audio/demo/zhi-dui-ni-you-gan-jue-guide.mp3`：伴奏 + 引导旋律
- `public/audio/demo/zhi-dui-ni-you-gan-jue-accompaniment.mp3`：仅伴奏

两条轨的伴奏部分逐样本一致，且用同一个归一化系数，因此切换时伴奏电平不变。
需要 `ffmpeg`（含 `libmp3lame`）把合成的 WAV 编码为 mp3；重新生成：

```bash
pnpm demo:audio
```

实测（解码后包络检测）：预备拍点击在 0 / 0.68 / 1.36 / 2.04s，旋律在 2.72s 进入，与时间轴推算的 2.727s 一致（误差 < 10ms），说明 mp3 编码延迟不影响对齐。

## 验证情况

- `pnpm typecheck`：通过
- `pnpm test`：19 项单测通过（时间轴、二分查找、排版换行/几何、A-B 循环换算、曲库与音频资源检查）
- `pnpm build`：通过（Next.js 16 静态预渲染）
- 浏览器实测（Chrome，390×844 移动视口 + 1280 桌面视口，18 项检查全部通过）：
  播放后时间前进、预备拍期间不高亮、谱面高亮随播放移动、0.5x/1.0x 速度比例、播放中切原唱↔伴奏且时间连续、A-B 循环回绕且在区间内、循环时长随速度换算、暂停、点击小节跳转、无横向溢出、无控制台错误与 404。

## 已知限制

1. **谱面与音源都是 DEMO**：示例旋律非原曲，音频是合成音，不含真人声；不能当作原曲教学材料发布。
2. **恒定 bpm / 单一拍号**：不支持中途变速、混合拍号、装饰音、倚音、连音线、歌词行。接真实谱面时需按上文扩展。
3. **变速不变调依赖浏览器**：使用 `preservesPitch`。Chrome / Edge / Firefox / 较新 Safari 支持；较老 Safari 或未实现该属性的环境会退化成普通变速（会变调），界面不会报错。
4. **双路同时解码**：为了无延迟切换，两条轨始终同时播放（一条 gain 为 0），会比单轨多占用一份解码与内存；移动端长曲目需要注意。
5. **A-B 回绕是 seek 实现的**：循环接缝处可能有 20–60ms 的微小间隙，不是采样级无缝；对跟唱练习够用，但不适合做伴奏卡点。
6. **iOS 限制**：首次播放必须由用户手势触发（已绑定在播放按钮上）；部分 iOS 版本对多个 `<audio>` 同时播放有限制，未在真机验证。
7. **进度条与谱面 30fps 刷新**：为降低移动端重绘开销做了量化，高亮有约 33ms 的视觉延迟。
8. **无后端能力**：没有账号、收藏、曲库列表、上传，单曲硬编码为默认曲目。

## 许可

MIT，见 [LICENSE](./LICENSE)。
