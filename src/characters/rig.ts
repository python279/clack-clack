/**
 * 角色骨骼动画。
 *
 * 每个角色 SVG 里的骨骼段（data-j）由这里在每帧设置变换：
 *   - 所有连续量（姿势）存在 cur 里，行为代码只改 tgt，step 时指数平滑过去；
 *   - 手臂用两段骨骼 IK，手落在真正按下的键上；走路、跳舞时改用 FK；
 *   - 坐 / 站、走路、对峙、打碟各是一组目标姿势，随状态切换。
 */
import { shade } from "./color";
import { keyCenters, type KeyboardOptions } from "./keyboard";
import { skirtSeatRatio } from "./garments";
import { CX, DECK_L, DECK_R, MOUSE_POS, geoFor, shoulderJoint, type Geo } from "./scene";
import type { CharacterDef } from "./types";

const DEG = 180 / Math.PI;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
const f = (n: number) => (Math.round(n * 100) / 100).toString();

type Side = "l" | "r";
type Vec = [number, number];

/** 两段骨骼 IK，返回上臂和前臂的绝对角度（SVG rotate 度数，0 为垂直向下） */
function solveIK(s: Vec, t: Vec, a: number, b: number, side: Side): [number, number] {
  const dx = t[0] - s[0];
  const dy = t[1] - s[1];
  const d = Math.min(a + b - 0.5, Math.max(Math.abs(a - b) + 0.5, Math.hypot(dx, dy)));
  const phi = Math.atan2(dy, dx);
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const alpha = Math.acos(Math.max(-1, Math.min(1, cosA)));
  const c1 = phi + alpha;
  const c2 = phi - alpha;
  const x1 = Math.cos(c1);
  const x2 = Math.cos(c2);
  // 手肘朝外：左臂取 x 更小的，右臂取 x 更大的
  const a1 = side === "l" ? (x1 < x2 ? c1 : c2) : x1 > x2 ? c1 : c2;
  const ex = s[0] + a * Math.cos(a1);
  const ey = s[1] + a * Math.sin(a1);
  const hx = s[0] + d * Math.cos(phi);
  const hy = s[1] + d * Math.sin(phi);
  const a2 = Math.atan2(hy - ey, hx - ex);
  return [a1 * DEG - 90, a2 * DEG - 90];
}

type Pose = Record<string, number>;

/** 各项平滑速度（1/秒），未列出的用 12，腿和 FK 手臂用 16 */
const RATES: Record<string, number> = {
  seat: 9,
  lean: 10,
  eye: 34,
  lx: 26,
  ly: 26,
  rx: 26,
  ry: 26,
  lw: 14,
  rw: 14,
  mx: 20,
  my: 20,
};
const FAST = /^[lr](tAng|tScale|sAng|sScale|fAng|a|b)$/;
const rateOf = (k: string): number => RATES[k] ?? (FAST.test(k) ? 16 : 12);

function initialPose(): Pose {
  const p: Pose = {
    seat: 1, rootX: 0, rootY: 0, lean: 0, tilt: 0, nod: 0, hair: 0, skirt: 0,
    eye: 1, brow: 0, blush: 0, mx: 0, my: 0,
  };
  for (const s of ["l", "r"]) {
    Object.assign(p, {
      [`${s}x`]: 0, [`${s}y`]: 0, [`${s}w`]: 1, [`${s}a`]: 8, [`${s}b`]: -4,
      [`${s}tAng`]: 0, [`${s}tScale`]: 1, [`${s}sAng`]: 0, [`${s}sScale`]: 1, [`${s}fAng`]: 0,
    });
  }
  return p;
}

interface Hand {
  target: Vec;
  /** 此刻之后回到起始位置 */
  until: number;
  pressing: boolean;
  key: string | null;
}

const rigs = new Set<Rig>();
let raf = 0;
let lastFrame = 0;

function frame(now: number) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  for (const r of rigs) {
    if (!r.el.isConnected) {
      rigs.delete(r);
      continue;
    }
    r.tick(dt);
  }
  if (rigs.size === 0) {
    cancelAnimationFrame(raf);
    raf = 0;
  }
}

function ensureLoop() {
  if (raf) return;
  lastFrame = performance.now();
  raf = requestAnimationFrame(frame);
}

export class Rig {
  readonly el: HTMLElement;
  private readonly def: CharacterDef;
  private readonly g: Geo;
  private readonly ref = new Map<string, SVGElement>();
  private centers = new Map<string, Vec>();
  private readonly skirtRatio: number;

