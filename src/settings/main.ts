import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { setLang, t, translateDom } from "../i18n";
import { KEY_TIMBRES, MOUSE_TIMBRES, previewClash, previewKey, previewMouse } from "../sound";
import type { SettingsPayload, SystemState } from "../types";

/**
 * 设置窗口。
 * - 控件用 data-key 绑定到 Settings 字段，改动后整体提交给 Rust（save_settings）。
 * - Rust 每次变更都会广播 settings-changed，这里据此回填控件，保证多窗口一致。
 * - 正在被编辑的控件（焦点在上面）不回填，避免拖动滑块时跳动。
 */

let state: SettingsPayload | null = null;

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const controls = () =>
  document.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-key]");

// ---------- 页面切换 ----------

document.querySelectorAll<HTMLButtonElement>(".nav-item").forEach((btn) =>
  btn.addEventListener("click", () => {
    document
      .querySelectorAll<HTMLButtonElement>(".nav-item")
      .forEach((b) => b.classList.toggle("active", b === btn));
    document
      .querySelectorAll<HTMLElement>(".page")
      .forEach((p) => p.classList.toggle("active", p.dataset.page === btn.dataset.page));
    document.querySelector(".content")!.scrollTop = 0;
  }),
);

// ---------- 音色 ----------

function fillTimbres() {
  const keySel = byId<HTMLSelectElement>("key-timbre");
  const mouseSel = byId<HTMLSelectElement>("mouse-timbre");
  const keep = [keySel.value, mouseSel.value];
  keySel.replaceChildren(...KEY_TIMBRES.map((x) => new Option(t(x.label), x.id)));
  mouseSel.replaceChildren(...MOUSE_TIMBRES.map((x) => new Option(t(x.label), x.id)));
  if (keep[0]) keySel.value = keep[0];
  if (keep[1]) mouseSel.value = keep[1];
}
fillTimbres();

const sliderValue = (key: string) =>
  Number(document.querySelector<HTMLInputElement>(`[data-key="${key}"]`)?.value ?? 50);

byId("btn-preview-key").addEventListener("click", () =>
  previewKey(byId<HTMLSelectElement>("key-timbre").value, sliderValue("key_volume")),
);
byId("btn-preview-mouse").addEventListener("click", () =>
  previewMouse(byId<HTMLSelectElement>("mouse-timbre").value, sliderValue("mouse_volume")),
);
byId("btn-preview-clash").addEventListener("click", () => previewClash());

// ---------- 控件 -> 设置 ----------

function readValue(el: HTMLInputElement | HTMLSelectElement): unknown {
  if (el instanceof HTMLInputElement) {
    if (el.type === "checkbox") return el.checked;
    if (el.type === "range" || el.type === "number") return Number(el.value);
  }
  return el.value;
}

function showValueLabels(key: string, value: unknown) {
  document
    .querySelectorAll<HTMLElement>(`[data-value-for="${key}"]`)
    .forEach((el) => (el.textContent = `${value}${el.dataset.suffix ?? ""}`));
}

controls().forEach((el) => {
  // 拖动滑块时只更新数字标签，松手后再提交
  el.addEventListener("input", () => {
    const key = el.dataset.key!;
    showValueLabels(key, readValue(el));
  });

  el.addEventListener("change", async () => {
    if (!state) return;
    const key = el.dataset.key!;
    try {
      if (key === "character") {
        await invoke("set_character_cmd", { id: (el as HTMLSelectElement).value });
      } else if (key === "autostart") {
        await invoke("set_autostart", { on: (el as HTMLInputElement).checked });
      } else {
        const next = { ...state, [key]: readValue(el) } as SettingsPayload;
        await invoke("save_settings", { settings: next });
      }
    } catch (e) {
      console.error("保存设置失败", e);
    }
  });
});

// ---------- 改名 ----------

const renameRow = byId<HTMLDivElement>("rename-row");
const renameInput = byId<HTMLInputElement>("rename-input");

function currentName(p: SettingsPayload): string {
  return p.characters.find((c) => c.id === p.character)?.name ?? "";
}

