import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { byId, catalog } from "./characters/catalog";
import { renderFigure } from "./characters/render";
import type { CharacterDef } from "./characters/types";
import { runHandover } from "./handover";
import { configureSound, playClash, playClick, playKey } from "./sound";
import type { InputEvent, SettingsPayload } from "./types";

const stage = document.getElementById("stage")!;
const root = document.getElementById("root")!;
const labels = document.getElementById("keylabels")!;
const nameplate = document.getElementById("nameplate")!;
const renameBox = document.getElementById("rename") as HTMLInputElement;

/** 当前坐在键盘前的角色 */
let current: { def: CharacterDef; el: HTMLElement } | null = null;
let settings: SettingsPayload | null = null;
let names = new Map<string, string>();
/** 换班期间忽略输入事件 */
let busy = false;
/** 串行处理切换，避免连续切换时动画叠加 */
let queue: Promise<void> = Promise.resolve();

const PET_W = 320;

// ---------- 外观 ----------

function applyLook(p: SettingsPayload) {
  const k = p.pet_scale / 100;
  root.style.transform = p.mirror
    ? `translate(${PET_W * k}px, 0) scale(${-k}, ${k})`
    : `scale(${k})`;
  document.body.classList.toggle("reduce-motion", p.reduce_motion);
  configureSound({
    key: p.key_sound,
    keyVolume: p.key_volume,
    keyTimbre: p.key_timbre,
    mouse: p.mouse_sound,
    mouseVolume: p.mouse_volume,
    mouseTimbre: p.mouse_timbre,
    clash: p.clash_sound,
  });
}

// ---------- 角色挂载 ----------

function createFigure(def: CharacterDef): HTMLElement {
  const el = document.createElement("div");
  el.className = "figure";
  el.dataset.id = def.id;
  // 拖拽区域挂在角色上，右键由 document 的 contextmenu 统一处理
  el.setAttribute("data-tauri-drag-region", "");
  el.innerHTML = renderFigure(def);
  stage.appendChild(el);
  return el;
}

function part(sel: string): HTMLElement {
  return current!.el.querySelector(sel) as HTMLElement;
}

function resetInputState() {
  held.clear();
  clearTimeout(mouseTimer);
  wiggle = false;
}

let nameplateTimer: number | undefined;
function showNameplate(text: string) {
  nameplate.textContent = text;
  nameplate.classList.add("show");
  clearTimeout(nameplateTimer);
  nameplateTimer = window.setTimeout(() => nameplate.classList.remove("show"), 2500);
}

function nameOf(id: string): string {
  return names.get(id) ?? byId(id).defaultName;
}

// ---------- 切换 ----------

async function apply(p: SettingsPayload) {
  const target = byId(p.character);

  if (!current) {
    const el = createFigure(target);
    current = { def: target, el };
    el.classList.add("seated");
    showNameplate(nameOf(target.id));
    return;
  }

  if (current.def.id === target.id) {
    // 角色没变，只是改名
    showNameplate(nameOf(target.id));
    return;
  }

  busy = true;
  resetInputState();
  const out = current.el;
  const into = createFigure(target);
  showNameplate(nameOf(target.id));
  await runHandover(out, into, {
    instant: !p.transition,
    onConfront: () => {
      playClash();
      stage.classList.add("clashing");
      window.setTimeout(() => stage.classList.remove("clashing"), 3000);
    },
  });
  current = { def: target, el: into };
  busy = false;
}

function enqueue(p: SettingsPayload) {
  queue = queue.then(() => apply(p)).catch((e) => console.error("切换失败", e));
}

// ---------- 自动换班 ----------

let autoTimer: number | undefined;
function scheduleAutoSwitch(p: SettingsPayload) {
  clearInterval(autoTimer);
  autoTimer = undefined;
  if (!p.auto_switch) return;
  autoTimer = window.setInterval(() => {
    const ids = catalog.map((c) => c.id);
    const i = ids.indexOf(settings?.character ?? ids[0]);
    invoke("set_character_cmd", { id: ids[(i + 1) % ids.length] }).catch((e) =>
      console.error("自动换班失败", e),
    );
  }, p.auto_switch_minutes * 60_000);
}

// ---------- 键盘：左右手交替 ----------

let useLeft = true;
const held = new Set<string>();

