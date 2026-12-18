import type { KeyboardOptions } from "./keyboard";
import { renderFigure } from "./figure";
import { Rig, attachRig } from "./rig";
import type { CharacterDef } from "./types";

export interface Mounted {
  def: CharacterDef;
  el: HTMLElement;
  rig: Rig;
}

/** 生成角色 SVG 并挂上骨骼动画 */
export function mountFigure(
  parent: HTMLElement,
  def: CharacterDef,
  kb: KeyboardOptions,
  seated = true,
): Mounted {
  const el = document.createElement("div");
  el.className = "figure";
  el.dataset.id = def.id;
  // 拖拽区域挂在角色上，右键由 document 的 contextmenu 统一处理
  el.setAttribute("data-tauri-drag-region", "");
  el.innerHTML = renderFigure(def, kb);
  parent.appendChild(el);
  const rig = new Rig(el, def, kb, seated);
  attachRig(el, rig);
  return { def, el, rig };
}
