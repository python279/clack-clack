/**
 * 服装模板：每件衣服是一个函数，输入体型几何和颜色，输出贴在各骨骼段上的 SVG 片段。
 * 片段的坐标系：
 *   torso / skirt / collar：画布坐标（躯干组）
 *   upper / fore：原点在关节，向下延伸（上臂 / 前臂）
 *   thigh / shin / foot：原点在髋 / 膝 / 踝，向下延伸
 */
import { mix, shade } from "./color";
import { CX, type Geo } from "./scene";
import { capsule, f, halfWidth, limbBand, torsoBand } from "./shapes";
import type {
  Accessory,
  BottomSpec,
  LayerSpec,
  LegwearSpec,
  ShoeSpec,
  Sleeve,
  Tint,
  TopSpec,
} from "./types";

export interface Parts {
  /** 躯干后面（兜帽） */
  torsoBack?: string;
  torso?: string;
  collar?: string;
  /** 裙子，单独成组，随坐下压缩 */
  skirt?: string;
  upper?: string;
  fore?: string;
  thigh?: string;
  shin?: string;
  foot?: string;
  /** 只在左前臂（手表） */
  foreL?: string;
  head?: string;
}

export interface Ctx {
  g: Geo;
  skin: string;
  uid: string;
  defs: string[];
  n: number;
}

/** 返回 fill 值；带图案时在 defs 里登记一个 pattern */
export function fillOf(c: Ctx, t: Tint): string {
  if (!t.pattern || t.pattern === "solid") return t.color;
  const id = `${c.uid}-p${c.n++}`;
  const c2 = t.color2 ?? shade(t.color, -0.25);
  let body = "";
  let size = 8;
  if (t.pattern === "stripe") {
    body = `<rect width="8" height="8" fill="${t.color}"/><rect width="8" height="3" fill="${c2}"/>`;
  } else if (t.pattern === "plaid") {
    size = 12;
    body =
      `<rect width="12" height="12" fill="${t.color}"/>` +
      `<rect width="12" height="4" fill="${c2}" opacity="0.55"/>` +
      `<rect width="4" height="12" fill="${c2}" opacity="0.55"/>` +
      `<rect x="9" width="1.5" height="12" fill="#fff" opacity="0.35"/>` +
      `<rect y="9" width="12" height="1.5" fill="#fff" opacity="0.35"/>`;
  } else {
    body = `<rect width="8" height="8" fill="${t.color}"/><circle cx="4" cy="4" r="1.6" fill="${c2}"/>`;
  }
  c.defs.push(
    `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${body}</pattern>`,
  );
  return `url(#${id})`;
}

const hemY = (g: Geo, hem: TopSpec["hem"] = "waist"): number =>
  hem === "crop"
    ? g.chestY + (g.waistY - g.chestY) * 0.55
    : hem === "hip"
      ? g.pelvisY + 2
      : g.waistY + 6;

// ---------------------------------------------------------------- 袖子

function sleeves(c: Ctx, kind: Sleeve, fill: string, cuff?: string, grow = 1.8): Parts {
  if (kind === "none") return {};
  const { g } = c;
  const [u0, u1, f0, f1] = g.armW;
  const end = kind === "short" ? 0.6 : 1;
  const shoulder = `<circle cx="0" cy="0" r="${f((u0 + grow) / 2)}" fill="${fill}"/>`;
  const upper = shoulder + `<path d="${limbBand(g.ua, u0, u1, 0, end, grow)}" fill="${fill}"/>`;
  // 前臂顶端的圆头：盖住皮肤做的肘部圆，否则袖子在肘部会露出一块皮肤
  const elbow = `<path d="M${f(-(f0 + grow * 0.8) / 2)},0 A${f((f0 + grow * 0.8) / 2)},${f((f0 + grow * 0.8) / 2)} 0 0 1 ${f((f0 + grow * 0.8) / 2)},0Z" fill="${fill}"/>`;
  let fore = "";
  if (kind === "three") fore = elbow + `<path d="${limbBand(g.fa, f0, f1, 0, 0.42, grow * 0.8)}" fill="${fill}"/>`;
  if (kind === "long") {
    fore = elbow + `<path d="${limbBand(g.fa, f0, f1, 0, 1, grow * 0.8)}" fill="${fill}"/>`;
    if (cuff) fore += `<path d="${limbBand(g.fa, f0, f1, 0.86, 1, grow * 0.8 + 0.6)}" fill="${cuff}"/>`;
  }
  const upperCuff =
    kind === "short" && cuff
      ? `<path d="${limbBand(g.ua, u0, u1, end - 0.1, end, grow + 0.4)}" fill="${cuff}"/>`
      : "";
  return { upper: upper + upperCuff, fore };
}

