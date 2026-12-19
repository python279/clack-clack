mod i18n;
mod input;
mod party;
mod permissions;
mod settings;
mod watch;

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
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_updater::{Update, UpdaterExt};

use i18n::t;
use input::Input;
use settings::{CharacterInfo, Settings, SettingsPayload, CATALOG};
use watch::SystemState;

/// 桌宠窗口在 100% 时的逻辑尺寸。全身 320x470，半身（上半身和键盘）320x275；
/// tauri.conf.json 里的初始尺寸与全身 70% 一致。
const PET_W: f64 = 320.0;
const PET_H_FULL: f64 = 470.0;
const PET_H_HALF: f64 = 275.0;

/// 键鼠监听线程和系统状态轮询线程读取的运行期开关。
#[derive(Default)]
struct Flags {
    paused: AtomicBool,
    privacy: AtomicBool,
    /// Party Time 模式下不再推送键鼠事件
    party: AtomicBool,
    password_guard: AtomicBool,
    /// 焦点当前在密码输入框
    in_password: AtomicBool,
    /// Party 采集正在启动中，避免重复启动
    party_starting: AtomicBool,
}

struct AppState {
    settings: Mutex<Settings>,
    path: PathBuf,
    flags: Arc<Flags>,
    party: Mutex<Option<party::Capture>>,
    party_error: Mutex<Option<String>>,
    system: Mutex<SystemState>,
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
    /// 键码名（如 KeyA、Space）。隐私模式或正在输入密码时为 None。
    key: Option<String>,
}

#[derive(Serialize, Clone)]
struct SystemStateEvent {
    fullscreen: bool,
    video: bool,
}

fn emit_input(app: &AppHandle, kind: &'static str, key: Option<String>) {
    let _ = app.emit("input", InputEvent { kind, key });
}

// ---------- 全局键鼠监听 ----------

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
            // 通知设置窗口和引导页刷新权限状态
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
    let mut last_move = Instant::now();
    let callback = move |event: Input| {
        if flags.paused.load(Ordering::Relaxed) || flags.party.load(Ordering::Relaxed) {
            return;
        }
        let hide_key = flags.privacy.load(Ordering::Relaxed)
            || (flags.password_guard.load(Ordering::Relaxed)
                && flags.in_password.load(Ordering::Relaxed));
        let key_name = |k: String| (!hide_key).then_some(k);

        match event {
            Input::KeyDown(k) => emit_input(&app, "key_down", key_name(k)),
            Input::KeyUp(k) => emit_input(&app, "key_up", key_name(k)),
            Input::MouseDown => emit_input(&app, "mouse_down", None),
            Input::MouseUp => emit_input(&app, "mouse_up", None),
            Input::Wheel => emit_input(&app, "wheel", None),
            // 不带键名的 key_up，前端会把所有键视为已松开
            Input::Reset => emit_input(&app, "key_up", None),
            Input::MouseMove => {
                // 鼠标移动事件很密集，限制到约 60Hz。
                if last_move.elapsed() >= Duration::from_millis(16) {
                    last_move = Instant::now();
                    emit_input(&app, "mouse_move", None);
                }
            }
        }
    };
    if let Err(e) = input::listen(callback) {
        eprintln!("全局键鼠监听失败: {e}（macOS 请在「隐私与安全性 → 输入监控」授权）");
    }
}

// ---------- 系统状态轮询：全屏、视频、密码框 ----------

