/**
 * 程序合成的音效（WebAudio），不依赖任何音频文件。
 * 每种音色由若干「层」叠加：滤波噪声模拟碰撞/摩擦，振荡器模拟腔体共鸣和金属回响。
 * 音量、开关和音色由设置决定，通过 configureSound 同步。
 */
import { argue } from "./voice";

type Layer =
  | {
      kind: "noise";
      filter: BiquadFilterType;
      freq: number;
      q?: number;
      decay: number;
      gain: number;
      delay?: number;
    }
  | {
      kind: "tone";
      wave: OscillatorType;
      freq: number;
      /** 结束频率，用于模拟「咚」的音高下滑 */
      to?: number;
      decay: number;
      gain: number;
      delay?: number;
    };

export interface Timbre {
  id: string;
  label: string;
  layers: Layer[];
  /** 每次播放的随机音高浮动比例 */
  jitter?: number;
}

/** id 必须与 src-tauri/src/settings.rs 的 KEY_TIMBRES 保持一致。第一个为默认。 */
export const KEY_TIMBRES: Timbre[] = [
  {
    id: "blue",
    label: "青轴 · 清脆咔嗒",
    layers: [
      { kind: "noise", filter: "bandpass", freq: 4800, q: 3, decay: 0.01, gain: 1 },
      { kind: "noise", filter: "bandpass", freq: 3200, q: 2, decay: 0.014, gain: 0.55, delay: 0.007 },
      { kind: "noise", filter: "bandpass", freq: 1600, q: 1, decay: 0.035, gain: 0.45, delay: 0.014 },
    ],
  },
  {
    id: "tactile",
    label: "茶轴 · 柔和段落",
    layers: [
      { kind: "noise", filter: "bandpass", freq: 2400, q: 1.5, decay: 0.01, gain: 0.4 },
      { kind: "noise", filter: "bandpass", freq: 1200, q: 1.2, decay: 0.04, gain: 0.8, delay: 0.006 },
      { kind: "tone", wave: "sine", freq: 190, to: 100, decay: 0.05, gain: 0.25, delay: 0.006 },
    ],
  },
  {
    id: "linear",
    label: "红轴 · 顺滑线性",
    layers: [
      { kind: "noise", filter: "lowpass", freq: 1800, decay: 0.03, gain: 0.75 },
      { kind: "tone", wave: "sine", freq: 160, to: 90, decay: 0.045, gain: 0.22 },
    ],
  },
  {
    id: "silent",
    label: "静音轴 · 轻柔安静",
    layers: [
      { kind: "noise", filter: "lowpass", freq: 700, decay: 0.025, gain: 0.55 },
      { kind: "tone", wave: "sine", freq: 120, to: 80, decay: 0.03, gain: 0.15 },
    ],
  },
  {
    id: "thock",
    label: "奶油轴 · 厚重 Thock",
    layers: [
      { kind: "tone", wave: "sine", freq: 140, to: 70, decay: 0.08, gain: 0.6 },
      { kind: "noise", filter: "lowpass", freq: 900, decay: 0.05, gain: 0.6 },
      { kind: "noise", filter: "bandpass", freq: 2000, q: 2, decay: 0.008, gain: 0.25 },
    ],
  },
  {
    id: "mahjong",
    label: "麻将音 · 清亮碰撞",
    layers: [
      { kind: "noise", filter: "bandpass", freq: 2600, q: 4, decay: 0.02, gain: 0.7 },
      { kind: "tone", wave: "triangle", freq: 1250, to: 1100, decay: 0.04, gain: 0.3 },
      { kind: "tone", wave: "triangle", freq: 1650, to: 1500, decay: 0.03, gain: 0.18, delay: 0.004 },
      { kind: "tone", wave: "sine", freq: 240, to: 130, decay: 0.05, gain: 0.3 },
    ],
  },
  {
    id: "topre",
    label: "静电容 · 圆润闷响",
    layers: [
      { kind: "tone", wave: "sine", freq: 320, to: 180, decay: 0.05, gain: 0.45 },
      { kind: "noise", filter: "bandpass", freq: 900, q: 1.5, decay: 0.045, gain: 0.6 },
      { kind: "noise", filter: "highpass", freq: 3500, decay: 0.006, gain: 0.15 },
    ],
  },
  {
    id: "spring",
    label: "弹簧轴 · 复古机械",
    layers: [
      { kind: "noise", filter: "bandpass", freq: 3800, q: 2, decay: 0.015, gain: 0.9 },
      { kind: "tone", wave: "square", freq: 2600, to: 2400, decay: 0.025, gain: 0.06, delay: 0.002 },
      { kind: "noise", filter: "bandpass", freq: 900, q: 1, decay: 0.06, gain: 0.6, delay: 0.016 },
    ],
  },
  {
    id: "typewriter",
    label: "打字机 · 金属敲击",
    layers: [
      { kind: "noise", filter: "bandpass", freq: 3000, q: 1.2, decay: 0.02, gain: 1 },
      { kind: "tone", wave: "triangle", freq: 2300, to: 2200, decay: 0.12, gain: 0.12, delay: 0.003 },
      { kind: "tone", wave: "sine", freq: 180, to: 90, decay: 0.08, gain: 0.45 },
      { kind: "noise", filter: "lowpass", freq: 600, decay: 0.06, gain: 0.4, delay: 0.03 },
    ],
  },
  {
    id: "laptop",
    label: "剪刀脚 · 笔记本键盘",
    layers: [
      { kind: "noise", filter: "highpass", freq: 2000, decay: 0.008, gain: 0.5 },
      { kind: "noise", filter: "bandpass", freq: 1500, q: 2, decay: 0.018, gain: 0.4 },
    ],
  },
  {
    id: "bubble",
    label: "泡泡音 · 软萌",
    jitter: 0.15,
    layers: [
      { kind: "tone", wave: "sine", freq: 600, to: 1200, decay: 0.06, gain: 0.35 },
      { kind: "noise", filter: "lowpass", freq: 1200, decay: 0.015, gain: 0.2 },
    ],
  },
  {
    id: "retro",
    label: "像素电子 · 8-bit",
    jitter: 0.2,
    layers: [{ kind: "tone", wave: "square", freq: 880, to: 660, decay: 0.05, gain: 0.12 }],
  },
];

