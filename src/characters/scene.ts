import type { Build } from "./types";

/** 画布与场景常量（逻辑像素，100% 缩放时）。 */
export const W = 320;
export const H_FULL = 470;
/** 半身模式只显示到桌面和腿的上缘 */
export const H_HALF = 275;
export const CX = 160;
export const GROUND = 442;

/** 桌面：高桌 + 高脚凳，桌面在腰部以上，腿从桌下露出来 */
export const DESK = { x: 36, y: 222, w: 248, h: 52 };
/** 键盘区域（在桌面内） */
/** 键盘往角色的左手边（画面右侧）挪了一点，给画面左侧的鼠标留出空间 */
export const KB_AREA = { x: 80, y: 226, w: 188, h: 44 };
/** 鼠标在角色的右手边，也就是画面左侧（角色面朝观众） */
export const MOUSE_POS = { x: 54, y: 250 };
/** 打碟台两个唱盘的圆心 */
export const DECK_L = { x: 104, y: 248 };
export const DECK_R = { x: 216, y: 248 };

/** 躯干轮廓关键点：[y, 半宽] */
type Profile = [number, number][];

export interface Geo {
  build: Build;
  /** 头部缩放（以颈根为中心） */
  hs: number;
  /** 肩关节离中线的距离 */
  sw: number;
  chestW: number;
  waistW: number;
  hipW: number;
  shoulderY: number;
  chestY: number;
  waistY: number;
  pelvisY: number;
  ua: number;
  fa: number;
  /** 上臂/前臂宽度：[上臂上, 上臂下, 前臂上, 前臂下] */
  armW: [number, number, number, number];
  thigh: number;
  shin: number;
  footH: number;
  /** 腿关节离中线的距离 */
  legX: number;
  thighW: [number, number];
  shinW: [number, number];
  /** 坐下时大腿因透视缩短到多少 */
  seatThigh: number;
  profile: Profile;
}

const SHOULDER_Y = 150;
const THIGH0 = 78;
const SHIN0 = 84;
const FOOT_H = 11;

interface Spec {
  hs: number;
  ls: number;
  sw: number;
  chestW: number;
  waistW: number;
  hipW: number;
  legX: number;
  thighW: [number, number];
  shinW: [number, number];
}

const SPECS: Record<Build, Spec> = {
  girl: { hs: 1.0, ls: 0.92, sw: 27, chestW: 27, waistW: 23, hipW: 28, legX: 12, thighW: [24, 18], shinW: [17, 11] },
  youth: { hs: 0.96, ls: 1.0, sw: 28, chestW: 29, waistW: 22, hipW: 30, legX: 13, thighW: [26, 18], shinW: [17, 11] },
  mature: { hs: 0.91, ls: 1.1, sw: 30, chestW: 31, waistW: 21, hipW: 32, legX: 14, thighW: [27, 18], shinW: [17, 10.5] },
};

const cache = new Map<Build, Geo>();

export function geoFor(build: Build): Geo {
  const hit = cache.get(build);
  if (hit) return hit;
  const s = SPECS[build];
  const thigh = THIGH0 * s.ls;
  const shin = SHIN0 * s.ls;
  const pelvisY = GROUND - FOOT_H - thigh - shin;
  const waistY = SHOULDER_Y + (pelvisY - SHOULDER_Y) * 0.6;
  const chestY = SHOULDER_Y + (waistY - SHOULDER_Y) * 0.4;
  const profile: Profile = [
    [118, 10],
    [143, 11],
    [SHOULDER_Y, s.sw * 0.55],
    [SHOULDER_Y + 7, s.sw * 0.95],
    [SHOULDER_Y + 16, s.sw],
    [chestY, s.chestW],
    [waistY, s.waistW],
    [pelvisY - 14, s.hipW * 0.97],
    [pelvisY + 8, s.hipW],
  ];
  const geo: Geo = {
    build,
    hs: s.hs,
    sw: s.sw,
    chestW: s.chestW,
    waistW: s.waistW,
    hipW: s.hipW,
    shoulderY: SHOULDER_Y,
    chestY,
    waistY,
    pelvisY,
    ua: 56,
    fa: 54,
    armW: [15, 12, 12, 9],
    thigh,
    shin,
    footH: FOOT_H,
    legX: s.legX,
    thighW: s.thighW,
    shinW: s.shinW,
    seatThigh: 0.42,
    profile,
  };
  cache.set(build, geo);
  return geo;
}

/** 肩关节的位置（躯干局部坐标） */
export function shoulderJoint(g: Geo, side: "l" | "r"): [number, number] {
  const dx = g.sw - 5;
  return [side === "l" ? CX - dx : CX + dx, g.shoulderY + 10];
}