  private cur: Pose = initialPose();
  private tgt: Pose = initialPose();
  private time = Math.random() * 10;
  private acc = 0;
  private activeUntil = 0;
  private nextBlink = 2;
  private blinkEnd = 0;

  // ---- 状态 ----
  /** 坐在键盘前 */
  seated = true;
  walking = false;
  confront = false;
  party = false;
  private playing = false;
  private phase = 0;

  // ---- 键鼠 ----
  private hands: Record<Side, Hand> = {
    l: { target: [0, 0], until: 0, pressing: false, key: null },
    r: { target: [0, 0], until: 0, pressing: false, key: null },
  };
  private alt = false;
  private mouseUntil = 0;

  // ---- 打碟 ----
  private pulse = 0;
  private beatSide = false;

  constructor(el: HTMLElement, def: CharacterDef, kb: KeyboardOptions, seated = true) {
    this.el = el;
    this.seated = seated;
    this.nextBlink = this.time + 1.5 + Math.random() * 3;
    this.def = def;
    this.g = geoFor(def.build);
    this.skirtRatio = skirtSeatRatio(this.g, def.outfit.bottom);
    el.querySelectorAll<SVGElement>("[data-j]").forEach((n) => this.ref.set(n.dataset.j!, n));
    for (const key of ["head", "hairBack"]) {
      const hs = this.ref.get(key)?.dataset.hs;
      const inner = this.ref.get(key)?.querySelector(".hs");
      if (hs && inner) {
        inner.setAttribute("transform", `translate(${CX} 138) scale(${hs}) translate(${-CX} -138)`);
      }
    }
    this.setKeyboard(kb);
    this.cur = { ...this.tgt };
    this.behave(0);
    this.cur = { ...this.tgt };
    this.render();
    rigs.add(this);
    ensureLoop();
  }

  dispose(): void {
    rigs.delete(this);
  }

  setKeyboard(kb: KeyboardOptions): void {
    this.centers = keyCenters(kb);
    this.hands.l.target = this.home("l");
    this.hands.r.target = this.home("r");
  }

  // ---------------------------------------------------------------- 外部事件

  private touch(span = 1.2): void {
    this.activeUntil = Math.max(this.activeUntil, this.time + span);
  }

  keyDown(key: string | null): void {
    if (!this.seated || this.party) return;
    const c = key ? this.centers.get(key) : undefined;
    let side: Side;
    if (c && c[0] < CX - 3) side = "l";
    else if (c && c[0] > CX + 3) side = "r";
    else side = (this.alt = !this.alt) ? "l" : "r";
    const h = this.hands[side];
    h.target = c ? [c[0], c[1]] : this.home(side);
    h.pressing = true;
    h.key = key;
    h.until = this.time + 0.55;
    // 握鼠标的是画面左侧的手（角色的右手）
    if (side === "l") this.mouseUntil = 0;
    this.touch();
  }

  keyUp(key: string | null): void {
    for (const s of ["l", "r"] as const) {
      const h = this.hands[s];
      if (key === null || h.key === key) {
        h.pressing = false;
        h.key = null;
      }
    }
  }

  mouse(): void {
    if (!this.seated || this.party) return;
    this.mouseUntil = this.time + 0.7;
    this.touch();
  }

  /** 节拍到来 */
  beat(): void {
    this.pulse = 1;
    this.beatSide = !this.beatSide;
    this.touch(2);
  }

  setPlaying(on: boolean): void {
    this.playing = on;
    if (on) this.touch(2);
  }

  setParty(on: boolean): void {
    this.party = on;
    this.playing = false;
    this.pulse = 0;
    this.touch(2);
    this.el.classList.toggle("party", on);
  }

  /** 清掉按键姿势（切换角色、隐私模式下松键） */
  reset(): void {
    for (const s of ["l", "r"] as const) {
      this.hands[s].pressing = false;
      this.hands[s].key = null;
      this.hands[s].until = 0;
    }
    this.mouseUntil = 0;
  }

  // ---------------------------------------------------------------- 主循环

  /** 手的起始位置：食指放在 F / J 上。键盘转了 180°，画面左边的手对应 J */
  private home(side: Side): Vec {
    const a = this.centers.get("KeyF") ?? [190, 248];
    const b = this.centers.get("KeyJ") ?? [130, 248];
    const [leftKey, rightKey] = a[0] < b[0] ? [a, b] : [b, a];
    const k = side === "l" ? leftKey : rightKey;
    return [k[0], k[1]];
  }

