import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { KEY_TIMBRES, MOUSE_TIMBRES, previewClash, previewKey, previewMouse } from "../sound";
import type { SettingsPayload } from "../types";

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

byId<HTMLSelectElement>("key-timbre").replaceChildren(
  ...KEY_TIMBRES.map((t) => new Option(t.label, t.id)),
);
byId<HTMLSelectElement>("mouse-timbre").replaceChildren(
  ...MOUSE_TIMBRES.map((t) => new Option(t.label, t.id)),
);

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

byId("btn-find-pet").addEventListener("click", () => {
  invoke("find_pet").catch((e) => console.error(e));
});
byId("btn-im-settings").addEventListener("click", () => {
  invoke("open_input_monitoring_settings").catch((e) => console.error(e));
});
byId("btn-im-relaunch").addEventListener("click", () => {
  invoke("relaunch_app").catch((e) => console.error(e));
});
byId("btn-quit").addEventListener("click", () => {
  invoke("quit_app").catch((e) => console.error(e));
});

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
  setUpdateStatus("正在检查…");
  try {
    const info = await invoke<UpdateInfo | null>("check_update");
    if (!info) {
      setUpdateStatus("已是最新版本", "ok");
      return;
    }
    setUpdateStatus(`发现新版本 ${info.version}（当前 ${info.current_version}）`, "warn");
    if (info.notes) {
      byId("update-notes-text").textContent = info.notes;
      notesBox.hidden = false;
    }
    installBtn.hidden = false;
  } catch (e) {
    setUpdateStatus(`检查失败：${e}`, "warn");
  } finally {
    checkBtn.disabled = false;
  }
});

installBtn.addEventListener("click", async () => {
  installBtn.disabled = true;
  checkBtn.disabled = true;
  setUpdateStatus("正在下载并安装，完成后会自动重启…");
  try {
    // 成功时应用会重启，这里不会返回
    await invoke("install_update");
  } catch (e) {
    setUpdateStatus(`安装失败：${e}`, "warn");
    installBtn.disabled = false;
    checkBtn.disabled = false;
  }
});

// ---------- 回填 ----------

function sync(p: SettingsPayload) {
  state = p;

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

  const granted = p.input_monitoring;
  document.querySelectorAll<HTMLElement>("[data-im-status]").forEach((el) => {
    el.textContent = granted ? "已允许" : "未允许";
    el.className = `status ${granted ? "ok" : "warn"}`;
  });
  byId("btn-im-relaunch").hidden = granted;
}

async function start() {
  await listen<SettingsPayload>("settings-changed", (e) => sync(e.payload));
  sync(await invoke<SettingsPayload>("get_settings"));
  const version = await invoke<string>("app_version");
  document
    .querySelectorAll<HTMLElement>("[data-app-version]")
    .forEach((el) => (el.textContent = `版本 ${version}`));
}

start();
