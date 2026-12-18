/**
 * 把角色定义渲染成一张 320x470 的 SVG（全身，坐在高脚凳上）。
 *
 * 骨骼分段都带 data-j 标记，由 rig.ts 在每帧设置变换：
 *   torso 躯干  head 头  hairBack 后发  skirt 裙子
 *   armL/R 上臂 → foreL/R 前臂 → handL/R 手
 *   legL/R 大腿 → shinL/R 小腿 → footL/R 脚
 * 其余 class 给 CSS 用：.stool 凳子与桌腿  .desk 桌面（坐下或打碟时出现） .kb 键盘 .dj 打碟台 .phones 耳机 .mouse 鼠标
 */
import { shade } from "./color";
import { buildOutfit, fillOf, type Ctx, type Parts } from "./garments";
import { hairParts } from "./hair";
import { renderKeyboard, type KeyboardOptions } from "./keyboard";
import {
  CX,
  DECK_L,
  DECK_R,
  DESK,
  GROUND,
  H_FULL,
  KB_AREA,
  MOUSE_POS,
  W,
  geoFor,
  shoulderJoint,
  type Geo,
} from "./scene";
import { capsule, f, torsoBand } from "./shapes";
import type { CharacterDef, GlassesStyle, Palette } from "./types";

let counter = 0;

export function renderFigure(d: CharacterDef, kb: KeyboardOptions): string {
  const g = geoFor(d.build);
  const p = d.palette;
  const ctx: Ctx = { g, skin: p.skin, uid: `f${counter++}`, defs: [], n: 0 };
  const o = buildOutfit(ctx, d.outfit, d.accessories);
  const hair = hairParts(d.hair, d.fringe, p, p.outfitAccent);
  const skinShade = shade(p.skin, -0.08);

  /** 按穿着顺序拼接某个骨骼段上的所有衣物 */
  const stack = (slot: keyof Parts, order: (keyof typeof o)[]): string =>
    order.map((k) => o[k][slot] ?? "").join("");
  const WEAR: (keyof typeof o)[] = ["legwear", "bottom", "top", "layer", "shoes", "acc"];

  const leg = (side: "L" | "R"): string => {
    const x = side === "L" ? CX - g.legX : CX + g.legX;
    const toe = side === "L" ? 1 : -1;
    return `
  <g data-j="leg${side}" data-hx="${f(x)}">
    <g data-j="thigh${side}"><path d="${capsule(g.thigh, g.thighW[0], g.thighW[1])}" fill="${p.skin}"/>${stack("thigh", WEAR)}</g>
    <g data-j="shin${side}">
      <g data-j="shinShape${side}"><path d="${capsule(g.shin, g.shinW[0], g.shinW[1])}" fill="${p.skin}"/>${stack("shin", WEAR)}</g>
      <g data-j="foot${side}" data-toe="${toe}">${stack("foot", WEAR)}</g>
    </g>
  </g>`;
  };

  const arm = (side: "L" | "R"): string => {
    const [sx, sy] = shoulderJoint(g, side === "L" ? "l" : "r");
    const [u0, u1, f0, f1] = g.armW;
    return `
  <g data-j="arm${side}" data-sx="${f(sx)}" data-sy="${f(sy)}">
    <path d="${capsule(g.ua, u0, u1)}" fill="${p.skin}"/>${stack("upper", WEAR)}
    <g data-j="fore${side}">
      <path d="${capsule(g.fa, f0, f1)}" fill="${p.skin}"/>${stack("fore", WEAR)}${side === "L" ? stack("foreL", WEAR) : ""}
      <g data-j="hand${side}"><ellipse cx="0" cy="5" rx="7.4" ry="9.4" fill="${p.skin}"/><path d="M-3,10 Q0,14 3,10" stroke="${skinShade}" stroke-width="1" fill="none"/></g>
    </g>
  </g>`;
  };

  const torsoSkin = `<path d="${torsoBand(g, 118, g.pelvisY + 8)}" fill="${p.skin}"/><ellipse cx="${CX}" cy="137" rx="12" ry="5" fill="${skinShade}" opacity="0.55"/>`;

  return `
<svg viewBox="0 0 ${W} ${H_FULL}" xmlns="http://www.w3.org/2000/svg">
  <defs>${ctx.defs.join("")}</defs>
  <ellipse class="shadow" cx="${CX}" cy="${GROUND + 4}" rx="76" ry="9" fill="#000" opacity="0.16"/>
  ${stool(g, p)}
  <g data-j="hairBack" data-hs="${g.hs}"><g class="hs">${hair.back}</g></g>
  ${leg("L")}${leg("R")}
  <g data-j="torso">
    ${o.top.torsoBack ?? ""}${o.layer.torsoBack ?? ""}
    ${torsoSkin}
    ${o.bottom.torso ?? ""}
    <g data-j="skirt">${o.bottom.skirt ?? ""}</g>
    ${o.top.torso ?? ""}${o.layer.torso ?? ""}${o.acc.torso ?? ""}
    ${o.top.collar ?? ""}${o.layer.collar ?? ""}${o.acc.collar ?? ""}
  </g>
  <g data-j="head" data-hs="${g.hs}"><g class="hs">
    ${face(d, p)}
    ${hair.front}
    ${o.acc.head ?? ""}
    ${phones(p)}
  </g></g>
  <g class="desk">${desk(p, kb)}</g>
  <g class="mouse" data-j="mouse">${mouse(p)}</g>
  ${arm("L")}${arm("R")}
</svg>`;
}

