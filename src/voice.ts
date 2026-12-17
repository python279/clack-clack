/**
 * 换班对峙时的「拌嘴」拟声：两个女声软软地吵几句，听不出具体字，只有语气。
 *
 * 每个音节 = 柔和的声带波形（谐波快速衰减）+ 少量气声 → 三个并联带通滤波（元音共振峰）→ 包络。
 * 音高偏高、共振峰上移（小声道、微笑口型），起音缓、句尾上扬拖长，听起来温柔带点夹子音。
 */

/** 少女声元音共振峰 F1/F2/F3（Hz），已整体上移 */
const VOWELS: [number, number, number][] = [
  [900, 1400, 3100], // a
  [650, 2450, 3200], // e
  [380, 3000, 3700], // i
  [600, 1050, 3000], // o
  [430, 1150, 2900], // u
];
/** 多用 i、a、u，听起来更软萌（「嘤」「嘛」「呜」） */
const VOWEL_WEIGHTS = [0.3, 0.15, 0.3, 0.05, 0.2];

/** 音节内的音高走势（相对基频）：起点、峰值、终点 */
type Contour = [number, number, number];
const SOFT_CONTOURS: Contour[] = [
  [1.0, 1.12, 1.05], // 平稳带一点起伏
  [1.05, 1.15, 0.98], // 轻轻下落
  [0.98, 1.05, 1.18], // 撒娇式上扬
];
/** 句尾：「嘛～～」「嗯～～？」，拖长并明显上扬 */
const TAIL_CONTOURS: Contour[] = [
  [1.0, 1.15, 1.5],
  [1.05, 1.35, 1.25],
  [0.98, 1.1, 1.4],
];
/** 收尾的「哼～～」：先扬后落 */
const HMPH: Contour = [1.15, 1.35, 0.9];

const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function pickVowel(): [number, number, number] {
  let r = Math.random();
  for (let i = 0; i < VOWELS.length; i++) {
    r -= VOWEL_WEIGHTS[i];
    if (r <= 0) return VOWELS[i];
  }
  return VOWELS[0];
}

/** 柔和的声带波形：第 n 次谐波幅度约 1/n^1.8，比锯齿波（1/n）温和得多。 */
const glottalWaves = new WeakMap<AudioContext, PeriodicWave>();
function glottalWave(c: AudioContext): PeriodicWave {
  let wave = glottalWaves.get(c);
  if (!wave) {
    const n = 32;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let i = 1; i < n; i++) imag[i] = 1 / Math.pow(i, 1.8);
    wave = c.createPeriodicWave(real, imag);
    glottalWaves.set(c, wave);
  }
  return wave;
}

interface Voice {
  /** 基频（Hz） */
  f0: number;
  /** 声像左右位置 -1..1 */
  pan: number;
}

