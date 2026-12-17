mod permissions;
mod settings;

use std::path::PathBuf;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{
    menu::{CheckMenuItemBuilder, Menu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    tray::TrayIconBuilder,
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, State, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::{ManagerExt, MacosLauncher};
use tauri_plugin_updater::{Update, UpdaterExt};

use settings::{CharacterInfo, Settings, SettingsPayload, CATALOG};

/// 桌宠窗口在 100% 时的逻辑尺寸，与 tauri.conf.json 保持一致。
const PET_W: f64 = 320.0;
const PET_H: f64 = 260.0;

/// 键鼠监听线程读取的运行期开关，由 Settings 同步。
#[derive(Default)]
struct Flags {
    paused: AtomicBool,
    privacy: AtomicBool,
}

struct AppState {
    settings: Mutex<Settings>,
    path: PathBuf,
    flags: Arc<Flags>,
}

/// 最近一次检查到的更新，安装时取出使用。
#[derive(Default)]
struct PendingUpdate(Mutex<Option<Update>>);

#[derive(Serialize)]
struct UpdateInfo {
    version: String,
    current_version: String,
    notes: Option<String>,
}

/// 推给前端的输入事件。只包含键码名，不包含输入的文字内容。
#[derive(Serialize, Clone)]
struct InputEvent {
    /// key_down | key_up | mouse_move | mouse_down | mouse_up | wheel
    kind: &'static str,
    /// 键码名（如 KeyA、Space）。隐私模式下为 None。
    key: Option<String>,
}

fn emit_input(app: &AppHandle, kind: &'static str, key: Option<String>) {
    let _ = app.emit("input", InputEvent { kind, key });
}

/// 在独立线程里监听全局键鼠事件。
///
/// macOS 没有输入监控权限时：先向系统申请（弹出授权对话框），
/// 然后每隔 2 秒检查一次，授权后自动开始监听，不需要手动重启。
fn spawn_input_listener(app: AppHandle, flags: Arc<Flags>) {
    std::thread::spawn(move || {
        if !permissions::input_monitoring_granted() {
            permissions::request_input_monitoring();
            while !permissions::input_monitoring_granted() {
                std::thread::sleep(Duration::from_secs(2));
            }
            // 通知设置窗口刷新权限状态
            let _ = app.emit("settings-changed", payload(&app));
        }
        loop {
            run_input_listener(&app, &flags);
            // 监听意外退出后稍等再重试
            std::thread::sleep(Duration::from_secs(3));
        }
    });
}

fn run_input_listener(app: &AppHandle, flags: &Arc<Flags>) {
    let app = app.clone();
    let flags = flags.clone();
    {
        let mut last_move = Instant::now();
        let callback = move |event: rdev::Event| {
            if flags.paused.load(Ordering::Relaxed) {
                return;
            }
            let privacy = flags.privacy.load(Ordering::Relaxed);
            let key_name = |k: rdev::Key| (!privacy).then(|| format!("{:?}", k));

            match event.event_type {
                rdev::EventType::KeyPress(k) => emit_input(&app, "key_down", key_name(k)),
                rdev::EventType::KeyRelease(k) => emit_input(&app, "key_up", key_name(k)),
                rdev::EventType::ButtonPress(_) => emit_input(&app, "mouse_down", None),
                rdev::EventType::ButtonRelease(_) => emit_input(&app, "mouse_up", None),
                rdev::EventType::Wheel { .. } => emit_input(&app, "wheel", None),
                rdev::EventType::MouseMove { .. } => {
                    // 鼠标移动事件很密集，限制到约 60Hz。
                    if last_move.elapsed() >= Duration::from_millis(16) {
                        last_move = Instant::now();
                        emit_input(&app, "mouse_move", None);
                    }
                }
            }
        };
        if let Err(e) = rdev::listen(callback) {
            eprintln!("全局键鼠监听启动失败: {e:?}（macOS 请在「隐私与安全性 → 输入监控」授权）");
        }
    }
}

// ---------- 设置的唯一写入路径 ----------

fn main_window(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    app.get_webview_window("main")
}

fn pet_size(scale: u32) -> LogicalSize<f64> {
    let k = scale as f64 / 100.0;
    LogicalSize::new(PET_W * k, PET_H * k)
}

fn payload(app: &AppHandle) -> SettingsPayload {
    let settings = app
        .state::<AppState>()
        .settings
        .lock()
        .unwrap()
        .clone();
    SettingsPayload {
        characters: CATALOG
            .iter()
            .map(|(id, _)| CharacterInfo {
                id: id.to_string(),
                name: settings.name_of(id),
                default_name: settings::default_name(id).to_string(),
            })
            .collect(),
        autostart: app.autolaunch().is_enabled().unwrap_or(false),
        input_monitoring: permissions::input_monitoring_granted(),
        settings,
    }
}

/// 把运行期相关的设置同步到窗口和键鼠监听线程。
fn apply_runtime(app: &AppHandle, s: &Settings) {
    let state = app.state::<AppState>();
    state.flags.paused.store(s.paused, Ordering::Relaxed);
    state.flags.privacy.store(s.privacy, Ordering::Relaxed);

    if let Some(w) = main_window(app) {
        let _ = w.set_size(pet_size(s.pet_scale));
        let _ = w.set_always_on_top(s.always_on_top);
        let _ = w.set_visible_on_all_workspaces(s.all_desktops);
        let _ = w.set_ignore_cursor_events(s.click_through);
        let _ = if s.show_pet { w.show() } else { w.hide() };
    }
}

/// 所有设置变更都经过这里：校验、持久化、同步运行时、通知前端、刷新托盘。
fn commit(app: &AppHandle, mut next: Settings) {
    next.sanitize();
    let state = app.state::<AppState>();
    *state.settings.lock().unwrap() = next.clone();
    next.save(&state.path);
    apply_runtime(app, &next);
    let _ = app.emit("settings-changed", payload(app));
    refresh_tray(app);
}

/// 基于当前设置做一次局部修改。
fn update(app: &AppHandle, f: impl FnOnce(&mut Settings)) {
    let mut next = app.state::<AppState>().settings.lock().unwrap().clone();
    f(&mut next);
    commit(app, next);
}

fn set_character(app: &AppHandle, id: &str) -> Result<(), String> {
    if !settings::is_known(id) {
        return Err(format!("未知角色: {id}"));
    }
    update(app, |s| s.character = id.to_string());
    Ok(())
}

/// 把当前窗口位置写入设置文件。不走 commit：拖动时不需要广播，也不需要刷新托盘。
fn persist_position(app: &AppHandle) {
    let Some(w) = main_window(app) else { return };
    let Ok(pos) = w.outer_position() else { return };
    let state = app.state::<AppState>();
    let snapshot = {
        let mut s = state.settings.lock().unwrap();
        s.pet_pos = Some((pos.x, pos.y));
        s.clone()
    };
    snapshot.save(&state.path);
}

/// 启动时恢复上次的位置。位置已不在任何显示器内（例如拔掉了外接屏）则保持默认位置。
fn restore_position(app: &AppHandle, s: &Settings) {
    let (Some((x, y)), Some(w)) = (s.pet_pos, main_window(app)) else { return };
    let visible = app.available_monitors().unwrap_or_default().iter().any(|m| {
        let (mx, my) = (m.position().x, m.position().y);
        let (mw, mh) = (m.size().width as i32, m.size().height as i32);
        x >= mx - 40 && x < mx + mw - 40 && y >= my && y < my + mh - 40
    });
    if visible {
        let _ = w.set_position(PhysicalPosition::new(x, y));
    }
}

/// 监听窗口移动，拖动停下 400ms 后保存一次位置。
fn watch_position(app: &AppHandle) {
    let Some(w) = main_window(app) else { return };
    let (tx, rx) = std::sync::mpsc::channel::<()>();
    w.on_window_event(move |event| {
        if let WindowEvent::Moved(_) = event {
            let _ = tx.send(());
        }
    });
    let app = app.clone();
    std::thread::spawn(move || {
        while rx.recv().is_ok() {
            while rx.recv_timeout(Duration::from_millis(400)).is_ok() {}
            persist_position(&app);
        }
    });
}

fn reset_pet_position(app: &AppHandle) {
    update(app, |s| s.show_pet = true);
    let scale = app.state::<AppState>().settings.lock().unwrap().pet_scale;
    let Some(w) = main_window(app) else { return };
    if let Ok(Some(monitor)) = app.primary_monitor() {
        let factor = monitor.scale_factor();
        let screen = monitor.size().to_logical::<f64>(factor);
        let size = pet_size(scale);
        let pos = LogicalPosition::new(screen.width - size.width - 40.0, screen.height - size.height - 80.0);
        let _ = w.set_position(pos);
    }
    let _ = w.show();
}

fn open_settings_window(app: &AppHandle) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window("settings") {
        w.show()?;
        w.set_focus()?;
        return Ok(());
    }
    WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("settings.html".into()))
        .title("设置")
        .inner_size(760.0, 640.0)
        .min_inner_size(640.0, 480.0)
        .center()
        .build()?;
    Ok(())
}