/** 只重新生成键盘（布局、小键盘、刻字设置变化时使用） */
export function renderKeys(d: CharacterDef, kb: KeyboardOptions): string {
  return renderKeyboard(kb, d.palette.keyCap, d.palette.deskBase);
}

// ---------------------------------------------------------------- 场景

function stool(g: Geo, p: Palette): string {
  const seatY = g.pelvisY + 9;
  const metal = shade(p.deskBase, 0.1);
  const cushion = shade(p.outfitAccent, -0.05);
  let legs = "";
  for (const dx of [-50, -25, 25, 50]) {
    legs += `<line x1="${CX}" y1="${GROUND - 24}" x2="${CX + dx}" y2="${GROUND}" stroke="${metal}" stroke-width="4" stroke-linecap="round"/>`;
  }
  const deskLeg = (x: number) =>
    `<rect x="${x}" y="${DESK.y + DESK.h - 4}" width="8" height="${GROUND - DESK.y - DESK.h + 4}" rx="3" fill="${shade(p.deskBase, -0.12)}"/>`;
  return `
  <g class="stool">
    ${deskLeg(DESK.x + 8)}${deskLeg(DESK.x + DESK.w - 16)}
    <rect x="${CX - 3}" y="${seatY}" width="6" height="${GROUND - 24 - seatY}" fill="${metal}"/>
    ${legs}
    <ellipse cx="${CX}" cy="${seatY + 2}" rx="46" ry="11" fill="${shade(cushion, -0.18)}"/>
    <ellipse cx="${CX}" cy="${seatY - 1}" rx="46" ry="10" fill="${cushion}"/>
  </g>`;
}

/** 鼠标：和键盘一样朝向角色，按键一端对着画面前方（观众），手握的后端靠近角色 */
function mouse(p: Palette): string {
  const { x, y } = MOUSE_POS;
  return `
    <rect x="${x - 11}" y="${y - 16}" width="22" height="32" rx="10" fill="${p.keyCap}" stroke="${p.deskBase}" stroke-width="2"/>
    <path d="M${x - 10} ${y + 5} H${x + 10} M${x} ${y + 5} V${y + 15}" stroke="${p.deskBase}" stroke-width="1.5" fill="none"/>
    <rect x="${x - 2}" y="${y - 3}" width="4" height="8" rx="2" fill="${p.deskBase}"/>`;
}

function desk(p: Palette, kb: KeyboardOptions): string {
  const top = shade(p.deskBase, 0.12);
  return `
    <rect x="${DESK.x}" y="${DESK.y}" width="${DESK.w}" height="${DESK.h}" rx="9" fill="${p.deskBase}"/>
    <rect x="${DESK.x}" y="${DESK.y}" width="${DESK.w}" height="7" rx="3.5" fill="${top}"/>
    <rect x="${KB_AREA.x - 4}" y="${DESK.y + 2}" width="${KB_AREA.w + 8}" height="${DESK.h - 4}" rx="7" fill="${shade(p.deskBase, -0.06)}"/>
    <g class="kb">${renderKeyboard(kb, p.keyCap, p.deskBase)}</g>
    ${djDeck(p)}`;
}