/** KeyA -> A, Digit1 -> 1, Space -> 空格 ... */
function prettyKey(raw: string): string {
  const table: Record<string, string> = {
    Space: "空格",
    Return: "⏎",
    Backspace: "⌫",
    Tab: "⇥",
    Escape: "Esc",
    ShiftLeft: "⇧",
    ShiftRight: "⇧",
    ControlLeft: "⌃",
    ControlRight: "⌃",
    Alt: "⌥",
    AltGr: "⌥",
    MetaLeft: "⌘",
    MetaRight: "⌘",
    UpArrow: "↑",
    DownArrow: "↓",
    LeftArrow: "←",
    RightArrow: "→",
  };
  if (table[raw]) return table[raw];
  const m = raw.match(/^(?:Key|Num|Kp)?(.+)$/);
  return (m?.[1] ?? raw).replace(/^Digit|^Num/, "");
}

function floatLabel(text: string) {
  const el = document.createElement("div");
  el.className = "keylabel";
  el.textContent = text;
  el.style.left = `${100 + Math.random() * 120}px`;
  labels.appendChild(el);
  el.addEventListener("animationend", () => el.remove());
}

function onKeyDown(key: string | null) {
  const id = key ?? "";
  // 系统自动重复会连续发 key_down，只对首次按下切换手。
  if (!held.has(id)) {
    useLeft = !useLeft;
    playKey(key);
    if (key && settings?.key_bubble) floatLabel(prettyKey(key));
  }
  held.add(id);
  const hand = useLeft ? part(".hand-l") : part(".hand-r");
  const other = useLeft ? part(".hand-r") : part(".hand-l");
  hand.classList.add("down");
  other.classList.remove("down");
  part(".hand-r").classList.remove("on-mouse", "wiggle");
}

function onKeyUp(key: string | null) {
  held.delete(key ?? "");
  if (held.size === 0) {
    part(".hand-l").classList.remove("down");
    part(".hand-r").classList.remove("down");
  }
}

// ---------- 鼠标：右手握鼠标，一段时间无操作后回到键盘 ----------

let mouseTimer: number | undefined;
let wiggle = false;

function onMouseActivity() {
  const handR = part(".hand-r");
  const mouse = part(".mouse");
  handR.classList.remove("down");
  handR.classList.add("on-mouse");
  mouse.classList.add("moving");
  wiggle = !wiggle;
  handR.classList.toggle("wiggle", wiggle);
  clearTimeout(mouseTimer);
  mouseTimer = window.setTimeout(() => {
    handR.classList.remove("on-mouse", "wiggle");
    mouse.classList.remove("moving");
  }, 600);
}

// ---------- 改名 ----------

function openRename() {
  if (!current) return;
  renameBox.value = nameOf(current.def.id);
  renameBox.hidden = false;
  renameBox.focus();
  renameBox.select();
}

function closeRename() {
  renameBox.hidden = true;
}

renameBox.addEventListener("keydown", async (e) => {
  if (e.key === "Enter" && current) {
    const value = renameBox.value;
    closeRename();
    try {
      await invoke("rename_character", { id: current.def.id, name: value });
    } catch (err) {
      console.error("改名失败", err);
    }
  } else if (e.key === "Escape") {
    closeRename();
  }
});
renameBox.addEventListener("blur", closeRename);

// ---------- 启动 ----------

function onPayload(p: SettingsPayload) {
  settings = p;
  names = new Map(p.characters.map((c) => [c.id, c.name]));
  applyLook(p);
  if (p.privacy) labels.replaceChildren();
  scheduleAutoSwitch(p);
  enqueue(p);
}

async function start() {
  // 先订阅再拉取，避免错过启动期间的事件
  await listen<SettingsPayload>("settings-changed", (e) => onPayload(e.payload));
  await listen("rename-request", () => openRename());
  await listen<InputEvent>("input", ({ payload }) => {
    if (busy) return;
    switch (payload.kind) {
      case "key_down":
        return onKeyDown(payload.key);
      case "key_up":
        return onKeyUp(payload.key);
      case "mouse_move":
      case "wheel":
        return onMouseActivity();
      case "mouse_down":
        playClick();
        return onMouseActivity();
      case "mouse_up":
        return onMouseActivity();
    }
  });

  document.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    invoke("show_context_menu").catch((err) => console.error("右键菜单失败", err));
  });

  onPayload(await invoke<SettingsPayload>("get_settings"));
}

start();
