/**
 * 桌宠面前的键盘：按布局生成键帽，可选数字小键盘和键帽刻字。
 * 每个键是 <g class="key" data-k="键码名">，按下时由 main.ts 加上 .pressed 高亮。
 * 键码名与 Rust 推送的 InputEvent.key 一致（rdev::Key 的名字）。
 */

export interface KeyboardOptions {
  /** 60 | 75 | 87 */
  layout: string;
  numpad: boolean;
  legends: boolean;
  mac: boolean;
}

/** [键码名, 宽度(键位单位), 刻字, 高度(行数)]；键码名为空表示空隙 */
type Key = [name: string, w: number, legend?: string, h?: number];
type Row = Key[];

const gap = (w: number): Key => ["", w];
const letters = (s: string): Key[] => [...s].map((c) => [`Key${c}`, 1, c]);

function mods(mac: boolean, compact: boolean): Row {
  const w = compact ? 1 : 1.25;
  return mac
    ? [
        ["ControlLeft", 1.25, "⌃"],
        ["Alt", 1.25, "⌥"],
        ["MetaLeft", 1.25, "⌘"],
        ["Space", 6.25, ""],
        ["MetaRight", w, "⌘"],
        ["AltGr", w, "⌥"],
        ...(compact ? [] : ([["Function", 1.25, "fn"]] as Key[])),
        ["ControlRight", w, "⌃"],
      ]
    : [
        ["ControlLeft", 1.25, "Ctrl"],
        ["MetaLeft", 1.25, "Win"],
        ["Alt", 1.25, "Alt"],
        ["Space", 6.25, ""],
        ["AltGr", w, "Alt"],
        ["MetaRight", w, "Win"],
        ...(compact ? [] : ([["", 1.25]] as Key[])),
        ["ControlRight", w, "Ctrl"],
      ];
}

function mainBlock(mac: boolean): Row[] {
  return [
    [
      ["BackQuote", 1, "`"],
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n): Key => [`Num${n}`, 1, String(n)]),
      ["Minus", 1, "-"],
      ["Equal", 1, "="],
      ["Backspace", 2, "⌫"],
    ],
    [
      ["Tab", 1.5, "⇥"],
      ...letters("QWERTYUIOP"),
      ["LeftBracket", 1, "["],
      ["RightBracket", 1, "]"],
      ["BackSlash", 1.5, "\\"],
    ],
    [
      ["CapsLock", 1.75, "⇪"],
      ...letters("ASDFGHJKL"),
      ["SemiColon", 1, ";"],
      ["Quote", 1, "'"],
      ["Return", 2.25, "⏎"],
    ],
    [
      ["ShiftLeft", 2.25, "⇧"],
      ...letters("ZXCVBNM"),
      ["Comma", 1, ","],
      ["Dot", 1, "."],
      ["Slash", 1, "/"],
      ["ShiftRight", 2.75, "⇧"],
    ],
    mods(mac, false),
  ];
}

const fKeys = (from: number, to: number): Key[] =>
  Array.from({ length: to - from + 1 }, (_, i): Key => [`F${from + i}`, 1, `F${from + i}`]);

function layoutRows(layout: string, mac: boolean): { fRow: Row | null; rows: Row[] } {
  const main = mainBlock(mac);
  if (layout === "75") {
    return {
      fRow: [["Escape", 1, "Esc"], gap(0.25), ...fKeys(1, 12), gap(0.25), ["Delete", 1, "Del"]],
      rows: [
        [...main[0], ["Home", 1, "⇱"]],
        [...main[1], ["PageUp", 1, "⇞"]],
        [...main[2], ["PageDown", 1, "⇟"]],
        [
          ...main[3].slice(0, -1),
          ["ShiftRight", 1.75, "⇧"],
          ["UpArrow", 1, "↑"],
          ["End", 1, "⇲"],
        ],
        [
          ...mods(mac, true),
          ["LeftArrow", 1, "←"],
          ["DownArrow", 1, "↓"],
          ["RightArrow", 1, "→"],
        ],
      ],
    };
  }
  if (layout === "87") {
    return {
      fRow: [
        ["Escape", 1, "Esc"],
        gap(1),
        ...fKeys(1, 4),
        gap(0.5),
        ...fKeys(5, 8),
        gap(0.5),
        ...fKeys(9, 12),
        gap(0.25),
        ["PrintScreen", 1, "PrtSc"],
        ["ScrollLock", 1, "ScrLk"],
        ["Pause", 1, "Pause"],
      ],
      rows: [
        [...main[0], gap(0.25), ["Insert", 1, "Ins"], ["Home", 1, "⇱"], ["PageUp", 1, "⇞"]],
        [...main[1], gap(0.25), ["Delete", 1, "Del"], ["End", 1, "⇲"], ["PageDown", 1, "⇟"]],
        main[2],
        [...main[3], gap(1.25), ["UpArrow", 1, "↑"]],
        [
          ...main[4],
          gap(0.25),
          ["LeftArrow", 1, "←"],
          ["DownArrow", 1, "↓"],
          ["RightArrow", 1, "→"],
        ],
      ],
    };
  }
  return { fRow: null, rows: main };
}