// ---------- 菜单（托盘和右键共用） ----------

fn build_menu(app: &AppHandle, state: &AppState) -> tauri::Result<Menu<tauri::Wry>> {
    let s = state.settings.lock().unwrap().clone();

    // 换班子菜单：角色列表 + 改名
    let rename = MenuItemBuilder::with_id("rename", "改名…").build(app)?;
    let mut characters = SubmenuBuilder::with_id(app, "characters", "换班");
    for (id, _) in CATALOG {
        let item = CheckMenuItemBuilder::with_id(format!("char:{id}"), s.name_of(id))
            .checked(*id == s.character)
            .build(app)?;
        characters = characters.item(&item);
    }
    let characters = characters.separator().item(&rename).build()?;

    let toggle_visible = CheckMenuItemBuilder::with_id("toggle-visible", "显示 / 隐藏桌宠")
        .checked(s.show_pet)
        .build(app)?;
    // 尚未实现的功能：保留位置，禁用点击
    let party = MenuItemBuilder::with_id("party", "Party Time（待实现）")
        .enabled(false)
        .build(app)?;
    let settings = MenuItemBuilder::with_id("settings", "设置…").build(app)?;
    let pause = CheckMenuItemBuilder::with_id("pause", "切换暂停 / 恢复")
        .checked(s.paused)
        .build(app)?;
    let privacy = CheckMenuItemBuilder::with_id("privacy", "切换隐私模式")
        .checked(s.privacy)
        .build(app)?;
    let through = CheckMenuItemBuilder::with_id("through", "切换完全穿透")
        .checked(s.click_through)
        .build(app)?;
    let reset = MenuItemBuilder::with_id("reset-position", "重置桌宠位置").build(app)?;
    let restart = MenuItemBuilder::with_id("restart", "重启 Belle Clack").build(app)?;
    let quit = MenuItemBuilder::with_id("quit", "退出 Belle Clack").build(app)?;

    MenuBuilder::new(app)
        .item(&toggle_visible)
        .item(&characters)
        .item(&party)
        .item(&settings)
        .separator()
        .item(&pause)
        .item(&privacy)
        .item(&through)
        .item(&reset)
        .separator()
        .item(&restart)
        .item(&quit)
        .build()
}

