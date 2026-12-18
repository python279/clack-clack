import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { byId as characterById } from "../characters/catalog";
import { mountFigure } from "../characters/mount";
import { setLang, t, translateDom } from "../i18n";
import type { SettingsPayload } from "../types";

/** 首次运行引导：欢迎 → 输入监控 → 基本操作 → 可选权限 */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const steps = [...document.querySelectorAll<HTMLElement>(".step")];
const dots = document.querySelector(".dots")!;
let index = 0;
let state: SettingsPayload | null = null;

dots.replaceChildren(...steps.map(() => document.createElement("i")));

function show(i: number) {
  index = Math.max(0, Math.min(steps.length - 1, i));
  steps.forEach((s, n) => s.classList.toggle("active", n === index));
  [...dots.children].forEach((d, n) => d.classList.toggle("active", n === index));
  const last = index === steps.length - 1;
  $("btn-prev").style.visibility = index === 0 ? "hidden" : "visible";
  $("btn-next").hidden = last;
  $("btn-settings").hidden = !last;
  $("btn-done").hidden = !last;
}

$("btn-prev").addEventListener("click", () => show(index - 1));
$("btn-next").addEventListener("click", () => show(index + 1));
$("btn-done").addEventListener("click", () => finish(false));
$("btn-settings").addEventListener("click", () => finish(true));

function finish(openSettings: boolean) {
  invoke("finish_onboarding", { openSettings }).catch((e) => console.error(e));
}

document.querySelectorAll<HTMLButtonElement>("[data-permission]").forEach((btn) =>
  btn.addEventListener("click", () =>
    invoke("open_permission_settings", { kind: btn.dataset.permission }).catch((e) =>
      console.error(e),
    ),
  ),
);
$("btn-relaunch").addEventListener("click", () => invoke("relaunch_app"));

$<HTMLSelectElement>("lang").addEventListener("change", async (e) => {
  if (!state) return;
  const language = (e.target as HTMLSelectElement).value;
  await invoke("save_settings", { settings: { ...state, language } });
});

function setStatus(id: string, ok: boolean) {
  const el = $(id);
  el.textContent = t(ok ? "已允许" : "未允许");
  el.className = `status ${ok ? "ok" : "warn"}`;
}

let appliedLang = "";
function sync(p: SettingsPayload) {
  state = p;
  document.body.dataset.platform = p.platform;
  if (p.lang !== appliedLang) {
    appliedLang = p.lang;
    setLang(p.lang);
    translateDom();
  }
  $<HTMLSelectElement>("lang").value = p.language;
  setStatus("im-status", p.input_monitoring);
  setStatus("ax-status", p.accessibility);
  setStatus("sc-status", p.screen_capture);
  $("btn-relaunch").hidden = p.input_monitoring;
  document.querySelector<HTMLElement>('[data-permission="accessibility"]')!.hidden = p.accessibility;
  document.querySelector<HTMLElement>('[data-permission="screen"]')!.hidden = p.screen_capture;
}

async function start() {
  await listen<SettingsPayload>("settings-changed", (e) => sync(e.payload));
  const p = await invoke<SettingsPayload>("get_settings");
  const art = $("art-welcome");
  const m = mountFigure(art, characterById(p.character), {
    layout: p.kb_layout,
    numpad: p.numpad,
    legends: p.keycap_legends,
    mac: p.platform === "macos",
  });
  // 引导页只展示上半身和键盘
  m.el.querySelector("svg")?.setAttribute("viewBox", "20 20 280 258");
  sync(p);
  show(0);
  // 在系统设置里授权后应用收不到通知，定期刷新状态
  window.setInterval(async () => {
    if (document.visibilityState === "visible") sync(await invoke<SettingsPayload>("get_settings"));
  }, 2000);
}

start();