// ---------------------------------------------------------------- 上装

function bowTie(cx: number, y: number, color: string): string {
  return (
    `<path d="M${cx},${y} L${cx - 13},${y - 6} L${cx - 13},${y + 7}Z" fill="${color}"/>` +
    `<path d="M${cx},${y} L${cx + 13},${y - 6} L${cx + 13},${y + 7}Z" fill="${color}"/>` +
    `<path d="M${cx - 3},${y + 4} L${cx - 7},${y + 22} L${cx},${y + 17}Z" fill="${shade(color, -0.12)}"/>` +
    `<path d="M${cx + 3},${y + 4} L${cx + 7},${y + 22} L${cx},${y + 17}Z" fill="${shade(color, -0.12)}"/>` +
    `<circle cx="${cx}" cy="${y}" r="3.4" fill="${shade(color, -0.22)}"/>`
  );
}

function top(c: Ctx, t: TopSpec): Parts {
  const { g } = c;
  const fill = fillOf(c, t);
  const hem = hemY(g, t.hem);
  const dark = shade(t.color, -0.16);
  const trim = t.trim ?? shade(t.color, 0.55);
  const sl = sleeves(c, t.sleeve, fill, t.kind === "shirt" || t.kind === "qipao" ? trim : undefined);

  switch (t.kind) {
    case "shirt": {
      const col = t.trim ?? "#ffffff";
      const buttons = Array.from({ length: 6 }, (_, i) => 172 + i * 13)
        .filter((y) => y < hem - 4)
        .map((y) => `<circle cx="${CX}" cy="${y}" r="1.3" fill="${shade(t.color, 0.6)}"/>`)
        .join("");
      return {
        ...sl,
        torso:
          `<path d="${torsoBand(g, 148, hem, 1)}" fill="${fill}"/>` +
          `<path d="M${CX - 9},148 L${CX + 9},148 L${CX},168Z" fill="${c.skin}"/>` +
          `<line x1="${CX}" y1="168" x2="${CX}" y2="${f(hem)}" stroke="${dark}" stroke-width="1" opacity="0.5"/>` +
          buttons,
        collar:
          `<path d="M${CX - 1},152 L${CX - 17},147 L${CX - 15},163 L${CX - 3},158Z" fill="${col}"/>` +
          `<path d="M${CX + 1},152 L${CX + 17},147 L${CX + 15},163 L${CX + 3},158Z" fill="${col}"/>` +
          (t.tie ? bowTie(CX, 160, t.tie) : ""),
      };
    }
    case "knit": {
      return {
        ...sl,
        torso:
          `<path d="${torsoBand(g, 148, hem, 1.4)}" fill="${fill}"/>` +
          `<ellipse cx="${CX}" cy="148" rx="11" ry="7" fill="${c.skin}"/>` +
          `<path d="${torsoBand(g, hem - 5, hem, 1.4)}" fill="${dark}"/>`,
        collar: `<ellipse cx="${CX}" cy="148" rx="12.5" ry="8" fill="none" stroke="${dark}" stroke-width="3"/>`,
      };
    }
    case "vest": {
      // 背心套在衬衫外：先画衬衫，再画背心
      const under = t.under ?? "#ffffff";
      const ush = sleeves(c, t.sleeve === "none" ? "long" : t.sleeve, under, shade(under, -0.06));
      return {
        ...ush,
        torso:
          `<path d="${torsoBand(g, 148, hem, 0.8)}" fill="${under}"/>` +
          `<path d="${torsoBand(g, 150, hem, 1.2)}" fill="${fill}"/>` +
          `<path d="M${CX - 15},150 L${CX},176 L${CX + 15},150Z" fill="${under}"/>` +
          `<line x1="${CX}" y1="176" x2="${CX}" y2="${f(hem)}" stroke="${dark}" stroke-width="1.2" opacity="0.6"/>` +
          `<rect x="${CX - 22}" y="${f(hem - 22)}" width="14" height="11" rx="2" fill="${dark}" opacity="0.35"/>` +
          `<rect x="${CX + 8}" y="${f(hem - 22)}" width="14" height="11" rx="2" fill="${dark}" opacity="0.35"/>`,
        collar:
          `<path d="M${CX - 1},152 L${CX - 15},148 L${CX - 13},160 L${CX - 3},157Z" fill="${under}"/>` +
          `<path d="M${CX + 1},152 L${CX + 15},148 L${CX + 13},160 L${CX + 3},157Z" fill="${under}"/>`,
      };
    }
    case "hoodie": {
      return {
        ...sl,
        torsoBack: `<ellipse cx="${CX}" cy="146" rx="27" ry="15" fill="${shade(t.color, -0.12)}"/>`,
        torso:
          `<path d="${torsoBand(g, 148, hem, 2)}" fill="${fill}"/>` +
          `<path d="${torsoBand(g, hem - 6, hem, 2)}" fill="${dark}"/>` +
          `<ellipse cx="${CX}" cy="149" rx="14" ry="9" fill="${c.skin}"/>`,
        collar:
          `<path d="M${CX - 16},148 Q${CX},166 ${CX + 16},148" fill="none" stroke="${dark}" stroke-width="3"/>` +
          `<line x1="${CX - 7}" y1="160" x2="${CX - 8}" y2="182" stroke="${shade(t.color, 0.6)}" stroke-width="1.6"/>` +
          `<line x1="${CX + 7}" y1="160" x2="${CX + 8}" y2="182" stroke="${shade(t.color, 0.6)}" stroke-width="1.6"/>` +
          `<circle cx="${CX - 8}" cy="183" r="2" fill="${shade(t.color, 0.6)}"/><circle cx="${CX + 8}" cy="183" r="2" fill="${shade(t.color, 0.6)}"/>`,
      };
    }
    case "turtleneck": {
      return {
        ...sl,
        torso: `<path d="${torsoBand(g, 146, hem, 1.2)}" fill="${fill}"/>`,
        collar:
          `<rect x="${CX - 13}" y="124" width="26" height="26" rx="9" fill="${fill}"/>` +
          `<path d="M${CX - 12},134 Q${CX},139 ${CX + 12},134 M${CX - 12},141 Q${CX},146 ${CX + 12},141" fill="none" stroke="${dark}" stroke-width="1.2" opacity="0.5"/>`,
      };
    }
    case "camisole": {
      const lace = t.trim ?? shade(t.color, 0.5);
      return {
        torso:
          `<path d="${torsoBand(g, 172, hem, 0.6, 9)}" fill="${fill}"/>` +
          `<path d="M${CX - halfWidth(g, 172, 0.6)},172 Q${CX},${190} ${CX + halfWidth(g, 172, 0.6)},172" fill="none" stroke="${lace}" stroke-width="2"/>` +
          `<path d="M${CX - 17},149 L${CX - 15},176" stroke="${fill}" stroke-width="4" stroke-linecap="round"/>` +
          `<path d="M${CX + 17},149 L${CX + 15},176" stroke="${fill}" stroke-width="4" stroke-linecap="round"/>`,
      };
    }
    case "qipao": {
      return {
        ...sl,
        torso:
          `<path d="${torsoBand(g, 146, hem, 1)}" fill="${fill}"/>` +
          `<path d="M${CX - 9},150 Q${CX + 4},158 ${CX + 17},170" fill="none" stroke="${trim}" stroke-width="2"/>` +
          `<circle cx="${CX + 6}" cy="158" r="2" fill="${trim}"/><circle cx="${CX + 12}" cy="165" r="2" fill="${trim}"/>`,
        collar:
          `<rect x="${CX - 11}" y="128" width="22" height="22" rx="6" fill="${fill}"/>` +
          `<rect x="${CX - 11}" y="128" width="22" height="22" rx="6" fill="none" stroke="${trim}" stroke-width="1.6"/>`,
      };
    }
  }
}