  private active(): boolean {
    if (this.walking || this.confront || this.party) return true;
    if (this.time < this.activeUntil) return true;
    return Math.abs(this.cur.seat - this.tgt.seat) > 0.01;
  }

  tick(dt: number): void {
    this.acc += dt;
    const interval = this.active() ? 0 : 1 / 20;
    if (this.acc < interval) return;
    const step = Math.min(this.acc, 0.1);
    this.acc = 0;
    this.time += step;
    this.behave(step);
    const keys = Object.keys(this.tgt);
    for (const k of keys) {
      const r = 1 - Math.exp(-rateOf(k) * step);
      this.cur[k] += (this.tgt[k] - this.cur[k]) * r;
    }
    this.render();
  }

  /** 按状态计算目标姿势 */
  private behave(dt: number): void {
    const t = this.time;
    const reduce = document.body.classList.contains("reduce-motion");
    const idle = reduce ? 0 : 1;
    const T = this.tgt;
    this.pulse = Math.max(0, this.pulse - dt * 3.2);

    // 眨眼
    let eye = 1;
    if (t > this.nextBlink) {
      this.blinkEnd = t + 0.13;
      this.nextBlink = t + 2.5 + Math.random() * 3.5;
    }
    if (t < this.blinkEnd) eye = 0.05;

    // 默认：微笑、放松
    T.brow = 0;
    T.blush = 0;
    let mouth = "smile";
    let happy = false;
    const breath = Math.sin(t * 1.9) * idle;
    T.rootX = 0;
    T.rootY = breath * 0.9;
    T.lean = 0;
    T.tilt = Math.sin(t * 0.7) * 1.5 * idle;
    T.nod = 0;
    T.hair = Math.sin(t * 1.3) * 1.6 * idle;
    T.skirt = 0;
    T.mx = 0;
    T.my = 0;

    const seatWanted = this.seated && !this.party && !this.confront && !this.walking ? 1 : 0;
    T.seat = seatWanted;

    if (this.party) {
      this.partyPose(t, idle);
      mouth = this.pulse > 0.4 ? "open" : "smile";
      happy = this.playing;
      T.blush = 0.5;
    } else if (this.confront) {
      this.confrontPose(t);
      mouth = "hmph";
      T.brow = 16;
      T.blush = 0.6;
      eye = Math.min(eye, 0.8);
    } else if (this.walking) {
      this.walkPose(dt);
    } else if (this.seated) {
      this.seatedPose(t, idle);
    } else {
      this.standPose(t, idle);
    }

    T.eye = eye;
    this.mouthKind = mouth;
    this.happy = happy;
  }

  private mouthKind = "smile";
  private happy = false;

  private setLegs(side: Side, v: { tAng?: number; tScale?: number; sAng?: number; sScale?: number; fAng?: number }) {
    const T = this.tgt;
    T[`${side}tAng`] = v.tAng ?? 0;
    T[`${side}tScale`] = v.tScale ?? 1;
    T[`${side}sAng`] = v.sAng ?? 0;
    T[`${side}sScale`] = v.sScale ?? 1;
    T[`${side}fAng`] = v.fAng ?? 0;
  }

  private armFK(side: Side, a: number, b: number): void {
    this.tgt[`${side}w`] = 0;
    this.tgt[`${side}a`] = a;
    this.tgt[`${side}b`] = b;
  }

  private armIK(side: Side, x: number, y: number): void {
    this.tgt[`${side}w`] = 1;
    this.tgt[`${side}x`] = x;
    this.tgt[`${side}y`] = y;
  }