/** id 必须与 src-tauri/src/settings.rs 的 MOUSE_TIMBRES 保持一致。第一个为默认。 */
export const MOUSE_TIMBRES: Timbre[] = [
  {
    id: "crisp",
    label: "清脆点击",
    layers: [
      { kind: "noise", filter: "bandpass", freq: 3200, q: 2, decay: 0.012, gain: 0.9 },
      { kind: "tone", wave: "sine", freq: 1800, decay: 0.015, gain: 0.2 },
    ],
  },
  {
    id: "silent",
    label: "静音微动",
    layers: [{ kind: "noise", filter: "lowpass", freq: 600, decay: 0.02, gain: 0.6 }],
  },
  {
    id: "gaming",
    label: "电竞鼠标",
    layers: [
      { kind: "noise", filter: "highpass", freq: 2500, decay: 0.008, gain: 1 },
      { kind: "noise", filter: "bandpass", freq: 1500, q: 1, decay: 0.025, gain: 0.5, delay: 0.004 },
    ],
  },
];

export interface SoundConfig {
  key: boolean;
  keyVolume: number; // 0-100
  keyTimbre: string;
  mouse: boolean;
  mouseVolume: number; // 0-100
  mouseTimbre: string;
  clash: boolean;
}

let cfg: SoundConfig = {
  key: true,
  keyVolume: 50,
  keyTimbre: KEY_TIMBRES[0].id,
  mouse: true,
  mouseVolume: 50,
  mouseTimbre: MOUSE_TIMBRES[0].id,
  clash: true,
};
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
/** 视频模式：看视频或全屏时临时静音（试听不受影响） */
let muted = false;

export function configureSound(next: SoundConfig): void {
  cfg = next;
}

export function setMuted(value: boolean): void {
  muted = value;
}

function getCtx(): AudioContext {
  if (!ctx || ctx.state === "closed") {
    const c = new AudioContext();
    // WebKit 在睡眠唤醒、切换输出设备、窗口隐藏后重新显示时，可能把上下文置为
    // suspended 或 interrupted（后者是 Safari 特有的状态），不恢复就一直没声音。
    c.addEventListener("statechange", () => {
      if (c === ctx && c.state !== "running") void c.resume().catch(() => {});
    });
    ctx = c;
  }
  return ctx;
}

/**
 * 系统睡眠唤醒、窗口重新显示后调用：丢掉旧的音频上下文，立刻建一个新的并启动，
 * 这样输出设备变化、被系统挂起的情况都不会影响第一下按键的声音。
 */