/** 打碟台：两个唱盘 + 中间的混音器 */
function djDeck(p: Palette): string {
  const platter = (c: { x: number; y: number }) => `
      <g class="platter" style="transform-origin: ${c.x}px ${c.y}px">
        <circle cx="${c.x}" cy="${c.y}" r="19" fill="#1f1a24"/>
        <circle cx="${c.x}" cy="${c.y}" r="12" fill="#2d2633"/>
        <circle cx="${c.x}" cy="${c.y}" r="4" fill="${p.outfitAccent}"/>
        <rect x="${c.x - 1}" y="${c.y - 18}" width="2" height="8" fill="#e8e0ee"/>
      </g>`;
  return `
    <g class="dj">
      ${platter(DECK_L)}
      ${platter(DECK_R)}
      <rect x="140" y="232" width="40" height="34" rx="4" fill="#2d2633"/>
      <rect x="148" y="238" width="4" height="20" rx="2" fill="${p.keyCap}"/>
      <rect x="158" y="238" width="4" height="20" rx="2" fill="${p.keyCap}"/>
      <rect x="168" y="238" width="4" height="20" rx="2" fill="${p.keyCap}"/>
      <circle class="dj-led" cx="160" cy="262" r="2" fill="${p.outfitAccent}"/>
    </g>`;
}

function phones(p: Palette): string {
  return `
    <g class="phones">
      <path d="M118 92 C118 40 202 40 202 92" stroke="${p.deskBase}" stroke-width="6" fill="none" stroke-linecap="round"/>
      <rect x="110" y="84" width="14" height="24" rx="6" fill="${p.outfitAccent}"/>
      <rect x="196" y="84" width="14" height="24" rx="6" fill="${p.outfitAccent}"/>
    </g>`;
}

// ---------------------------------------------------------------- 脸

function face(d: CharacterDef, p: Palette): string {
  const eye = (x: number, side: "l" | "r") => {
    const lash = side === "l" ? "M-5 -4 L-8.5 -6.5 M-5.4 -1.5 L-9 -2.6" : "M5 -4 L8.5 -6.5 M5.4 -1.5 L9 -2.6";
    return `
    <g data-eye="${side}" transform="translate(${x} 96)">
      <g class="eye-open"><ellipse rx="4.2" ry="6.2" fill="${p.eye}"/><circle cx="1.5" cy="-2.2" r="1.5" fill="#fff"/><circle cx="-1.2" cy="2.4" r="0.9" fill="#fff" opacity="0.7"/></g>
      <path class="eye-happy" d="M-6 2 Q0 -6.5 6 2" stroke="${p.eye}" stroke-width="2.4" fill="none" stroke-linecap="round" style="display:none"/>
      <path d="${lash}" stroke="${p.eye}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    </g>`;
  };
  const brow = (x: number, side: "l" | "r") =>
    `<path data-brow="${side}" d="M${x - 7} 83 Q${x} 79 ${x + 7} 83" stroke="${p.hairShade}" stroke-width="2.2" fill="none" stroke-linecap="round" transform="rotate(0 ${x} 82)"/>`;
  return `
    <ellipse cx="160" cy="92" rx="38" ry="42" fill="${p.skin}"/>
    <ellipse cx="140" cy="108" rx="7.5" ry="4.2" fill="#ff8fa3" opacity="0.28"/>
    <ellipse cx="180" cy="108" rx="7.5" ry="4.2" fill="#ff8fa3" opacity="0.28"/>
    ${eye(146, "l")}${eye(174, "r")}
    ${brow(146, "l")}${brow(174, "r")}
    <path class="mouth" d="M153 114 Q160 121 167 114" stroke="${p.lip ?? "#c9566b"}" stroke-width="${p.lip ? 3 : 2.4}" fill="none" stroke-linecap="round"/>
    ${d.glasses ? glasses(d.glasses) : ""}`;
}

function glasses(style: GlassesStyle): string {
  switch (style) {
    case "black":
      return `<g fill="none" stroke="#25252f" stroke-width="2.8"><rect x="134" y="86" width="24" height="19" rx="5"/><rect x="162" y="86" width="24" height="19" rx="5"/><path d="M158 94 L162 94"/></g>`;
    case "round":
      return `<g fill="none" stroke="#6b4a3a" stroke-width="2.4"><circle cx="146" cy="96" r="10.5"/><circle cx="174" cy="96" r="10.5"/><path d="M156.5 95 L163.5 95"/></g>`;
    default:
      return `<g fill="none" stroke="#8a8aa6" stroke-width="1.5"><circle cx="146" cy="96" r="9.5"/><circle cx="174" cy="96" r="9.5"/><path d="M155.5 95 L164.5 95"/></g>`;
  }
}

export { fillOf };