fn refresh_tray(app: &AppHandle) {
    let state = app.state::<AppState>();
    if let (Some(tray), Ok(menu)) = (app.tray_by_id("main"), build_menu(app, &state)) {
        let _ = tray.set_menu(Some(menu));
    }
}

fn handle_menu(app: &AppHandle, id: &str) {
    match id {
        "toggle-visible" => update(app, |s| s.show_pet = !s.show_pet),
        "pause" => update(app, |s| s.paused = !s.paused),
        "privacy" => update(app, |s| s.privacy = !s.privacy),
        "through" => update(app, |s| s.click_through = !s.click_through),
        "reset-position" => reset_pet_position(app),
        "rename" => {
            // 改名输入框在桌宠上，先确保窗口可见
            if let Some(w) = main_window(app) {
                let _ = w.show();
            }
            let _ = app.emit("rename-request", ());
        }
        "settings" => {
            let _ = open_settings_window(app);
        }
        "restart" => app.restart(),
        "quit" => app.exit(0),
        other => {
            if let Some(cid) = other.strip_prefix("char:") {
                let _ = set_character(app, cid);
            }
        }
    }
}

// ---------- 命令（前端调用） ----------

#[tauri::command]
fn get_settings(app: AppHandle) -> SettingsPayload {
    payload(&app)
}