export function reviveSound(): void {
  const old = ctx;
  ctx = null;
  if (old) void old.close().catch(() => {});
  void getCtx().resume().catch(() => {});
}

/**
 * 在上下文确实处于 running 时执行 fn。
 * 如果它被系统挂起：先恢复再播放（时钟停着的时候排的声音会在恢复后一股脑冒出来，所以不能直接排）；
 * 恢复过慢（超过 400ms）就放弃这一声，恢复失败则丢掉上下文下次重建。
 */
function withCtx(fn: (c: AudioContext) => void): void {
  const c = getCtx();
  if (c.state === "running") {
    fn(c);
    return;
  }
  const t0 = performance.now();
  c.resume().then(
    () => {
      if (c.state === "running" && performance.now() - t0 < 400) fn(c);
    },
    () => {
      if (c === ctx) {
        void c.close().catch(() => {});
        ctx = null;
      }
    },
  );
}

/** 共用的一段白噪声，每次从随机位置开始播放。 */
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}

const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** 播放一种音色。pitch 整体缩放音高，vol 为 0-1。 */
function play(timbre: Timbre, vol: number, pitch = 1, at = 0): void {
  if (vol <= 0) return;
  withCtx((c) => playOn(c, timbre, vol, pitch, at));
}

function playOn(c: AudioContext, timbre: Timbre, vol: number, pitch: number, at: number): void {
  const p = pitch * vary(timbre.jitter ?? 0.06);
  const start = c.currentTime + at;

  for (const layer of timbre.layers) {
    const t = start + (layer.delay ?? 0);
    const env = c.createGain();
    env.gain.setValueAtTime(layer.gain * vol * vary(0.1), t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + layer.decay);
    env.connect(c.destination);

    if (layer.kind === "noise") {
      const buf = noiseBuffer(c);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = layer.filter;
      filter.frequency.value = layer.freq * p;
      if (layer.q) filter.Q.value = layer.q;
      src.connect(filter).connect(env);
      src.start(t, Math.random() * (buf.duration - 0.2));
      src.stop(t + layer.decay * 1.5);
    } else {
      const osc = c.createOscillator();
      osc.type = layer.wave;
      osc.frequency.setValueAtTime(layer.freq * p, t);
      if (layer.to) osc.frequency.exponentialRampToValueAtTime(layer.to * p, t + layer.decay);
      osc.connect(env);
      osc.start(t);
      osc.stop(t + layer.decay * 1.5);
    }
  }
}

const find = (list: Timbre[], id: string) => list.find((t) => t.id === id) ?? list[0];

/** 空格、回车等大键更低沉、略响。 */
const BIG_KEYS = new Set(["Space", "Return", "Backspace", "ShiftLeft", "ShiftRight", "Tab", "CapsLock"]);

/** 键盘按键。key 为键码名，隐私模式下可能为 null。 */
export function playKey(key?: string | null): void {
  if (!cfg.key || muted) return;
  const big = key != null && BIG_KEYS.has(key);
  play(find(KEY_TIMBRES, cfg.keyTimbre), (cfg.keyVolume / 100) * (big ? 1.15 : 1), big ? 0.8 : 1);
}

/** 鼠标按键。 */
export function playClick(): void {
  if (!cfg.mouse || muted) return;
  play(find(MOUSE_TIMBRES, cfg.mouseTimbre), cfg.mouseVolume / 100);
}

/** 试听键盘音色：模拟一小段打字，最后敲一下空格。 */
export function previewKey(id: string, volume: number): void {
  const timbre = find(KEY_TIMBRES, id);
  [0, 0.13, 0.24, 0.4].forEach((at) => play(timbre, volume / 100, 1, at));
  play(timbre, (volume / 100) * 1.15, 0.8, 0.58);
}

/** 试听鼠标音色：连点两下。 */
export function previewMouse(id: string, volume: number): void {
  const timbre = find(MOUSE_TIMBRES, id);
  play(timbre, volume / 100, 1, 0);
  play(timbre, volume / 100, 1, 0.18);
}

const CLASH_VOLUME = 0.7;

/** 对峙配音：两个角色叽叽喳喳吵一架（约 2.8 秒）。 */
export function playClash(): void {
  if (!cfg.clash || muted) return;
  previewClash();
}

/** 试听对峙配音，不受开关影响。 */
export function previewClash(): void {
  withCtx((c) => argue(c, noiseBuffer(c), CLASH_VOLUME));
}
