import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { byId, catalog } from "./characters/catalog";
import { keyElements, type KeyboardOptions } from "./characters/keyboard";
import { renderFigure, renderKeys } from "./characters/render";
import type { CharacterDef } from "./characters/types";
import { runHandover } from "./handover";
import { setLang, t } from "./i18n";
import { configureSound, playClash, playClick, playKey, setMuted } from "./sound";
import type { InputEvent, PartyEvent, SettingsPayload, SystemState } from "./types";

const stage = document.getElementById("stage")!;
const root = document.getElementById("root")!;
const labels = document.getElementById("keylabels")!;
const nameplate = document.getElementById("nameplate")!;
const lights = document.getElementById("lights")!;
const renameBox = document.getElementById("rename") as HTMLInputElement;

/** 当前坐在键盘前的角色 */
let current: { def: CharacterDef; el: HTMLElement } | null = null;
let settings: SettingsPayload | null = null;
let names = new Map<string, string>();
let system: SystemState = { fullscreen: false, video: false };
/** 换班期间忽略输入事件 */
let busy = false;
/** 串行处理切换，避免连续切换时动画叠加 */
let queue: Promise<void> = Promise.resolve();

const PET_W = 320;
const LIVE_BG: Record<string, string> = { green: "#00ff00", blue: "#0047bb", magenta: "#ff00ff" };

// ---------- 外观 ----------

function applyLook(p: SettingsPayload) {
  const k = p.pet_scale / 100;
  root.style.transform = p.mirror
    ? `translate(${PET_W * k}px, 0) scale(${-k}, ${k})`
    : `scale(${k})`;
  document.body.classList.toggle("reduce-motion", p.reduce_motion);
  document.body.style.background =
    p.live_bg === "none" ? "" : p.live_bg === "custom" ? p.live_bg_color : LIVE_BG[p.live_bg];
  configureSound({
    key: p.key_sound,
    keyVolume: p.key_volume,
    keyTimbre: p.key_timbre,
    mouse: p.mouse_sound,
    mouseVolume: p.mouse_volume,
    mouseTimbre: p.mouse_timbre,
    clash: p.clash_sound,
  });
  applyMute();
  renameBox.placeholder = t("输入新名字，回车保存");
}

function applyMute() {
  setMuted(!!settings?.video_mute && (system.video || system.fullscreen));
}

function keyboardOptions(p: SettingsPayload | null): KeyboardOptions {
  return {
    layout: p?.kb_layout ?? "60",
    numpad: p?.numpad ?? false,
    legends: p?.keycap_legends ?? true,
    mac: (p?.platform ?? "macos") === "macos",
  };
}

let kbSignature = "";
/** 键盘设置变了就重新生成所有角色的键盘 */
function applyKeyboard(p: SettingsPayload) {
  const kb = keyboardOptions(p);
  const sig = JSON.stringify(kb);
  if (sig === kbSignature) return;
  kbSignature = sig;
  stage.querySelectorAll<HTMLElement>(".figure").forEach((el) => {
    const def = byId(el.dataset.id!);
    el.querySelector(".kb")!.innerHTML = renderKeys(def, kb);
  });
}

// ---------- 角色挂载 ----------

function createFigure(def: CharacterDef): HTMLElement {
  const el = document.createElement("div");
  el.className = "figure";
  el.dataset.id = def.id;
  // 拖拽区域挂在角色上，右键由 document 的 contextmenu 统一处理
  el.setAttribute("data-tauri-drag-region", "");
  el.innerHTML = renderFigure(def, keyboardOptions(settings));
  stage.appendChild(el);
  return el;
}

function part(sel: string): HTMLElement {
  return current!.el.querySelector(sel) as HTMLElement;
}

function resetInputState() {
  held.clear();
  clearTimeout(mouseTimer);
  clearTimeout(keyWatchdog);
  wiggle = false;
  if (!current) return;
  current.el.querySelectorAll(".key.pressed").forEach((k) => k.classList.remove("pressed"));
  part(".hand-l").classList.remove("down", "up");
  part(".hand-r").classList.remove("down", "up", "on-mouse", "wiggle");
}