  // ---- 坐着：腿按人设摆，手在键盘上 ----
  private seatedPose(t: number, idle: number): void {
    const T = this.tgt;
    const g = this.g;
    const s = g.seatThigh;
    const base = { tScale: s };
    const sp = Math.sin(t * 3.1) * idle;
    switch (this.def.sit) {
      case "swing":
        this.setLegs("l", { ...base, tAng: 2, sAng: 7 * sp, sScale: 0.94 + 0.06 * Math.cos(t * 3.1), fAng: 6 });
        this.setLegs("r", { ...base, tAng: -2, sAng: -7 * sp, sScale: 0.94 - 0.06 * Math.cos(t * 3.1), fAng: -6 });
        break;
      case "cross":
        this.setLegs("l", { ...base, tAng: -3, fAng: 4 });
        this.setLegs("r", {
          tScale: s * 1.15,
          tAng: 42,
          sAng: -36 + 3 * sp,
          sScale: 0.95,
          fAng: 24,
        });
        break;
      case "tap":
        this.setLegs("l", { ...base, tAng: 3, fAng: 6 });
        this.setLegs("r", {
          ...base,
          tAng: -2,
          sScale: 1 - 0.05 * Math.max(0, Math.sin(t * 8)) * idle,
          fAng: -6 - 16 * Math.max(0, Math.sin(t * 8)) * idle,
        });
        break;
      case "jiggle":
        this.setLegs("l", { ...base, tAng: 3, fAng: 6 });
        this.setLegs("r", {
          tScale: s * (1 + 0.06 * Math.sin(t * 24) * idle),
          tAng: -3,
          sAng: 3 * Math.sin(t * 24) * idle,
          fAng: -6,
        });
        break;
      case "prim":
        this.setLegs("l", { ...base, tAng: -2, sAng: 8, fAng: 8 });
        this.setLegs("r", { ...base, tAng: 2, sAng: -8, fAng: -8 });
        break;
      case "tuck":
        this.setLegs("l", { tScale: s * 1.1, tAng: 18, sAng: -40, sScale: 0.82, fAng: -10 });
        this.setLegs("r", { tScale: s * 1.1, tAng: -18, sAng: 40, sScale: 0.82, fAng: 10 });
        break;
      default:
        this.setLegs("l", { ...base, tAng: -1.5, sAng: 1, fAng: 7 });
        this.setLegs("r", { ...base, tAng: 1.5, sAng: -1, fAng: -7 });
    }

    // 手：回到起始位置，或停在刚按下的键上
    const mouseMode = t < this.mouseUntil;
    for (const side of ["l", "r"] as const) {
      const h = this.hands[side];
      let target: Vec;
      let press = false;
      if (side === "l" && mouseMode) {
        target = [MOUSE_POS.x + Math.sin(t * 17) * 3, MOUSE_POS.y + Math.cos(t * 13) * 3];
      } else if (h.pressing || t < h.until) {
        target = h.target;
        press = h.pressing;
      } else {
        const hm = this.home(side);
        target = [hm[0], hm[1]];
      }
      this.armIK(side, target[0], target[1] + (press ? 1.6 : -2.5));
    }
    if (mouseMode) {
      T.lean = -2.5;
      T.rootX = -5;
      T.mx = Math.sin(t * 17) * 3;
      T.my = Math.cos(t * 13) * 3;
    } else if (this.time < this.activeUntil) {
      T.lean = Math.sin(t * 5) * 0.6;
      T.nod = 1;
    }
  }

  // ---- 站着发呆 ----
  private standPose(t: number, idle: number): void {
    const sw = Math.sin(t * 1.2) * idle;
    this.setLegs("l", { tAng: -1.5, fAng: 6 });
    this.setLegs("r", { tAng: 1.5, fAng: -6 });
    this.armFK("l", 7 + sw * 1.5, -3);
    this.armFK("r", 7 - sw * 1.5, -3);
  }

  // ---- 走路：前向走，腿交替抬起 ----
  private walkPose(dt: number): void {
    const T = this.tgt;
    this.phase += dt * Math.PI * 2 * 1.7;
    const s = Math.sin(this.phase);
    const l = Math.max(0, s);
    const r = Math.max(0, -s);
    this.setLegs("l", { tAng: -1 + l * 4, tScale: 1 - 0.3 * l, sScale: 1 - 0.34 * l, fAng: 6 - l * 10 });
    this.setLegs("r", { tAng: 1 - r * 4, tScale: 1 - 0.3 * r, sScale: 1 - 0.34 * r, fAng: -6 + r * 10 });
    T.rootY = -Math.abs(s) * 4.2;
    T.lean = s * 2.2;
    T.tilt = -s * 2;
    T.hair = -s * 5;
    T.skirt = s * 0.05;
    this.armFK("l", 9 - s * 6, -5 + s * 3);
    this.armFK("r", 9 + s * 6, -5 - s * 3);
    T.seat = 0;
  }

  // ---- 对峙：叉腰、前倾、身体左右晃 ----
  private confrontPose(t: number): void {
    const T = this.tgt;
    const g = this.g;
    this.setLegs("l", { tAng: 3, fAng: 8 });
    this.setLegs("r", { tAng: -3, fAng: -8 });
    const hipY = g.pelvisY - 18;
    this.armIK("l", CX - g.hipW - 7, hipY);
    this.armIK("r", CX + g.hipW + 7, hipY);
    T.lean = Math.sin(t * 6.5) * 3;
    T.rootX = Math.sin(t * 6.5) * 2;
    T.tilt = Math.sin(t * 6.5 + 1) * 3;
    T.nod = -2;
    T.skirt = Math.sin(t * 6.5) * 0.04;
    T.seat = 0;
  }

