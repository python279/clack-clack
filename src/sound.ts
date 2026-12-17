/**
 * 程序合成的音效（WebAudio），不依赖任何音频文件。
 * 音量和开关由设置决定，通过 configureSound 同步。
 */
export interface SoundConfig {
  key: boolean;
  keyVolume: number; // 0-100
  mouse: boolean;
  mouseVolume: number; // 0-100
  clash: boolean;
}

let cfg: SoundConfig = { key: true, keyVolume: 50, mouse: true, mouseVolume: 50, clash: true };
let ctx: AudioContext | null = null;

export function configureSound(next: SoundConfig): void {
  cfg = next;
}

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** 生成一段白噪声，作为敲击声的基础。 */
function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** 一次短促的"咔哒"：带通噪声 + 指数衰减。vol 为 0-1。 */
function click(freq: number, q: number, decay: number, gain: number, vol: number) {
  const c = getCtx();
  const now = c.currentTime;

  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, decay * 2);

  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = freq * (0.9 + Math.random() * 0.2);
  bp.Q.value = q;

  const env = c.createGain();
  env.gain.setValueAtTime(gain * vol, now);
  env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

  src.connect(bp).connect(env).connect(c.destination);
  src.start(now);
  src.stop(now + decay * 2);
}

/** 键盘按键：略高、较脆的一声。 */
export function playKey(): void {
  if (!cfg.key) return;
  click(2600, 1.4, 0.035, 0.9, cfg.keyVolume / 100);
}

/** 鼠标左键：偏低、更闷的一声。 */
export function playClick(): void {
  if (!cfg.mouse) return;
  click(1400, 1.0, 0.045, 0.7, cfg.mouseVolume / 100);
}

/** 对峙音效：两下短促的电子音。 */
export function playClash(): void {
  if (!cfg.clash) return;
  const c = getCtx();
  const now = c.currentTime;
  [0, 0.12].forEach((offset, i) => {
    const osc = c.createOscillator();
    osc.type = "square";
    osc.frequency.value = i === 0 ? 990 : 660;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, now + offset);
    env.gain.exponentialRampToValueAtTime(0.2 * 0.5, now + offset + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
    osc.connect(env).connect(c.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.2);
  });
}