fn spawn_system_watch(app: AppHandle, flags: Arc<Flags>) {
    std::thread::spawn(move || {
        let mut tick = 0u32;
        loop {
            if flags.password_guard.load(Ordering::Relaxed) {
                let use_ax = permissions::accessibility_granted();
                flags
                    .in_password
                    .store(watch::in_password_field(use_ax), Ordering::Relaxed);
            } else {
                flags.in_password.store(false, Ordering::Relaxed);
            }

            // 全屏和视频状态变化不频繁，约 1.6 秒检查一次
            if tick.is_multiple_of(4) {
                let next = watch::system_state();
                let changed = {
                    let state = app.state::<AppState>();
                    let mut current = state.system.lock().unwrap();
                    let changed = *current != next;
                    *current = next;
                    changed
                };
                if changed {
                    let _ = app.emit(
                        "system-state",
                        SystemStateEvent {
                            fullscreen: next.fullscreen,
                            video: next.video,
                        },
                    );
                    let handle = app.clone();
                    let _ = app.run_on_main_thread(move || apply_visibility(&handle));
                }
            }
            tick = tick.wrapping_add(1);
            std::thread::sleep(Duration::from_millis(400));
        }
    });
}

// ---------- 设置的唯一写入路径 ----------

fn main_window(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    app.get_webview_window("main")
}

fn pet_size(scale: u32, view: &str) -> LogicalSize<f64> {
    let k = scale as f64 / 100.0;
    let h = if view == "half" { PET_H_HALF } else { PET_H_FULL };
    LogicalSize::new(PET_W * k, h * k)
}

fn current_settings(app: &AppHandle) -> Settings {
    app.state::<AppState>().settings.lock().unwrap().clone()
}

fn payload(app: &AppHandle) -> SettingsPayload {
    let state = app.state::<AppState>();
    let settings = state.settings.lock().unwrap().clone();
    let party_error = state.party_error.lock().unwrap().clone();
    let lang = i18n::resolve(&settings.language);
    SettingsPayload {
        characters: CATALOG
            .iter()
            .map(|(id, _, _)| CharacterInfo {
                id: id.to_string(),
                name: settings.name_for(id, lang),
                default_name: settings::default_name(id, lang).to_string(),
            })
            .collect(),
        autostart: app.autolaunch().is_enabled().unwrap_or(false),
        input_monitoring: permissions::input_monitoring_granted(),
        accessibility: permissions::accessibility_granted(),
        screen_capture: permissions::screen_capture_granted(),
        lang: lang.to_string(),
        platform: std::env::consts::OS,
        party_error,
        settings,
    }
}

/// 桌宠是否应该显示：用户没有隐藏，且没有因为全屏被自动隐藏。
fn apply_visibility(app: &AppHandle) {
    let s = current_settings(app);
    let fullscreen = app.state::<AppState>().system.lock().unwrap().fullscreen;
    if let Some(w) = main_window(app) {
        let visible = s.show_pet && !(s.fullscreen_hide && fullscreen);
        let _ = if visible { w.show() } else { w.hide() };
    }
}

/// 把运行期相关的设置同步到窗口、键鼠监听线程和 Party 采集。
fn apply_runtime(app: &AppHandle, s: &Settings) {
    let state = app.state::<AppState>();
    state.flags.paused.store(s.paused, Ordering::Relaxed);
    state.flags.privacy.store(s.privacy, Ordering::Relaxed);
    state.flags.party.store(s.party(), Ordering::Relaxed);
    state
        .flags
        .password_guard
        .store(s.password_guard, Ordering::Relaxed);

    if let Some(w) = main_window(app) {
        let _ = w.set_size(pet_size(s.pet_scale, &s.view));
        let _ = w.set_always_on_top(s.always_on_top);
        let _ = w.set_visible_on_all_workspaces(s.all_desktops);
        let _ = w.set_ignore_cursor_events(s.click_through);
    }
    apply_visibility(app);
    sync_party(app, s.party());

    let lang = i18n::resolve(&s.language);
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.set_title(t(lang, "设置"));
    }
    if let Some(w) = app.get_webview_window("onboarding") {
        let _ = w.set_title(t(lang, "欢迎使用 Belle Clack"));
    }
}