// ---------------------------------------------------------------- 外套

function layer(c: Ctx, l: LayerSpec, inner: string): Parts {
  const { g } = c;
  const fill = fillOf(c, l);
  const hem = g.pelvisY + 4;
  const dark = shade(l.color, -0.18);
  const lap = l.trim ?? shade(l.color, 0.12);
  const sl = sleeves(c, l.sleeve, fill, dark, 2.4);
  const body = `<path d="${torsoBand(g, 147, hem, 2.4)}" fill="${fill}"/>`;

  if (l.kind === "blazer") {
    const open = l.open !== false;
    const reveal = open
      ? `<path d="M${CX - 9},150 L${CX + 9},150 L${CX + 5},${f(hem)} L${CX - 5},${f(hem)}Z" fill="${inner}"/>`
      : "";
    const lapels =
      `<path d="M${CX - 9},150 L${CX - 25},155 L${CX - 11},${open ? 190 : 178}Z" fill="${lap}"/>` +
      `<path d="M${CX + 9},150 L${CX + 25},155 L${CX + 11},${open ? 190 : 178}Z" fill="${lap}"/>` +
      (open
        ? `<path d="M${CX - 5},${f(hem)} L${CX - 9},150 M${CX + 5},${f(hem)} L${CX + 9},150" stroke="${dark}" stroke-width="1.2"/>`
        : `<line x1="${CX}" y1="178" x2="${CX}" y2="${f(hem)}" stroke="${dark}" stroke-width="1.2"/><circle cx="${CX - 3}" cy="196" r="1.8" fill="${dark}"/><circle cx="${CX - 3}" cy="212" r="1.8" fill="${dark}"/>`);
    return {
      ...sl,
      torso: body + reveal,
      collar: lapels + `<path d="M${CX - 22},152 Q${CX - 28},146 ${CX - 12},148" fill="${lap}"/>`,
    };
  }
  if (l.kind === "cardigan") {
    const reveal = `<path d="M${CX - 13},148 L${CX + 13},148 L${CX + 7},${f(hem)} L${CX - 7},${f(hem)}Z" fill="${inner}"/>`;
    return {
      ...sl,
      torso:
        body +
        reveal +
        `<path d="M${CX - 13},148 L${CX - 7},${f(hem)} M${CX + 13},148 L${CX + 7},${f(hem)}" stroke="${dark}" stroke-width="3"/>` +
        `<path d="${torsoBand(g, hem - 6, hem, 2.4)}" fill="${dark}"/>`,
    };
  }
  // jacket：拉链夹克
  return {
    ...sl,
    torso:
      body +
      `<path d="M${CX - 13},148 L${CX + 13},148 L${CX + 6},${f(hem)} L${CX - 6},${f(hem)}Z" fill="${inner}"/>` +
      `<path d="${torsoBand(g, hem - 7, hem, 2.4)}" fill="${dark}"/>`,
    collar:
      `<path d="M${CX - 12},147 L${CX - 16},158 L${CX - 4},152Z" fill="${dark}"/>` +
      `<path d="M${CX + 12},147 L${CX + 16},158 L${CX + 4},152Z" fill="${dark}"/>` +
      `<line x1="${CX - 5}" y1="152" x2="${CX - 6}" y2="${f(hem)}" stroke="${shade(l.color, 0.5)}" stroke-width="1.4"/>`,
  };
}