/// 设置窗口提交完整设置。
#[tauri::command]
fn save_settings(app: AppHandle, mut settings: Settings) {
    // 位置只由 Rust 维护，避免设置窗口持有的旧值把它覆盖回去
    settings.pet_pos = app.state::<AppState>().settings.lock().unwrap().pet_pos;
    commit(&app, settings);
}

#[tauri::command]
fn set_character_cmd(app: AppHandle, id: String) -> Result<(), String> {
    set_character(&app, &id)
}

#[tauri::command]
fn rename_character(app: AppHandle, id: String, name: String) -> Result<(), String> {
    if !settings::is_known(&id) {
        return Err(format!("未知角色: {id}"));
    }
    update(&app, |s| {
        s.names.insert(id, name);
    });
    Ok(())
}

#[tauri::command]
fn set_autostart(app: AppHandle, on: bool) -> Result<(), String> {
    let manager = app.autolaunch();
    if on {
        manager.enable().map_err(|e| e.to_string())?;
    } else {
        manager.disable().map_err(|e| e.to_string())?;
    }
    let _ = app.emit("settings-changed", payload(&app));
    Ok(())
}

#[tauri::command]
fn show_context_menu(app: AppHandle, state: State<AppState>) -> Result<(), String> {
    let menu = build_menu(&app, &state).map_err(|e| e.to_string())?;
    let window = main_window(&app).ok_or_else(|| "主窗口不存在".to_string())?;
    window.popup_menu(&menu).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_settings(app: AppHandle) -> Result<(), String> {
    open_settings_window(&app).map_err(|e| e.to_string())
}

#[tauri::command]
fn find_pet(app: AppHandle) {
    reset_pet_position(&app);
}

#[tauri::command]
fn open_input_monitoring_settings() {
    // 先申请（首次会弹出系统授权框并把应用加入列表），再打开系统设置页。
    permissions::request_input_monitoring();
    permissions::open_input_monitoring_settings();
}

#[tauri::command]
fn relaunch_app(app: AppHandle) {
    app.restart();
}

#[tauri::command]
fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
async fn check_update(
    app: AppHandle,
    pending: State<'_, PendingUpdate>,
) -> Result<Option<UpdateInfo>, String> {
    let update = app
        .updater()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?;
    let info = update.as_ref().map(|u| UpdateInfo {
        version: u.version.clone(),
        current_version: u.current_version.clone(),
        notes: u.body.clone(),
    });
    *pending.0.lock().unwrap() = update;
    Ok(info)
}

#[tauri::command]
async fn install_update(app: AppHandle, pending: State<'_, PendingUpdate>) -> Result<(), String> {
    let update = pending
        .0
        .lock()
        .unwrap()
        .take()
        .ok_or_else(|| "没有可安装的更新，请先检查更新".to_string())?;
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())?;
    app.restart()
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(PendingUpdate::default())
        .invoke_handler(tauri::generate_handler![
            get_settings,
            save_settings,
            set_character_cmd,
            rename_character,
            set_autostart,
            show_context_menu,
            open_settings,
            find_pet,
            open_input_monitoring_settings,
            relaunch_app,
            app_version,
            quit_app,
            check_update,
            install_update,
        ])
        .on_menu_event(|app, event| handle_menu(app, event.id().as_ref()))
        .setup(|app| {
            // macOS：不在 Dock 显示图标，只保留菜单栏托盘。
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let path = app.path().app_config_dir()?.join("settings.json");
            let settings = Settings::load(&path);
            let flags = Arc::new(Flags::default());
            app.manage(AppState {
                settings: Mutex::new(settings.clone()),
                path,
                flags: flags.clone(),
            });
            apply_runtime(app.handle(), &settings);
            restore_position(app.handle(), &settings);
            watch_position(app.handle());

            let menu = build_menu(app.handle(), &app.state::<AppState>())?;
            let mut tray = TrayIconBuilder::with_id("main")
                .menu(&menu)
                .tooltip("Belle Clack");
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            spawn_input_listener(app.handle().clone(), flags);

            // 方便调试和自动化测试：启动时直接打开设置窗口
            if std::env::args().any(|a| a == "--open-settings") {
                let _ = open_settings_window(app.handle());
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