/// 按需启动或停止系统声音采集。启动可能较慢（要等系统返回），放到后台线程。
fn sync_party(app: &AppHandle, want: bool) {
    let state = app.state::<AppState>();
    if !want {
        state.party.lock().unwrap().take();
        *state.party_error.lock().unwrap() = None;
        return;
    }
    // 启动失败后不自动重试（否则每次改设置都会再弹一次授权框），切回牛马模式再切回来即可重试
    if state.party.lock().unwrap().is_some()
        || state.party_error.lock().unwrap().is_some()
        || state.flags.party_starting.swap(true, Ordering::SeqCst)
    {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let result = party::start(app.clone());
        let state = app.state::<AppState>();
        let still_wanted = state.settings.lock().unwrap().party();
        let error = match result {
            Ok(capture) if still_wanted => {
                *state.party.lock().unwrap() = Some(capture);
                None
            }
            Ok(_) => None,
            Err(e) => Some(e),
        };
        *state.party_error.lock().unwrap() = error;
        state.flags.party_starting.store(false, Ordering::SeqCst);
        let _ = app.emit("settings-changed", payload(&app));
    });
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
    let mut next = current_settings(app);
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

// ---------- 桌宠位置 ----------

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
    let cur = current_settings(app);
    let Some(w) = main_window(app) else { return };
    if let Ok(Some(monitor)) = app.primary_monitor() {
        let factor = monitor.scale_factor();
        let origin = monitor.position().to_logical::<f64>(factor);
        let screen = monitor.size().to_logical::<f64>(factor);
        let size = pet_size(cur.pet_scale, &cur.view);
        let pos = LogicalPosition::new(
            origin.x + screen.width - size.width - 40.0,
            origin.y + screen.height - size.height - 80.0,
        );
        let _ = w.set_position(pos);
    }
    let _ = w.show();
}

// ---------- 其他窗口 ----------

fn lang_of(app: &AppHandle) -> &'static str {
    i18n::resolve(&current_settings(app).language)
}

fn open_settings_window(app: &AppHandle) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window("settings") {
        w.show()?;
        w.set_focus()?;
        return Ok(());
    }
    WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("settings.html".into()))
        .title(t(lang_of(app), "设置"))
        .inner_size(760.0, 640.0)
        .min_inner_size(640.0, 480.0)
        .center()
        .build()?;
    Ok(())
}

fn open_onboarding_window(app: &AppHandle) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window("onboarding") {
        w.show()?;
        w.set_focus()?;
        return Ok(());
    }
    let w = WebviewWindowBuilder::new(app, "onboarding", WebviewUrl::App("onboarding.html".into()))
        .title(t(lang_of(app), "欢迎使用 Belle Clack"))
        .inner_size(560.0, 520.0)
        .resizable(false)
        .center()
        .build()?;
    // 直接关掉引导窗口也算看过，下次启动不再弹出
    let handle = app.clone();
    w.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) && !current_settings(&handle).onboarded {
            update(&handle, |s| s.onboarded = true);
        }
    });
    Ok(())
}

// ---------- 菜单（托盘和右键共用） ----------