  // ---- 打碟：站在唱盘后，随节拍摆动 ----
  private partyPose(t: number, idle: number): void {
    const T = this.tgt;
    const g = this.g;
    const p = this.pulse;
    const playing = this.playing;
    const sway = Math.sin(t * 2.2) * idle;
    const bob = playing ? p * 5 + Math.sin(t * 5.4) * 1 * idle : 0;
    T.rootY = -bob * 0.6;
    T.lean = sway * 2 + (playing ? (this.beatSide ? 1 : -1) * p * 3 : 0);
    T.tilt = sway * 3 + (playing ? (this.beatSide ? 1 : -1) * p * 5 : 0);
    T.nod = bob * 0.5;
    T.hair = -sway * 4;
    T.skirt = sway * 0.05;
    T.seat = 0;

    // 腿：一拍一换脚点地
    const lift = playing ? p : 0;
    this.setLegs("l", {
      tAng: -2 + (this.beatSide ? lift * 5 : 0),
      tScale: 1 - (this.beatSide ? 0.24 * lift : 0),
      sScale: 1 - (this.beatSide ? 0.26 * lift : 0),
      fAng: 6,
    });
    this.setLegs("r", {
      tAng: 2 - (this.beatSide ? 0 : lift * 5),
      tScale: 1 - (this.beatSide ? 0 : 0.24 * lift),
      sScale: 1 - (this.beatSide ? 0 : 0.26 * lift),
      fAng: -6,
    });

    // 手：一只举起来，另一只在唱盘上搓
    const scratch = Math.sin(t * 9) * 6 * (playing ? 1 : 0.3) * idle;
    const up: Vec = [0, 0];
    const raised = playing && p > 0.05;
    const leftUp = this.beatSide;
    const deckL: Vec = [DECK_L.x + scratch, DECK_L.y - 4];
    const deckR: Vec = [DECK_R.x - scratch, DECK_R.y - 4];
    up[0] = leftUp ? CX - g.sw - 52 : CX + g.sw + 52;
    up[1] = g.shoulderY - 28 - p * 10;
    if (raised && leftUp) {
      this.armIK("l", up[0], up[1]);
      this.armIK("r", deckR[0], deckR[1]);
    } else if (raised) {
      this.armIK("l", deckL[0], deckL[1]);
      this.armIK("r", up[0], up[1]);
    } else {
      this.armIK("l", deckL[0], deckL[1]);
      this.armIK("r", deckR[0], deckR[1]);
    }
  }

  // ---------------------------------------------------------------- 渲染

  private set(name: string, transform: string): void {
    this.ref.get(name)?.setAttribute("transform", transform);
  }

  /** 躯干局部坐标 -> 画布坐标（含身体位移和前倾） */
  private torsoToWorld(x: number, y: number): Vec {
    const c = this.cur;
    const a = c.lean / DEG;
    const px = CX;
    const py = this.g.pelvisY;
    const dx = x - px;
    const dy = y - py;
    return [
      px + dx * Math.cos(a) - dy * Math.sin(a) + c.rootX,
      py + dx * Math.sin(a) + dy * Math.cos(a) + c.rootY,
    ];
  }

