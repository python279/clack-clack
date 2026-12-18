import { CX, type Geo } from "./scene";

/** 数字格式化，减小 SVG 体积 */
export const f = (n: number): string => (Math.round(n * 10) / 10).toString();
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 躯干在高度 y 处的半宽，关键点之间平滑插值 */
export function halfWidth(g: Geo, y: number, grow = 0): number {
  const p = g.profile;
  if (y <= p[0][0]) return p[0][1] + grow;
  for (let i = 1; i < p.length; i++) {
    if (y <= p[i][0]) {
      const [y0, w0] = p[i - 1];
      const [y1, w1] = p[i];
      const t = (y - y0) / (y1 - y0);
      const s = t * t * (3 - 2 * t);
      return lerp(w0, w1, s) + grow;
    }
  }
  return p[p.length - 1][1] + grow;
}

/**
 * 躯干上 y0~y1 的一段衣料，轮廓跟随身体。
 * sag > 0 时上沿向下凹成领口（吊带、V 领等）。
 */
export function torsoBand(g: Geo, y0: number, y1: number, grow = 0, sag = 0): string {
  const ys: number[] = [];
  for (let y = y0; y < y1; y += 3) ys.push(y);
  ys.push(y1);
  const left = ys.map((y) => `${f(CX - halfWidth(g, y, grow))},${f(y)}`);
  const right = [...ys].reverse().map((y) => `${f(CX + halfWidth(g, y, grow))},${f(y)}`);
  const close = sag ? `Q${CX},${f(y0 + 2 * sag)} ${left[0]}Z` : "Z";
  return `M${left.join(" L")} L${right.join(" L")} ${close}`;
}

/** 肢体局部坐标（原点在关节，向下延伸）中 f0~f1 段的梯形，可选下端圆头 */
export function limbBand(
  len: number,
  w0: number,
  w1: number,
  f0 = 0,
  f1 = 1,
  grow = 0,
  roundEnd = false,
): string {
  const y0 = len * f0;
  const y1 = len * f1;
  const wa = lerp(w0, w1, f0) + grow;
  const wb = lerp(w0, w1, f1) + grow;
  const bottom = roundEnd
    ? `A${f(wb / 2)},${f(wb / 2)} 0 0 0 ${f(wb / 2)},${f(y1)}`
    : `L${f(wb / 2)},${f(y1)}`;
  return `M${f(-wa / 2)},${f(y0)} L${f(-wb / 2)},${f(y1)} ${bottom} L${f(wa / 2)},${f(y0)}Z`;
}

/** 两端圆头的肢体（关节处互相盖住，不出现缝隙） */
export function capsule(len: number, w0: number, w1: number): string {
  return (
    `M${f(w0 / 2)},0 A${f(w0 / 2)},${f(w0 / 2)} 0 0 0 ${f(-w0 / 2)},0 ` +
    `L${f(-w1 / 2)},${f(len)} A${f(w1 / 2)},${f(w1 / 2)} 0 0 0 ${f(w1 / 2)},${f(len)}Z`
  );
}