let nameplateTimer: number | undefined;
function showNameplate(text: string, ms = 2500) {
  nameplate.textContent = text;
  nameplate.classList.add("show");
  clearTimeout(nameplateTimer);
  nameplateTimer = window.setTimeout(() => nameplate.classList.remove("show"), ms);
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
let autoSignature = "";
function scheduleAutoSwitch(p: SettingsPayload) {
  // 只在开关或间隔变化时重置计时，避免其他设置变化导致永远等不到换班
  const sig = `${p.auto_switch}:${p.auto_switch_minutes}`;
  if (sig === autoSignature) return;
  autoSignature = sig;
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
/** 漏掉 key_up（例如监听被系统临时停用）时，过一会儿自动松手 */
let keyWatchdog: number | undefined;

/** KeyA -> A, Num1 -> 1, Space -> 空格 ... */
function prettyKey(raw: string): string {
  const table: Record<string, string> = {
    Space: t("空格"),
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
  return m?.[1] ?? raw;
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
  if (key) keyElements(current!.el, key).forEach((k) => k.classList.add("pressed"));
  const hand = useLeft ? part(".hand-l") : part(".hand-r");
  const other = useLeft ? part(".hand-r") : part(".hand-l");
  hand.classList.add("down");
  other.classList.remove("down");
  part(".hand-r").classList.remove("on-mouse", "wiggle");
  clearTimeout(keyWatchdog);
  keyWatchdog = window.setTimeout(resetInputState, 3000);
}

function onKeyUp(key: string | null) {
  if (key) {
    held.delete(key);
    keyElements(current!.el, key).forEach((k) => k.classList.remove("pressed"));
  } else {
    // 隐私模式或密码保护期间不带键名，无法知道松开的是哪个键，全部松开
    held.clear();
    current!.el.querySelectorAll(".key.pressed").forEach((k) => k.classList.remove("pressed"));
  }
  if (held.size === 0) {
    clearTimeout(keyWatchdog);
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

// ---------- Party Time：跟着系统音乐打碟 ----------

let partyMode = false;
let quietTimer: number | undefined;
let beatHand = false;

function applyParty(p: SettingsPayload) {
  const on = p.stage_mode === "party";
  if (on !== partyMode) {
    partyMode = on;
    resetInputState();
    root.classList.toggle("party", on);
    root.classList.remove("playing");
    if (on) showNameplate(t("Party Time！播放音乐就开始打碟"), 3500);
  }
  if (on && p.party_error) showNameplate(t("Party Time 无法采集声音，详见设置"), 4000);
}

function onParty(e: PartyEvent) {
  if (!partyMode || !current) return;
  root.classList.toggle("playing", e.playing);
  lights.style.setProperty("--level", e.level.toFixed(3));
  clearTimeout(quietTimer);
  quietTimer = window.setTimeout(() => root.classList.remove("playing"), 1500);
  if (!e.playing) {
    part(".hand-l").classList.remove("up");
    part(".hand-r").classList.remove("up");
    return;
  }
  if (!e.beat) return;
  beatHand = !beatHand;
  root.classList.remove("beat");
  // 强制重排，让连续节拍都能重新触发动画
  void root.offsetWidth;
  root.classList.add("beat");
  part(".hand-l").classList.toggle("up", beatHand);
  part(".hand-r").classList.toggle("up", !beatHand);
  lights.dataset.hue = String((Number(lights.dataset.hue ?? 0) + 1) % 3);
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
  const renamed =
    settings != null &&
    settings.character === p.character &&
    nameOf(p.character) !== (p.characters.find((c) => c.id === p.character)?.name ?? "");
  settings = p;
  names = new Map(p.characters.map((c) => [c.id, c.name]));
  setLang(p.lang);
  applyLook(p);
  applyKeyboard(p);
  applyParty(p);
  if (p.privacy) labels.replaceChildren();
  scheduleAutoSwitch(p);
  if (renamed) showNameplate(nameOf(p.character));
  enqueue(p);
}

async function start() {
  // 先订阅再拉取，避免错过启动期间的事件
  await listen<SettingsPayload>("settings-changed", (e) => onPayload(e.payload));
  await listen("rename-request", () => openRename());
  await listen<SystemState>("system-state", ({ payload }) => {
    system = payload;
    applyMute();
  });
  await listen<PartyEvent>("party", ({ payload }) => onParty(payload));
  await listen<InputEvent>("input", ({ payload }) => {
    if (busy || !current) return;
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
  system = await invoke<SystemState>("get_system_state");
  applyMute();
}

start();