  render(): void {
    const g = this.g;
    const c = this.cur;
    const body = `translate(${f(c.rootX)} ${f(c.rootY)}) rotate(${f(c.lean)} ${CX} ${f(g.pelvisY)})`;
    this.set("torso", body);
    const headT = `${body} rotate(${f(c.tilt)} ${CX} 138) translate(0 ${f(c.nod)})`;
    this.set("head", headT);
    this.set("hairBack", `${headT} rotate(${f(c.hair)} ${CX} 70)`);

    // 裙子：坐下时被大腿压短、向两侧铺开
    const sy = lerp(1, this.skirtRatio, c.seat);
    const sx = lerp(1, 1.1, c.seat) + c.skirt;
    this.set("skirt", `translate(${CX} ${f(g.pelvisY)}) scale(${f(sx)} ${f(sy)}) translate(${-CX} ${f(-g.pelvisY)})`);

    // 腿
    for (const side of ["l", "r"] as const) {
      const S = side.toUpperCase();
      const hx = Number(this.ref.get(`leg${S}`)?.dataset.hx ?? CX);
      const tScale = c[`${side}tScale`];
      const sScale = c[`${side}sScale`];
      this.set(`leg${S}`, `translate(${f(hx + c.rootX)} ${f(g.pelvisY + c.rootY)}) rotate(${f(c[`${side}tAng`])})`);
      this.set(`thigh${S}`, `scale(1 ${f(tScale)})`);
      this.set(`shin${S}`, `translate(0 ${f(g.thigh * tScale)}) rotate(${f(c[`${side}sAng`])})`);
      this.set(`shinShape${S}`, `scale(1 ${f(sScale)})`);
      this.set(`foot${S}`, `translate(0 ${f(g.shin * sScale)}) rotate(${f(c[`${side}fAng`])})`);
    }

    // 手臂：IK 与 FK 按权重混合
    for (const side of ["l", "r"] as const) {
      const S = side.toUpperCase();
      const [jx, jy] = shoulderJoint(g, side);
      const sh = this.torsoToWorld(jx, jy);
      const sign = side === "l" ? 1 : -1;
      const w = Math.max(0, Math.min(1, c[`${side}w`]));
      const fk1 = sign * c[`${side}a`];
      const fk2 = sign * c[`${side}b`];
      let t1 = fk1;
      let rel = fk2;
      if (w > 0.001) {
        const [i1, i2] = solveIK(sh, [c[`${side}x`], c[`${side}y`]], g.ua, g.fa, side);
        const irel = wrap(i2 - i1);
        t1 = fk1 + wrap(i1 - fk1) * w;
        rel = fk2 + wrap(irel - fk2) * w;
      }
      this.set(`arm${S}`, `translate(${f(sh[0])} ${f(sh[1])}) rotate(${f(t1)})`);
      this.set(`fore${S}`, `translate(0 ${g.ua}) rotate(${f(rel)})`);
      this.set(`hand${S}`, `translate(0 ${g.fa})`);
    }

    this.set("mouse", `translate(${f(c.mx)} ${f(c.my)})`);
    // 桌凳只在坐下后出现（CSS 负责淡入淡出）
    this.el.classList.toggle("sat", c.seat > 0.5);
    this.renderFace();
  }

  private renderFace(): void {
    const c = this.cur;
    const root = this.el;
    root.querySelectorAll<SVGElement>("[data-eye]").forEach((e) => {
      const open = e.querySelector<SVGElement>(".eye-open");
      const hap = e.querySelector<SVGElement>(".eye-happy");
      open?.setAttribute("transform", `scale(1 ${f(Math.max(0.05, c.eye))})`);
      if (open) open.style.display = this.happy ? "none" : "";
      if (hap) hap.style.display = this.happy ? "" : "none";
    });
    root.querySelectorAll<SVGElement>("[data-brow]").forEach((b) => {
      const left = b.dataset.brow === "l";
      const x = left ? 146 : 174;
      b.setAttribute("transform", `rotate(${f(left ? c.brow : -c.brow)} ${x} 82)`);
    });
    root.querySelectorAll<SVGElement>(".mouth").forEach((m) => {
      const v = MOUTHS[this.mouthKind] ?? MOUTHS.smile;
      m.setAttribute("d", v.d);
      // 有唇色的角色，张嘴时嘴里用深一号的唇色，噘嘴时用唇色本身
      const lip = this.def.palette.lip;
      let fill = v.fill;
      if (lip && fill !== "none") fill = this.mouthKind === "open" ? shade(lip, -0.3) : lip;
      m.setAttribute("fill", fill);
    });
  }
}

const MOUTHS: Record<string, { d: string; fill: string }> = {
  smile: { d: "M153 114 Q160 121 167 114", fill: "none" },
  open: { d: "M153 113 Q160 129 167 113Z", fill: "#b8344f" },
  pout: { d: "M157.5 116 Q160 111 162.5 116 Q160 121 157.5 116Z", fill: "#c9566b" },
  flat: { d: "M154 117 L166 117", fill: "none" },
  hmph: { d: "M153 119 Q160 112 167 119", fill: "none" },
};

/** 取出某个角色元素上挂的 Rig（换班动画里用） */
const registry = new WeakMap<HTMLElement, Rig>();
export function attachRig(el: HTMLElement, rig: Rig): void {
  registry.set(el, rig);
}
export function rigOf(el: HTMLElement): Rig | undefined {
  return registry.get(el);
}