byId("btn-rename-open").addEventListener("click", () => {
  if (!state) return;
  renameRow.hidden = false;
  renameInput.value = currentName(state);
  renameInput.focus();
  renameInput.select();
});

byId("rename-cancel").addEventListener("click", () => {
  renameRow.hidden = true;
});

async function commitRename() {
  if (!state) return;
  try {
    await invoke("rename_character", { id: state.character, name: renameInput.value });
    renameRow.hidden = true;
  } catch (e) {
    console.error("改名失败", e);
  }
}

byId("rename-save").addEventListener("click", commitRename);
renameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") commitRename();
  if (e.key === "Escape") renameRow.hidden = true;
});

// ---------- 其他按钮 ----------

const run = (cmd: string, args?: Record<string, unknown>) =>
  invoke(cmd, args).catch((e) => console.error(cmd, e));

byId("btn-find-pet").addEventListener("click", () => run("find_pet"));
document.querySelectorAll<HTMLButtonElement>("[data-permission]").forEach((btn) =>
  btn.addEventListener("click", () => run("open_permission_settings", { kind: btn.dataset.permission })),
);
byId("btn-party-permission").addEventListener("click", () =>
  run("open_permission_settings", { kind: "screen" }),
);
byId("btn-im-relaunch").addEventListener("click", () => run("relaunch_app"));
byId("btn-party-relaunch").addEventListener("click", () => run("relaunch_app"));
byId("btn-onboarding").addEventListener("click", () => run("open_onboarding"));
byId("btn-quit").addEventListener("click", () => run("quit_app"));

// ---------- 检查更新 ----------

interface UpdateInfo {
  version: string;
  current_version: string;
  notes: string | null;
}

const updateStatus = byId("update-status");
const checkBtn = byId<HTMLButtonElement>("btn-check-update");
const installBtn = byId<HTMLButtonElement>("btn-install-update");
const notesBox = byId("update-notes");

function setUpdateStatus(text: string, tone: "" | "ok" | "warn" = "") {
  updateStatus.textContent = text;
  updateStatus.className = `desc ${tone}`.trim();
}

checkBtn.addEventListener("click", async () => {
  checkBtn.disabled = true;
  installBtn.hidden = true;
  notesBox.hidden = true;
  setUpdateStatus(t("正在检查…"));
  try {
    const info = await invoke<UpdateInfo | null>("check_update");
    if (!info) {
      setUpdateStatus(t("已是最新版本"), "ok");
      return;
    }
    setUpdateStatus(
      t("发现新版本 {v}（当前 {c}）").replace("{v}", info.version).replace("{c}", info.current_version),
      "warn",
    );
    if (info.notes) {
      byId("update-notes-text").textContent = info.notes;
      notesBox.hidden = false;
    }
    installBtn.hidden = false;
  } catch (e) {
    setUpdateStatus(`${t("检查失败：")}${e}`, "warn");
  } finally {
    checkBtn.disabled = false;
  }
});

installBtn.addEventListener("click", async () => {
  installBtn.disabled = true;
  checkBtn.disabled = true;
  setUpdateStatus(t("正在下载并安装，完成后会自动重启…"));
  try {
    // 成功时应用会重启，这里不会返回
    await invoke("install_update");
  } catch (e) {
    setUpdateStatus(`${t("安装失败：")}${e}`, "warn");
    installBtn.disabled = false;
    checkBtn.disabled = false;
  }
});

// ---------- 状态显示 ----------

function setStatus(el: Element, ok: boolean, okText = "已允许", warnText = "未允许") {
  el.textContent = t(ok ? okText : warnText);
  el.className = `status ${ok ? "ok" : "warn"}`;
}