const NUMPAD: Row[] = [
  [["NumLock", 1, "Num"], ["KpDivide", 1, "/"], ["KpMultiply", 1, "*"], ["KpMinus", 1, "-"]],
  [["Kp7", 1, "7"], ["Kp8", 1, "8"], ["Kp9", 1, "9"], ["KpPlus", 1, "+", 2]],
  [["Kp4", 1, "4"], ["Kp5", 1, "5"], ["Kp6", 1, "6"]],
  [["Kp1", 1, "1"], ["Kp2", 1, "2"], ["Kp3", 1, "3"], ["KpReturn", 1, "⏎", 2]],
  [["Kp0", 2, "0"], ["KpDelete", 1, "."]],
];

const rowWidth = (row: Row) => row.reduce((sum, k) => sum + k[1], 0);

import { KB_AREA as AREA } from "./scene";

interface KeyRect {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  legend?: string;
}

/** 按设置算出每个键的位置，绘制和手臂定位共用 */
function layoutKeys(opts: KeyboardOptions): { keys: KeyRect[]; kw: number; kh: number; pad: number } {
  const { fRow, rows } = layoutRows(opts.layout, opts.mac);
  const mainWidth = Math.max(...rows.map(rowWidth), fRow ? rowWidth(fRow) : 0);
  const allRows: Row[] = rows.map((r) => [...r]);
  if (opts.numpad) {
    // 小键盘统一贴在主键区右侧，与主键区的 5 行对齐
    allRows.forEach((row, i) => row.push(gap(mainWidth - rowWidth(row) + 0.25), ...NUMPAD[i]));
  }
  const grid: Row[] = fRow ? [fRow, ...allRows] : allRows;
  const totalU = Math.max(...grid.map(rowWidth));
  const kw = AREA.w / totalU;
  const kh = AREA.h / grid.length;
  const pad = Math.min(kw, kh) * 0.09;
  const keys: KeyRect[] = [];
  grid.forEach((row, r) => {
    let u = 0;
    for (const [name, w, legend, h = 1] of row) {
      if (name) {
        const w2 = w * kw - pad * 2;
        const h2 = h * kh - pad * 2;
        // 键盘是给坐在桌子对面的角色用的：整体转 180°，空格键靠近角色，字母 Q 行在她的左手边
        keys.push({
          name,
          x: 2 * AREA.x + AREA.w - (AREA.x + u * kw + pad) - w2,
          y: 2 * AREA.y + AREA.h - (AREA.y + r * kh + pad) - h2,
          w: w2,
          h: h2,
          legend,
        });
      }
      u += w;
    }
  });
  return { keys, kw, kh, pad };
}

export function renderKeyboard(opts: KeyboardOptions, capFill: string, legendFill: string): string {
  const { keys, kw, kh, pad } = layoutKeys(opts);
  return keys
    .map(({ name, x, y, w, h, legend }) => {
      let text = "";
      if (opts.legends && legend) {
        const size = Math.min(kw, kh) * 0.62 * Math.min(1, 1.6 / [...legend].length);
        // 键盘转了 180°，刻字也跟着转，朝向坐在对面的角色
        const cx = (x + w / 2).toFixed(2);
        const cy = (y + h / 2).toFixed(2);
        text = `<text x="${cx}" y="${cy}" transform="rotate(180 ${cx} ${cy})" font-size="${size.toFixed(2)}" fill="${legendFill}" text-anchor="middle" dominant-baseline="central">${escapeXml(legend)}</text>`;
      }
      return `<g class="key" data-k="${name}"><rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${(pad * 1.3).toFixed(2)}" fill="${capFill}"/>${text}</g>`;
    })
    .join("");
}

/** 每个键的中心点，用于让手落到真正按下的键上 */
export function keyCenters(opts: KeyboardOptions): Map<string, [number, number]> {
  const m = new Map<string, [number, number]>();
  for (const k of layoutKeys(opts).keys) m.set(k.name, [k.x + k.w / 2, k.y + k.h / 2]);
  return m;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);
}

export function keyElements(root: ParentNode, key: string): NodeListOf<Element> {
  return root.querySelectorAll(`.key[data-k="${CSS.escape(key)}"]`);
}
