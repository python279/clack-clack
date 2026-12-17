/**
 * 换班对峙时的「吵架」拟声：两个女声叽叽喳喳，听不出具体字，只有语气。
 *
 * 每个音节 = 锯齿波（声带）→ 三个并联带通滤波（元音共振峰）→ 包络，
 * 部分音节前加一小段高频噪声模拟辅音。音高在音节内起伏、在整段里逐渐升高，表现越吵越凶。
 */

/** 女声元音共振峰 F1/F2/F3（Hz） */
const VOWELS: [number, number, number][] = [
  [850, 1220, 2810], // a
  [600, 2300, 2900], // e
  [350, 2800, 3300], // i
  [560, 950, 2800], // o
  [400, 1000, 2700], // u
];
/** 吵架时 a、i 更多，听起来更尖 */
const VOWEL_WEIGHTS = [0.35, 0.2, 0.3, 0.1, 0.05];

/** 音节内的音高走势（相对基频）：起点、峰值、终点 */
type Contour = [number, number, number];
const ANGRY_CONTOURS: Contour[] = [
  [1.0, 1.35, 1.1], // 质问式上扬
  [1.3, 1.4, 0.95], // 斥责式下压
  [1.1, 1.5, 1.3], // 尖叫式
  [1.0, 1.2, 1.25],
];
const HMPH: Contour = [1.25, 1.3, 0.75];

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

interface Voice {
  /** 基频（Hz），女声大约 250-400 */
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
) {
  const f0 = voice.f0 * pitch;
  const [s, p, e] = contour;

  const panner = c.createStereoPanner();
  panner.pan.value = voice.pan;
  panner.connect(out);

  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + 0.015);
  env.gain.setValueAtTime(gain, t + dur * 0.6);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  env.connect(panner);

  const osc = c.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(f0 * s, t);
  osc.frequency.linearRampToValueAtTime(f0 * p, t + dur * 0.4);
  osc.frequency.linearRampToValueAtTime(f0 * e, t + dur);

  // 颤音让声音更像人声
  const lfo = c.createOscillator();
  lfo.frequency.value = rand(6, 9);
  const lfoDepth = c.createGain();
  lfoDepth.gain.value = f0 * 0.03;
  lfo.connect(lfoDepth).connect(osc.frequency);

  const [f1, f2, f3] = pickVowel();
  (
    [
      [f1, 6, 1],
      [f2, 12, 0.55],
      [f3, 15, 0.3],
    ] as const
  ).forEach(([freq, q, g]) => {
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq * rand(0.95, 1.08);
    bp.Q.value = q;
    const level = c.createGain();
    level.gain.value = g * 4;
    osc.connect(bp).connect(level).connect(env);
  });

  osc.start(t);
  lfo.start(t);
  osc.stop(t + dur + 0.02);
  lfo.stop(t + dur + 0.02);

  // 一半音节带辅音（s/ch/t 之类的气流声）
  if (Math.random() < 0.5) {
    const src = c.createBufferSource();
    src.buffer = noise;
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = rand(3000, 5500);
    const nEnv = c.createGain();
    nEnv.gain.setValueAtTime(gain * 0.5, t);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    src.connect(hp).connect(nEnv).connect(panner);
    src.start(t, Math.random() * (noise.duration - 0.1));
    src.stop(t + 0.04);
  }
}

/** 一句话：若干音节连读。返回这句话结束的时间。 */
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
    const dur = rand(0.07, 0.12) / speed;
    // 句尾音节拖长、音更高，像在质问
    const last = i === syllables - 1;
    syllable(c, out, noise, voice, t, last ? dur * 1.6 : dur, pitch * (last ? 1.1 : 1), pick(ANGRY_CONTOURS), gain);
    t += (last ? dur * 1.6 : dur) + rand(0.015, 0.04) / speed;
  }
  return t;
}

/**
 * 播放一段约 2.8 秒的吵架。vol 为 0-1。
 * 来者（A）先发难，原来的角色（B）回嘴，逐渐升级到同时说话，最后各自「哼」一声。
 */
export function argue(c: AudioContext, noise: AudioBuffer, vol: number): void {
  const out = c.createDynamicsCompressor();
  out.threshold.value = -18;
  out.ratio.value = 6;
  const master = c.createGain();
  master.gain.value = vol;
  out.connect(master).connect(c.destination);

  const a: Voice = { f0: rand(330, 370), pan: -0.35 };
  const b: Voice = { f0: rand(280, 310), pan: 0.35 };
  const g = 0.5;
  let t = c.currentTime + 0.05;

  t = phrase(c, out, noise, a, t, 4, 1.0, g) + 0.08;
  t = phrase(c, out, noise, b, t, 5, 1.05, g, 1.1) + 0.06;
  t = phrase(c, out, noise, a, t, 3, 1.15, g * 1.1, 1.2) + 0.04;
  // 抢话：B 还没说完 A 就插进来
  const bEnd = phrase(c, out, noise, b, t, 5, 1.2, g * 1.1, 1.3);
  const aEnd = phrase(c, out, noise, a, t + 0.18, 5, 1.25, g * 1.15, 1.35);
  t = Math.max(aEnd, bEnd) + 0.1;

  syllable(c, out, noise, b, t, 0.28, 1.0, HMPH, g);
  syllable(c, out, noise, a, t + 0.12, 0.28, 1.05, HMPH, g);
}