function syncPermissions(p: SettingsPayload) {
  document.querySelectorAll("[data-im-status]").forEach((el) => setStatus(el, p.input_monitoring));
  document.querySelectorAll("[data-ax-status]").forEach((el) => setStatus(el, p.accessibility));
  document.querySelectorAll("[data-sc-status]").forEach((el) => setStatus(el, p.screen_capture));
  byId("btn-im-relaunch").hidden = p.input_monitoring;
  document.querySelector<HTMLElement>('[data-permission="accessibility"]')!.hidden = p.accessibility;
  document.querySelector<HTMLElement>('[data-permission="screen"]')!.hidden = p.screen_capture;

  byId("password-desc").textContent =
    p.platform === "macos" && !p.accessibility
      ? t("正在输入密码时，不显示键名和具体键位。授权「辅助功能」后可识别更多密码框")
      : t("正在输入密码时，不显示键名和具体键位");
}

function syncParty(p: SettingsPayload) {
  const on = p.stage_mode === "party";
  byId("party-row").hidden = !on;
  if (!on) return;
  const status = byId("party-status");
  const needsScreen = p.platform === "macos" && !p.screen_capture;
  if (p.party_error) {
    setStatus(status, false, "", "未开始");
    byId("party-desc").textContent = t(p.party_error);
  } else {
    setStatus(status, true, "正在聆听");
    byId("party-desc").textContent = t("播放音乐时角色会戴上耳机打碟，灯光跟着节拍变化");
  }
  byId("btn-party-permission").hidden = !needsScreen;
  byId("btn-party-relaunch").hidden = !p.party_error || !p.screen_capture;
}

function showSystemState(s: SystemState) {
  const el = document.querySelector("[data-system-status]");
  if (!el) return;
  const text = s.fullscreen ? "有应用全屏" : s.video ? "正在播放视频" : "未检测到";
  el.textContent = t(text);
  el.className = `status ${s.fullscreen || s.video ? "warn" : "ok"}`;
}
let lastSystem: SystemState = { fullscreen: false, video: false };

// ---------- 回填 ----------

let appliedLang = "";

function sync(p: SettingsPayload) {
  state = p;
  document.body.dataset.platform = p.platform;

  if (p.lang !== appliedLang) {
    appliedLang = p.lang;
    setLang(p.lang);
    translateDom();
    fillTimbres();
    showSystemState(lastSystem);
    if (version) showVersion();
  }

  const sel = byId<HTMLSelectElement>("character-select");
  if (document.activeElement !== sel) {
    sel.replaceChildren(...p.characters.map((c) => new Option(c.name, c.id)));
    sel.value = p.character;
  }

  controls().forEach((el) => {
    if (el === sel || el === document.activeElement) return;
    const key = el.dataset.key!;
    if (key === "autostart") {
      (el as HTMLInputElement).checked = p.autostart;
      return;
    }
    const value = p[key as keyof SettingsPayload];
    if (el instanceof HTMLInputElement && el.type === "checkbox") {
      el.checked = Boolean(value);
    } else {
      el.value = String(value);
    }
    showValueLabels(key, value);
  });

  // 自动换班关闭时，时长输入不可编辑
  const minutes = document.querySelector<HTMLInputElement>('[data-key="auto_switch_minutes"]');
  if (minutes) minutes.disabled = !p.auto_switch;
  byId("live-bg-color").hidden = p.live_bg !== "custom";

  syncPermissions(p);
  syncParty(p);
}

let version = "";
function showVersion() {
  document
    .querySelectorAll<HTMLElement>("[data-app-version]")
    .forEach((el) => (el.textContent = `${t("版本")} ${version}`));
}

async function start() {
  await listen<SettingsPayload>("settings-changed", (e) => sync(e.payload));
  await listen<SystemState>("system-state", (e) => {
    lastSystem = e.payload;
    showSystemState(e.payload);
  });
  sync(await invoke<SettingsPayload>("get_settings"));
  lastSystem = await invoke<SystemState>("get_system_state");
  showSystemState(lastSystem);
  version = await invoke<string>("app_version");
  showVersion();

  // 用户在系统设置里授权后不会通知应用，窗口可见时定期刷新权限状态
  window.setInterval(async () => {
    if (document.visibilityState !== "visible" || !state) return;
    const p = await invoke<SettingsPayload>("get_settings");
    state = p;
    syncPermissions(p);
    syncParty(p);
  }, 3000);
}

start();