// ---------------------------------------------------------------- 下装

const DEFAULT_LEN: Partial<Record<BottomSpec["kind"], number>> = {
  pencil: 0.95,
  mini: 0.42,
  pleated: 0.62,
  long: 1.9,
};

/** 裙长（像素，站立时）。非裙装返回 0 */
export function skirtLength(g: Geo, b: BottomSpec): number {
  if (b.kind !== "pencil" && b.kind !== "mini" && b.kind !== "pleated" && b.kind !== "long") return 0;
  const frac = b.length ?? DEFAULT_LEN[b.kind]!;
  return frac <= 1 ? g.thigh * frac : g.thigh + (frac - 1) * g.shin;
}

/** 坐下后裙摆相对站立时缩短到多少（腿被透视压缩） */
export function skirtSeatRatio(g: Geo, b: BottomSpec): number {
  const len = skirtLength(g, b);
  if (!len) return 1;
  const seated =
    len <= g.thigh ? len * g.seatThigh * 1.15 : g.thigh * g.seatThigh * 1.1 + (len - g.thigh);
  return seated / len;
}

function bottom(c: Ctx, b: BottomSpec): Parts {
  const { g } = c;
  const fill = fillOf(c, b);
  const dark = shade(b.color, -0.2);
  const belt = b.trim ?? shade(b.color, -0.3);
  const hip = `<path d="${torsoBand(g, g.waistY - 2, g.pelvisY + 8, 1.2)}" fill="${fill}"/>`;
  const waistBand = `<path d="${torsoBand(g, g.waistY - 3, g.waistY + 3, 1.4)}" fill="${belt}"/>`;

  if (b.kind === "pencil" || b.kind === "mini" || b.kind === "pleated" || b.kind === "long") {
    const len = skirtLength(g, b);
    const y0 = g.waistY - 3;
    const yh = g.pelvisY + len;
    const wTop = halfWidth(g, y0, 1.4);
    const wHip = halfWidth(g, g.pelvisY, 2.2);
    const hemW =
      b.kind === "pencil" ? g.hipW * 0.86 : b.kind === "mini" ? g.hipW + 9 : g.hipW + (b.kind === "long" ? 14 : 17);
    const path =
      `M${f(CX - wTop)},${f(y0)} L${f(CX + wTop)},${f(y0)} ` +
      `C${f(CX + wHip + 2)},${f(g.pelvisY - 12)} ${f(CX + hemW)},${f(yh - len * 0.35)} ${f(CX + hemW)},${f(yh)} ` +
      `Q${CX},${f(yh + 5)} ${f(CX - hemW)},${f(yh)} ` +
      `C${f(CX - hemW)},${f(yh - len * 0.35)} ${f(CX - wHip - 2)},${f(g.pelvisY - 12)} ${f(CX - wTop)},${f(y0)}Z`;
    let pleats = "";
    if (b.kind === "pleated" || b.kind === "long") {
      for (let k = -3; k <= 3; k++) {
        pleats += `<line x1="${f(CX + (k * wTop) / 3.2)}" y1="${f(y0 + 8)}" x2="${f(CX + (k * hemW) / 3.1)}" y2="${f(yh + 2)}" stroke="${dark}" stroke-width="1.2" opacity="0.4"/>`;
      }
    }
    if (b.kind === "pencil") {
      pleats += `<line x1="${CX}" y1="${f(g.pelvisY + 4)}" x2="${CX}" y2="${f(yh)}" stroke="${dark}" stroke-width="1" opacity="0.35"/>`;
    }
    const hemLine = `<path d="M${f(CX - hemW)},${f(yh - 2)} Q${CX},${f(yh + 3)} ${f(CX + hemW)},${f(yh - 2)}" fill="none" stroke="${dark}" stroke-width="2" opacity="0.5"/>`;
    return { torso: waistBand, skirt: `<path d="${path}" fill="${fill}"/>${pleats}${hemLine}` };
  }

  // 裤装
  const tw = g.thighW;
  const sw = g.shinW;
  const wide = b.kind === "wide";
  const grow = wide ? 6 : b.kind === "shorts" ? 3 : 3.2;
  const thighEnd = b.kind === "shorts" ? 0.58 : 1;
  const thighPart =
    `<path d="M${f(-(tw[0] + grow) / 2)},0 A${f((tw[0] + grow) / 2)},${f((tw[0] + grow) / 2)} 0 0 1 ${f((tw[0] + grow) / 2)},0Z" fill="${fill}"/>` +
    `<path d="${limbBand(g.thigh, tw[0], tw[1], 0, thighEnd, grow)}" fill="${fill}"/>` +
    (b.kind === "cargo"
      ? `<rect x="${f(-tw[0] / 2 - 2)}" y="${f(g.thigh * 0.32)}" width="${f(tw[0] * 0.5)}" height="${f(g.thigh * 0.3)}" rx="2" fill="${dark}" opacity="0.4"/>`
      : "") +
    (b.kind === "shorts"
      ? `<path d="${limbBand(g.thigh, tw[0], tw[1], 0.52, 0.58, grow + 0.5)}" fill="${dark}" opacity="0.5"/>`
      : "");
  let shinPart = "";
  if (b.kind !== "shorts") {
    const top = sw[0] + (wide ? 9 : 4);
    const bot = sw[1] + (wide ? 17 : 5);
    shinPart =
      // 顶端圆头盖住皮肤做的膝盖圆，翘腿时不会在裤腿上方露出一块皮肤
      `<path d="M${f(-top / 2)},0 A${f(top / 2)},${f(top / 2)} 0 0 1 ${f(top / 2)},0Z" fill="${fill}"/>` +
      `<path d="M${f(-top / 2)},0 L${f(-bot / 2)},${f(g.shin * 0.97)} L${f(bot / 2)},${f(g.shin * 0.97)} L${f(top / 2)},0Z" fill="${fill}"/>` +
      `<path d="M${f(-bot / 2)},${f(g.shin * 0.9)} L${f(-bot / 2)},${f(g.shin * 0.97)} L${f(bot / 2)},${f(g.shin * 0.97)} L${f(bot / 2)},${f(g.shin * 0.9)}Z" fill="${dark}" opacity="0.35"/>`;
  }
  return { torso: hip + waistBand, thigh: thighPart, shin: shinPart };
}

