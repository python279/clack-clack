import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { byId, catalog } from "./characters/catalog";
import { keyElements, type KeyboardOptions } from "./characters/keyboard";
import { renderKeys } from "./characters/figure";
import { mountFigure, type Mounted } from "./characters/mount";
import type { CharacterDef } from "./characters/types";
import { runHandover } from "./handover";
import { setLang, t } from "./i18n";
import { configureSound, playClash, playClick, playKey, reviveSound, setMuted } from "./sound";
import type { InputEvent, PartyEvent, SettingsPayload, SystemState } from "./types";

const stage = document.getElementById("stage")!;
const root = document.getElementById("root")!;
const labels = document.getElementById("keylabels")!;
const nameplate = document.getElementById("nameplate")!;
const lights = document.getElementById("lights")!;
const renameBox = document.getElementById("rename") as HTMLInputElement;

/** 当前坐在键盘前的角色 */
let current: Mounted | null = null;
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
  halfView = p.view === "half";
  root.classList.toggle("half", halfView);
  figures().forEach(setView);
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
  for (const m of figures()) {
    m.el.querySelector(".kb")!.innerHTML = renderKeys(m.def, kb);
    m.rig.setKeyboard(kb);
  }
}

// ---------- 角色挂载 ----------

/** 舞台上所有的角色（换班期间有两个） */
const mounted = new Set<Mounted>();
function figures(): Mounted[] {
  return [...mounted];
}

let halfView = false;
/** 半身取景：只显示头到桌面，窗口也相应变矮 */
function setView(m: Mounted) {
  m.el.querySelector("svg")?.setAttribute("viewBox", halfView ? "0 0 320 275" : "0 0 320 470");
}

function createFigure(def: CharacterDef, seated: boolean): Mounted {
  const m = mountFigure(stage, def, keyboardOptions(settings), seated);
  m.rig.setParty(partyMode);
  setView(m);
  mounted.add(m);
  return m;
}

function resetInputState() {
  held.clear();
  clearTimeout(keyWatchdog);
  if (!current) return;
  current.el.querySelectorAll(".key.pressed").forEach((k) => k.classList.remove("pressed"));
  current.rig.reset();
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
    current = createFigure(target, true);
    showNameplate(nameOf(target.id));
    return;
  }

  if (current.def.id === target.id) {
    return;
  }

  busy = true;
  resetInputState();
  const out = current;
  const into = createFigure(target, !p.transition);
  showNameplate(nameOf(target.id));
  await runHandover(out, into, {
    instant: !p.transition,
    onConfront: () => {
      playClash();
      stage.classList.add("clashing");
      window.setTimeout(() => stage.classList.remove("clashing"), 3000);
    },
  });
  mounted.delete(out);
  current = into;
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

// ---------- 键盘：手按在真正的键上 ----------

/** 按下的键 -> 最近一次 key_down 的时间。漏掉 key_up 时靠时间间隔区分「卡住的键被再次按下」和系统自动重复 */
const held = new Map<string, number>();
/** 超过这个间隔再次收到同一个键的 key_down，就当作新的一次按键（自动重复的间隔远小于它） */
const REPEAT_WINDOW_MS = 1000;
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
  const now = performance.now();
  const last = held.get(id);
  // 系统自动重复会连续发 key_down，只对首次按下出声和浮出键名。
  // 键盘监听偶尔会漏掉 key_up（监听被系统临时停用等），键会一直显示为按住；
  // 所以间隔过久的 key_down 要当作新的一次按键，否则会出现有动画没声音。
  // 隐私模式下没有键名，所有键共用一个 id，只用很短的间隔来过滤自动重复，免得连击时丢声音。
  const repeat = last !== undefined && now - last < (key === null ? 40 : REPEAT_WINDOW_MS);
  if (!repeat) {
    playKey(key);
    if (key && settings?.key_bubble) floatLabel(prettyKey(key));
  }
  held.set(id, now);
  if (key) keyElements(current!.el, key).forEach((k) => k.classList.add("pressed"));
  current!.rig.keyDown(key);
  clearTimeout(keyWatchdog);
  keyWatchdog = window.setTimeout(resetInputState, 3000);
}

function onKeyUp(key: string | null) {
  current!.rig.keyUp(key);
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
  }
}

// ---------- 睡眠唤醒：重建音频，清掉可能卡住的按键 ----------

const HEARTBEAT_MS = 2000;
const SLEEP_GAP_MS = 8000;
let lastBeat = Date.now();

function onWake() {
  reviveSound();
  resetInputState();
}

// 系统睡眠时定时器不走，醒来后两次心跳的墙上时间间隔会远超 2 秒
window.setInterval(() => {
  const now = Date.now();
  if (now - lastBeat > SLEEP_GAP_MS) onWake();
  lastBeat = now;
}, HEARTBEAT_MS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") onWake();
});

// ---------- 鼠标：右手握鼠标，一段时间无操作后回到键盘 ----------

function onMouseActivity() {
  current!.rig.mouse();
}

// ---------- Party Time：跟着系统音乐打碟 ----------

let partyMode = false;
let quietTimer: number | undefined;

function applyParty(p: SettingsPayload) {
  const on = p.stage_mode === "party";
  if (on !== partyMode) {
    partyMode = on;
    resetInputState();
    for (const m of figures()) m.rig.setParty(on);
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
  quietTimer = window.setTimeout(() => {
    root.classList.remove("playing");
    current?.rig.setPlaying(false);
  }, 1500);
  current.rig.setPlaying(e.playing);
  if (!e.playing || !e.beat) return;
  current.rig.beat();
  root.classList.remove("beat");
  // 强制重排，让连续节拍都能重新触发动画
  void root.offsetWidth;
  root.classList.add("beat");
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
