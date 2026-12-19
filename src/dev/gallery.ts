/// <reference types="vite/client" />
/**
 * 开发用画廊：把所有角色用同一个姿势排成一排，方便检查造型和动画。
 * 打开 http://localhost:1430/gallery.html?pose=sit|type|mouse|stand|walk|confront|party|dj（可用逗号组合）&only=xuejie,lanlan&scale=0.5
 * 不在 vite 的构建入口里，不会打进发布包。
 */
import "../styles.css";
import { catalog } from "../characters/catalog";
import { mountFigure } from "../characters/mount";

const q = new URLSearchParams(location.search);
const poses = (q.get("pose") ?? "sit").split(","); // 可以用逗号同时展示多个姿势
const only = q.get("only")?.split(",");
const scale = Number(q.get("scale") ?? 0.55);
const view = q.get("view"); // half

document.documentElement.style.cssText = "overflow:auto;height:auto";
document.body.style.cssText =
  "overflow:auto;height:auto;background:#e9e4ee;display:flex;flex-wrap:wrap;gap:8px;padding:8px;margin:0;";

const kb = { layout: "60" as const, numpad: false, legends: true, mac: true };
const hands = ["KeyA", "KeyS", "KeyD", "KeyJ", "KeyK", "KeyL", "Space", "KeyG", "KeyH"];

for (const def of catalog) for (const pose of poses) {
  if (only && !only.includes(def.id)) continue;
  const cell = document.createElement("div");
  const H = view === "half" ? 275 : 470;
  cell.style.cssText = `position:relative;width:${320 * scale}px;height:${H * scale}px;background:#f6f2f9;border-radius:8px;overflow:hidden`;
  const root = document.createElement("div");
  root.id = "root";
  root.style.cssText = `position:absolute;left:0;top:0;width:320px;height:${H}px;transform:scale(${scale});transform-origin:0 0`;
  if (pose === "dj" || pose === "party") root.classList.add("party", "playing");
  const stage = document.createElement("div");
  stage.id = "stage";
  root.appendChild(stage);
  cell.appendChild(root);
  const tag = document.createElement("div");
  tag.textContent = `${def.defaultName} · ${def.persona}`;
  tag.style.cssText = "position:absolute;left:4px;top:2px;font:11px sans-serif;color:#555;z-index:2";
  cell.appendChild(tag);
  document.body.appendChild(cell);

  const standing = ["stand", "walk", "confront", "party", "dj"].includes(pose);
  const m = mountFigure(stage, def, kb, !standing);
  if (view === "half") m.el.querySelector("svg")!.setAttribute("viewBox", "0 0 320 275");
  const r = m.rig;
  if (pose === "walk") r.walking = true;
  if (pose === "confront") r.confront = true;
  if (pose === "party" || pose === "dj") {
    r.setParty(true);
    r.setPlaying(true);
    setInterval(() => r.beat(), 480);
  }
  if (pose === "type") {
    let i = 0;
    setInterval(() => {
      const k = hands[(i++ * 7) % hands.length];
      r.keyDown(k);
      setTimeout(() => r.keyUp(k), 90);
    }, 140);
  }
  if (pose === "mouse") setInterval(() => r.mouse(), 300);
}