// ---------------------------------------------------------------- 袜子

function legwear(c: Ctx, w: LegwearSpec): Parts {
  const { g } = c;
  const tw = g.thighW;
  const sw = g.shinW;
  /** 小腿顶端的圆头：盖住皮肤做的膝盖圆，否则裤袜在膝盖处会露出一块皮肤 */
  const cap = (col: string, grow: number, opacity = 1) => {
    const r = (sw[0] + grow) / 2;
    return `<path d="M${f(-r)},0 A${f(r)},${f(r)} 0 0 1 ${f(r)},0Z" fill="${col}" opacity="${opacity}"/>`;
  };
  /** 大腿顶端（髋关节）的圆头：盖住皮肤做的圆，腿向外摆时不会在裙子旁边露出一块皮肤 */
  const hip = (col: string, grow: number, opacity = 1) => {
    const r = (tw[0] + grow) / 2;
    return `<path d="M${f(-r)},0 A${f(r)},${f(r)} 0 0 1 ${f(r)},0Z" fill="${col}" opacity="${opacity}"/>`;
  };
  switch (w.kind) {
    case "bare":
      return {};
    case "sheer": {
      const col = w.color ?? "#b98a64";
      return {
        thigh: `<path d="${limbBand(g.thigh, tw[0], tw[1], 0, 1, 0.6)}" fill="${col}" opacity="0.4"/>` + hip(col, 0.6, 0.4),
        shin: `<path d="${limbBand(g.shin, sw[0], sw[1], 0, 1, 0.6)}" fill="${col}" opacity="0.4"/>` + cap(col, 0.6, 0.4),
      };
    }
    case "black": {
      const col = w.color ?? "#18141d";
      const shine = (len: number, w0: number, w1: number) =>
        `<path d="${limbBand(len, w0 * 0.3, w1 * 0.3, 0.1, 0.9, 0)}" fill="#fff" opacity="0.12" transform="translate(-3 0)"/>`;
      return {
        thigh:
          `<path d="${limbBand(g.thigh, tw[0], tw[1], 0, 1, 0.7)}" fill="${col}" opacity="0.97"/>` +
          hip(col, 0.7, 0.97) +
          shine(g.thigh, tw[0], tw[1]),
        shin:
          `<path d="${limbBand(g.shin, sw[0], sw[1], 0, 1, 0.7)}" fill="${col}" opacity="0.97"/>` +
          cap(col, 0.7, 0.97) +
          shine(g.shin, sw[0], sw[1]),
        foot: `<ellipse cx="0" cy="5" rx="7.5" ry="8" fill="${col}" opacity="0.97"/>`,
      };
    }
    case "tights": {
      const col = w.color ?? "#2b2530";
      return {
        thigh: `<path d="${limbBand(g.thigh, tw[0], tw[1], 0, 1, 0.8)}" fill="${col}"/>` + hip(col, 0.8),
        shin: `<path d="${limbBand(g.shin, sw[0], sw[1], 0, 1, 0.8)}" fill="${col}"/>` + cap(col, 0.8),
        foot: `<ellipse cx="0" cy="5" rx="7.5" ry="8" fill="${col}"/>`,
      };
    }
    case "overknee": {
      const col = w.color ?? "#ffffff";
      const trim = w.trim ?? shade(col, -0.22);
      return {
        thigh:
          `<path d="${limbBand(g.thigh, tw[0], tw[1], 0.5, 1, 1)}" fill="${col}"/>` +
          `<path d="${limbBand(g.thigh, tw[0], tw[1], 0.5, 0.58, 1.6)}" fill="${trim}"/>`,
        shin:
          `<path d="${limbBand(g.shin, sw[0], sw[1], 0, 1, 1)}" fill="${col}"/>` +
          cap(col, 1) +
          `<path d="${limbBand(g.shin, sw[0], sw[1], 0.72, 0.8, 1.2)}" fill="${trim}"/>`,
        foot: `<ellipse cx="0" cy="5" rx="7.5" ry="8" fill="${col}"/>`,
      };
    }
    case "socks": {
      const col = w.color ?? "#ffffff";
      const trim = w.trim ?? shade(col, -0.2);
      return {
        shin:
          `<path d="${limbBand(g.shin, sw[0], sw[1], 0.76, 1, 1.4)}" fill="${col}"/>` +
          `<path d="${limbBand(g.shin, sw[0], sw[1], 0.76, 0.82, 1.8)}" fill="${trim}"/>`,
        foot: `<ellipse cx="0" cy="5" rx="7.5" ry="8" fill="${col}"/>`,
      };
    }
  }
}

