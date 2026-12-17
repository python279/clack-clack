import type { CharacterDef, HairStyle } from "./types";

/**
 * 把角色定义渲染成一段 320x260 的 SVG。
 *
 * 每个角色的 SVG 都包含这些 class，供 main.ts 和 CSS 使用：
 *   .body  身体   .head  头   .desk  键盘   .mouse  鼠标
 *   .hand-l 左手  .hand-r 右手
 */
export function renderFigure(d: CharacterDef): string {
  const p = d.palette;
  return `
<svg viewBox="0 0 320 260" xmlns="http://www.w3.org/2000/svg">
  ${hairBack(d.hair, p.hair, p.hairShade, p.outfitAccent)}
  <g class="body">
    <path d="M104 200 C104 160 130 148 160 148 C190 148 216 160 216 200Z" fill="${p.outfit}"/>
    <path d="M146 150 L160 172 L174 150Z" fill="${p.outfitAccent}"/>
  </g>
  <g class="head">
    <rect x="150" y="128" width="20" height="26" rx="8" fill="${p.skin}"/>
    <ellipse cx="160" cy="92" rx="38" ry="42" fill="${p.skin}"/>
    ${hairFront(p.hair, p.hairShade)}
    <ellipse cx="146" cy="96" rx="4" ry="6" fill="${p.eye}"/>
    <ellipse cx="174" cy="96" rx="4" ry="6" fill="${p.eye}"/>
    <circle cx="147.5" cy="94" r="1.4" fill="#fff"/>
    <circle cx="175.5" cy="94" r="1.4" fill="#fff"/>
    <path d="M153 114 Q160 120 167 114" stroke="#c9566b" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    ${d.glasses ? glasses() : ""}
  </g>
  <g class="desk">
    <rect x="62" y="186" width="196" height="52" rx="8" fill="${p.deskBase}"/>
    ${keys(p.keyCap)}
  </g>
  <g class="mouse"><rect x="268" y="204" width="22" height="32" rx="10" fill="${p.keyCap}" stroke="${p.deskBase}" stroke-width="2"/></g>
  <g class="hand-l"><ellipse cx="124" cy="196" rx="16" ry="11" fill="${p.skin}"/></g>
  <g class="hand-r"><ellipse cx="196" cy="196" rx="16" ry="11" fill="${p.skin}"/></g>
</svg>`;
}

function hairBack(style: HairStyle, hair: string, shade: string, accent: string): string {
  switch (style) {
    case "long":
      return `<path d="M96 70 C90 140 92 175 108 190 L212 190 C228 175 230 140 224 70 C220 25 100 25 96 70Z" fill="${hair}"/>`;
    case "bob":
      return `<path d="M118 50 C100 60 96 110 102 136 L218 136 C224 110 220 60 202 50 C185 36 135 36 118 50Z" fill="${hair}"/>`;
    case "twin":
      return `
  <path d="M130 70 C112 80 106 100 108 124 C110 150 118 162 126 170 L138 150 C128 130 128 108 136 90Z" fill="${hair}"/>
  <path d="M190 70 C208 80 214 100 212 124 C210 150 202 162 194 170 L182 150 C192 130 192 108 184 90Z" fill="${hair}"/>
  <circle cx="132" cy="72" r="6" fill="${accent}"/>
  <circle cx="188" cy="72" r="6" fill="${accent}"/>
  <path d="M116 110 C118 130 122 146 128 160" stroke="${shade}" stroke-width="3" fill="none" opacity="0.4"/>
  <path d="M204 110 C202 130 198 146 192 160" stroke="${shade}" stroke-width="3" fill="none" opacity="0.4"/>`;
  }
}

function hairFront(hair: string, shade: string): string {
  return `
    <path d="M122 88 C124 52 150 44 160 44 C178 44 198 56 198 88 C186 76 176 66 160 62 C146 68 132 78 122 88Z" fill="${hair}"/>
    <path d="M160 62 C176 66 186 76 198 88 C196 74 186 60 170 52 Z" fill="${shade}" opacity="0.5"/>`;
}

function glasses(): string {
  return `
    <g fill="none" stroke="#3b3b4f" stroke-width="2">
      <circle cx="146" cy="96" r="9"/>
      <circle cx="174" cy="96" r="9"/>
      <path d="M155 96 L165 96"/>
    </g>`;
}

function keys(fill: string): string {
  const rects: string[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 10; col++) {
      rects.push(
        `<rect x="${72 + col * 17.5}" y="${196 + row * 13}" width="14" height="10" rx="2" fill="${fill}"/>`,
      );
    }
  }
  return rects.join("");
}