function syllable(
  c: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  voice: Voice,
  t: number,
  dur: number,
  pitch: number,
  contour: Contour,
  gain: number,
  /** 句尾拖音：颤音更明显、气声更重、收得更慢 */
  tail = false,
) {
  const f0 = voice.f0 * pitch;
  const [s, p, e] = contour;

  const panner = c.createStereoPanner();
  panner.pan.value = voice.pan;
  panner.connect(out);

  // 起音放缓、尾音自然收掉，避免「咔」的一下；拖音保持更久再慢慢淡出
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.05, dur * 0.3));
  env.gain.setValueAtTime(gain, t + dur * (tail ? 0.4 : 0.55));
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  env.connect(panner);

  const osc = c.createOscillator();
  osc.setPeriodicWave(glottalWave(c));
  osc.frequency.setValueAtTime(f0 * s, t);
  osc.frequency.linearRampToValueAtTime(f0 * p, t + dur * 0.45);
  osc.frequency.linearRampToValueAtTime(f0 * e, t + dur);

  // 轻柔的颤音
  const lfo = c.createOscillator();
  lfo.frequency.value = tail ? rand(6, 7) : rand(5, 6.5);
  const lfoDepth = c.createGain();
  lfoDepth.gain.value = f0 * (tail ? 0.035 : 0.018);
  lfo.connect(lfoDepth).connect(osc.frequency);

  // 气声：噪声也经过同样的共振峰，让声音更细、更「虚」，夹子音的关键
  const breath = c.createBufferSource();
  breath.buffer = noise;
  const breathLevel = c.createGain();
  breathLevel.gain.value = tail ? 0.4 : 0.28;
  breath.connect(breathLevel);

  // 开口前的一小口气（类似轻轻的「h」）
  const puff = c.createBufferSource();
  puff.buffer = noise;
  const puffBp = c.createBiquadFilter();
  puffBp.type = "bandpass";
  puffBp.frequency.value = rand(2500, 3500);
  puffBp.Q.value = 0.8;
  const puffEnv = c.createGain();
  puffEnv.gain.setValueAtTime(0.0001, t - 0.03);
  puffEnv.gain.exponentialRampToValueAtTime(gain * 0.18, t);
  puffEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  puff.connect(puffBp).connect(puffEnv).connect(panner);
  puff.start(Math.max(0, t - 0.03), Math.random() * (noise.duration - 0.1));
  puff.stop(t + 0.06);

  const [f1, f2, f3] = pickVowel();
  (
    [
      [f1, 5, 1],
      [f2, 9, 0.5],
      [f3, 10, 0.25],
    ] as const
  ).forEach(([freq, q, g]) => {
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq * rand(0.97, 1.06);
    bp.Q.value = q;
    const level = c.createGain();
    level.gain.value = g * 3;
    osc.connect(bp);
    breathLevel.connect(bp);
    bp.connect(level).connect(env);
  });

  osc.start(t);
  lfo.start(t);
  breath.start(t, Math.random() * (noise.duration - dur - 0.1));
  osc.stop(t + dur + 0.02);
  lfo.stop(t + dur + 0.02);
  breath.stop(t + dur + 0.02);

  // 少量轻柔的辅音（s/x 之类），音量很低，不刺耳
  if (Math.random() < 0.25) {
    const src = c.createBufferSource();
    src.buffer = noise;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = rand(5000, 7000);
    bp.Q.value = 1.5;
    const nEnv = c.createGain();
    nEnv.gain.setValueAtTime(0.0001, t);
    nEnv.gain.exponentialRampToValueAtTime(gain * 0.25, t + 0.01);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    src.connect(bp).connect(nEnv).connect(panner);
    src.start(t, Math.random() * (noise.duration - 0.1));
    src.stop(t + 0.05);
  }
}

/** 一句话：若干音节连读，句尾拖长上扬。返回这句话结束的时间。 */
function phrase(
  c: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  voice: Voice,
  t: number,
  syllables: number,
  pitch: number,
  gain: number,
  speed = 1,
): number {
  for (let i = 0; i < syllables; i++) {
    const last = i === syllables - 1;
    const dur = (last ? rand(0.34, 0.42) : rand(0.1, 0.15)) / speed;
    const contour = last ? pick(TAIL_CONTOURS) : pick(SOFT_CONTOURS);
    syllable(c, out, noise, voice, t, dur, pitch, contour, gain, last);
    // 连读：下一个音节略早开始，衔接更顺
    t += dur * 0.88 + rand(0.005, 0.02) / speed;
  }
  return t;
}

/**
 * 播放一段约 3 秒的拌嘴。vol 为 0-1。
 * 来者（A）先开口，原来的角色（B）回嘴，后面抢着说，最后各自轻轻「哼～～」一声。
 */
export function argue(c: AudioContext, noise: AudioBuffer, vol: number): void {
  // 柔化高频，再压一下峰值，两人同时说话时不会爆音
  const soften = c.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 6500;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.ratio.value = 4;
  const master = c.createGain();
  master.gain.value = vol;
  soften.connect(comp).connect(master).connect(c.destination);

  const a: Voice = { f0: rand(470, 520), pan: -0.3 };
  const b: Voice = { f0: rand(420, 460), pan: 0.3 };
  const g = 0.45;
  let t = c.currentTime + 0.05;

  t = phrase(c, soften, noise, a, t, 3, 1.0, g) + 0.1;
  t = phrase(c, soften, noise, b, t, 3, 1.02, g) + 0.08;
  t = phrase(c, soften, noise, a, t, 2, 1.06, g * 1.05, 1.1) + 0.05;
  // 抢话：B 还没说完 A 就插进来
  const bEnd = phrase(c, soften, noise, b, t, 3, 1.08, g, 1.15);
  const aEnd = phrase(c, soften, noise, a, t + 0.2, 2, 1.1, g, 1.15);
  t = Math.max(aEnd, bEnd) + 0.08;

  syllable(c, soften, noise, b, t, 0.45, 1.0, HMPH, g * 0.9, true);
  syllable(c, soften, noise, a, t + 0.15, 0.45, 1.04, HMPH, g * 0.9, true);
}