// ---------------------------------------------------------------- 鞋

function shoes(c: Ctx, s: ShoeSpec): Parts {
  const { g } = c;
  const sw = g.shinW;
  const dark = shade(s.color, -0.28);
  const accent = s.accent ?? shade(s.color, 0.5);
  switch (s.kind) {
    case "sneaker":
      return {
        foot:
          `<rect x="-13" y="6" width="26" height="6.5" rx="3.2" fill="${accent}"/>` +
          `<path d="M-11,6 C-12,-2 -6,-3 0,-3 C6,-3 12,-2 11,6Z" fill="${s.color}"/>` +
          `<ellipse cx="0" cy="6" rx="8" ry="3.2" fill="${shade(s.color, 0.25)}"/>` +
          `<path d="M-3,-1 L3,1 M-3,2 L3,4" stroke="${accent}" stroke-width="1.2"/>`,
      };
    case "loafer":
      return {
        foot:
          `<path d="M-10,-2 C-12,6 -10,11 0,11 C10,11 12,6 10,-2Z" fill="${s.color}"/>` +
          `<rect x="-6" y="3" width="12" height="3" rx="1.4" fill="${accent}"/>`,
      };
    case "heels":
      return {
        foot:
          `<path d="M-7,-2 L7,-2 L8,6 L0,15 L-8,6Z" fill="${s.color}"/>` +
          `<path d="M-7,-1 L7,-1" stroke="${accent}" stroke-width="2.4"/>` +
          `<path d="M-8,6 L0,15 L8,6" fill="none" stroke="${dark}" stroke-width="1.4"/>`,
      };
    case "platform":
      return {
        foot:
          `<rect x="-14" y="5" width="28" height="10" rx="4" fill="${accent}"/>` +
          `<path d="M-11,5 C-12,-3 -6,-4 0,-4 C6,-4 12,-3 11,5Z" fill="${s.color}"/>` +
          `<rect x="-14" y="9" width="28" height="2.4" fill="${dark}" opacity="0.5"/>`,
      };
    case "boots":
      return {
        shin:
          `<path d="${limbBand(g.shin, sw[0], sw[1], 0.42, 1, 2.8)}" fill="${s.color}"/>` +
          `<path d="${limbBand(g.shin, sw[0], sw[1], 0.42, 0.5, 3.6)}" fill="${accent}"/>`,
        foot:
          `<path d="M-10,-4 C-14,6 -10,11 0,11 C10,11 14,6 10,-4Z" fill="${s.color}"/>` +
          `<rect x="-13" y="8" width="26" height="4" rx="2" fill="${dark}"/>`,
      };
    case "mary":
      return {
        foot:
          `<path d="M-10,-1 C-12,7 -9,11 0,11 C9,11 12,7 10,-1Z" fill="${s.color}"/>` +
          `<path d="M-9,2 L9,2" stroke="${accent}" stroke-width="2"/><circle cx="0" cy="2" r="1.8" fill="${accent}"/>`,
      };
    case "flats":
      return {
        foot:
          `<path d="M-9,-1 C-11,6 -7,10 0,12 C7,10 11,6 9,-1Z" fill="${s.color}"/>` +
          `<path d="M-9,0 Q0,5 9,0" fill="none" stroke="${accent}" stroke-width="1.4"/>`,
      };
  }
}

