/**
 * 开发用：把某个角色的半身像做成应用图标的 SVG（1024x1024，macOS Big Sur 风格圆角方块）。
 * 打开 /icon.html?id=xuejie，页面上显示图标，window.iconSvg 是完整 SVG 文本；
 * 把它存成 icon.svg，用 `qlmanage -t -s 1024 -o . icon.svg` 转成 PNG，再 `npx tauri icon icon.svg.png`。
 */
import { byId } from "../characters/catalog";
import { renderFigure } from "../characters/figure";
import { shade } from "../characters/color";

const id = new URLSearchParams(location.search).get("id") ?? "xuejie";
const def = byId(id);
const p = def.palette;

const holder = document.createElement("div");
holder.innerHTML = renderFigure(def, { layout: "60", numpad: false, legends: false, mac: true });
const svg = holder.querySelector("svg")!;
// 只留人，去掉桌凳、阴影、打碟台
svg.querySelectorAll(".stool, .desk, .mouse, .shadow, .dj, .phones").forEach((n) => n.remove());
// 站直、手自然下垂：不经过 Rig，骨骼段保持默认姿势，但手臂默认是竖直向下的，需要放到肩膀上
const g = svg.querySelectorAll<SVGElement>("[data-j]");
const by = (n: string) => [...g].find((e) => e.dataset.j === n)!;
for (const side of ["L", "R"]) {
  const arm = by(`arm${side}`);
  const sx = arm.dataset.sx;
  const sy = arm.dataset.sy;
  const sign = side === "L" ? 1 : -1;
  arm.setAttribute("transform", `translate(${sx} ${sy}) rotate(${sign * 8})`);
  by(`fore${side}`).setAttribute("transform", `translate(0 56) rotate(${sign * -4})`);
  by(`hand${side}`).setAttribute("transform", "translate(0 54)");
}
for (const key of ["head", "hairBack"]) {
  const hs = by(key).dataset.hs;
  const inner = by(key).querySelector(".hs");
  if (hs && inner) inner.setAttribute("transform", `translate(160 138) scale(${hs}) translate(-160 -138)`);
}
const inner = svg.innerHTML;
const defs = "";

const full = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${shade(p.outfitAccent, 0.55)}"/>
      <stop offset="1" stop-color="${shade(p.outfitAccent, 0.1)}"/>
    </linearGradient>
    <clipPath id="clip"><rect x="100" y="100" width="824" height="824" rx="185"/></clipPath>
  </defs>
  ${defs}
  <rect x="100" y="100" width="824" height="824" rx="185" fill="url(#bg)"/>
  <g clip-path="url(#clip)">
    <svg x="100" y="100" width="824" height="824" viewBox="${new URLSearchParams(location.search).get("vb") ?? "30 20 260 260"}">${inner}</svg>
  </g>
</svg>`;

(window as unknown as { iconSvg: string }).iconSvg = full;
document.body.innerHTML = full.replace('width="1024" height="1024"', 'width="512" height="512"');