fn build_menu(app: &AppHandle, state: &AppState) -> tauri::Result<Menu<tauri::Wry>> {
    let s = state.settings.lock().unwrap().clone();
    let lang = i18n::resolve(&s.language);

    // 换班子菜单：角色列表 + 改名
    let rename = MenuItemBuilder::with_id("rename", t(lang, "改名…")).build(app)?;
    let mut characters = SubmenuBuilder::with_id(app, "characters", t(lang, "换班"));
    for (id, _, _) in CATALOG {
        let item = CheckMenuItemBuilder::with_id(format!("char:{id}"), s.name_for(id, lang))
            .checked(*id == s.character)
            .build(app)?;
        characters = characters.item(&item);
    }
    let characters = characters.separator().item(&rename).build()?;

    let toggle_visible = CheckMenuItemBuilder::with_id("toggle-visible", t(lang, "显示 / 隐藏桌宠"))
        .checked(s.show_pet)
        .build(app)?;
    let party = CheckMenuItemBuilder::with_id("party", t(lang, "Party Time"))
        .checked(s.party())
        .build(app)?;
    let settings = MenuItemBuilder::with_id("settings", t(lang, "设置…")).build(app)?;
    let pause = CheckMenuItemBuilder::with_id("pause", t(lang, "切换暂停 / 恢复"))
        .checked(s.paused)
        .build(app)?;
    let privacy = CheckMenuItemBuilder::with_id("privacy", t(lang, "切换隐私模式"))
        .checked(s.privacy)
        .build(app)?;
    let through = CheckMenuItemBuilder::with_id("through", t(lang, "切换完全穿透"))
        .checked(s.click_through)
        .build(app)?;
    let reset = MenuItemBuilder::with_id("reset-position", t(lang, "重置桌宠位置")).build(app)?;
    let restart = MenuItemBuilder::with_id("restart", t(lang, "重启 Belle Clack")).build(app)?;
    let quit = MenuItemBuilder::with_id("quit", t(lang, "退出 Belle Clack")).build(app)?;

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
        "party" => update(app, |s| {
            s.stage_mode = if s.party() { "work" } else { "party" }.to_string();
        }),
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

#[tauri::command]
fn get_system_state(state: State<AppState>) -> SystemStateEvent {
    let s = *state.system.lock().unwrap();
    SystemStateEvent {
        fullscreen: s.fullscreen,
        video: s.video,
    }
}

/// 设置窗口提交完整设置。
#[tauri::command]
fn save_settings(app: AppHandle, mut settings: Settings) {
    let current = current_settings(&app);
    // 这些字段只由 Rust 或专门的命令维护，避免设置窗口持有的旧值把它们覆盖回去
    settings.pet_pos = current.pet_pos;
    settings.schema = current.schema;
    settings.names = current.names;
    settings.onboarded = current.onboarded;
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
fn open_onboarding(app: AppHandle) -> Result<(), String> {
    open_onboarding_window(&app).map_err(|e| e.to_string())
}

/// 引导完成：记录下来，关闭引导窗口，按需打开设置。
#[tauri::command]
fn finish_onboarding(app: AppHandle, open_settings: bool) {
    update(&app, |s| s.onboarded = true);
    if let Some(w) = app.get_webview_window("onboarding") {
        let _ = w.close();
    }
    if open_settings {
        let _ = open_settings_window(&app);
    }
}

#[tauri::command]
fn find_pet(app: AppHandle) {
    reset_pet_position(&app);
}

/// 申请并打开系统设置中对应的隐私页面。kind: input | accessibility | screen
#[tauri::command]
fn open_permission_settings(app: AppHandle, kind: String) {
    // 先申请（首次会弹出系统授权框并把应用加入列表），再打开系统设置页。
    match kind.as_str() {
        "accessibility" => {
            permissions::request_accessibility();
            permissions::open_accessibility_settings();
        }
        "screen" => {
            permissions::request_screen_capture();
            permissions::open_screen_capture_settings();
        }
        _ => {
            permissions::request_input_monitoring();
            permissions::open_input_monitoring_settings();
        }
    }
    let _ = app.emit("settings-changed", payload(&app));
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
            get_system_state,
            save_settings,
            set_character_cmd,
            rename_character,
            set_autostart,
            show_context_menu,
            open_settings,
            open_onboarding,
            finish_onboarding,
            find_pet,
            open_permission_settings,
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
                party: Mutex::new(None),
                party_error: Mutex::new(None),
                system: Mutex::new(SystemState::default()),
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

            spawn_input_listener(app.handle().clone(), flags.clone());
            spawn_system_watch(app.handle().clone(), flags);

            if !settings.onboarded {
                let _ = open_onboarding_window(app.handle());
            }
            // 方便调试和自动化测试：启动时直接打开设置窗口
            if std::env::args().any(|a| a == "--open-settings") {
                let _ = open_settings_window(app.handle());
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