// ---------------------------------------------------------------- 配饰

export function accessories(c: Ctx, list: Accessory[]): Parts {
  const out = { torso: "", head: "", foreL: "", collar: "" };
  for (const a of list) {
    const col = a.color;
    const dark = shade(col, -0.25);
    switch (a.kind) {
      case "earrings":
        out.head +=
          `<circle cx="121" cy="108" r="2.6" fill="${col}"/><circle cx="199" cy="108" r="2.6" fill="${col}"/>` +
          `<path d="M121,110 L121,117 M199,110 L199,117" stroke="${col}" stroke-width="1.2"/>` +
          `<circle cx="121" cy="118.5" r="2.2" fill="${col}"/><circle cx="199" cy="118.5" r="2.2" fill="${col}"/>`;
        break;
      case "hairpin": {
        const x = a.side === "r" ? 190 : 130;
        out.head += `<g transform="rotate(${a.side === "r" ? 25 : -25} ${x} 66)"><rect x="${x - 9}" y="63" width="18" height="5" rx="2" fill="${col}"/><rect x="${x - 9}" y="63" width="18" height="2" rx="1" fill="#fff" opacity="0.4"/></g>`;
        break;
      }
      case "bow":
        out.head +=
          `<path d="M160,50 L140,40 L140,60Z" fill="${col}"/><path d="M160,50 L180,40 L180,60Z" fill="${col}"/>` +
          `<circle cx="160" cy="50" r="4.5" fill="${dark}"/>`;
        break;
      case "choker":
        out.collar += `<path d="M${CX - 11},139 Q${CX},148 ${CX + 11},139" fill="none" stroke="${col}" stroke-width="3.4"/><circle cx="${CX}" cy="146" r="2.2" fill="${shade(col, 0.5)}"/>`;
        break;
      case "necklace":
        out.collar += `<path d="M${CX - 12},146 Q${CX},172 ${CX + 12},146" fill="none" stroke="${shade(col, -0.1)}" stroke-width="1.2"/><circle cx="${CX}" cy="165" r="3" fill="${col}"/>`;
        break;
      case "badge":
        out.collar +=
          `<path d="M${CX - 11},147 L${CX - 5},189 M${CX + 11},147 L${CX + 5},189" stroke="${col}" stroke-width="2.2"/>` +
          `<rect x="${CX - 12}" y="189" width="24" height="17" rx="2.5" fill="#fff" stroke="${col}" stroke-width="1.4"/>` +
          `<rect x="${CX - 8}" y="193" width="9" height="9" rx="1" fill="${col}" opacity="0.5"/><line x1="${CX + 3}" y1="195" x2="${CX + 9}" y2="195" stroke="${col}"/><line x1="${CX + 3}" y1="199" x2="${CX + 8}" y2="199" stroke="${col}"/>`;
        break;
      case "scarf":
        out.collar +=
          `<path d="M${CX - 16},142 Q${CX},158 ${CX + 16},142 L${CX + 14},152 Q${CX},166 ${CX - 14},152Z" fill="${col}"/>` +
          `<path d="M${CX + 6},156 L${CX + 16},190 L${CX + 6},186Z" fill="${dark}"/>`;
        break;
      case "watch":
        out.foreL += `<rect x="-6.4" y="${f(c.g.fa - 14)}" width="12.8" height="5.4" rx="2" fill="${col}"/><circle cx="0" cy="${f(c.g.fa - 11.3)}" r="2.2" fill="${shade(col, 0.5)}"/>`;
        break;
      case "headphones":
        // 常驻耳机：Party Time 的耳机由 figure.ts 单独绘制
        out.head +=
          `<path d="M118,92 C118,44 202,44 202,92" stroke="${dark}" stroke-width="5" fill="none" stroke-linecap="round"/>` +
          `<rect x="110" y="84" width="14" height="24" rx="6" fill="${col}"/><rect x="196" y="84" width="14" height="24" rx="6" fill="${col}"/>`;
        break;
    }
  }
  return out;
}

// ---------------------------------------------------------------- 汇总

export interface OutfitParts {
  top: Parts;
  layer: Parts;
  bottom: Parts;
  legwear: Parts;
  shoes: Parts;
  acc: Parts;
}

export function buildOutfit(
  c: Ctx,
  o: {
    top: TopSpec;
    layer?: LayerSpec;
    bottom: BottomSpec;
    legwear: LegwearSpec;
    shoes: ShoeSpec;
  },
  acc: Accessory[],
): OutfitParts {
  return {
    top: top(c, o.top),
    layer: o.layer ? layer(c, o.layer, o.top.kind === "camisole" ? o.top.color : fillOf(c, o.top)) : {},
    bottom: bottom(c, o.bottom),
    legwear: legwear(c, o.legwear),
    shoes: shoes(c, o.shoes),
    acc: accessories(c, acc),
  };
}

export { capsule, mix };
