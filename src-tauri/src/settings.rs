use std::collections::HashMap;
use std::path::Path;

use serde::{Deserialize, Serialize};

/// 角色目录：id 必须与前端 src/characters/catalog.ts 保持一致。第一个为默认角色。
pub const CATALOG: &[(&str, &str, &str)] = &[
    ("xuejie", "学姐", "Senpai"),
    ("xiaokui", "小葵", "Sunny"),
    ("lanlan", "蓝蓝", "Blue"),
    ("xiawan", "夏晚", "Vesper"),
    ("linzhixia", "林知夏", "Zhixia"),
    ("taotao", "桃桃", "Peach"),
    ("sumo", "苏墨", "Ink"),
    ("xiaoman", "小满", "Lemon"),
    ("yuejian", "月见", "Moon"),
    ("ailin", "艾琳", "Eileen"),
    ("naitang", "奶糖", "Candy"),
    ("shenqing", "沈青", "Shen"),
    ("xingye", "星野", "Hoshino"),
];
pub const MAX_NAME_CHARS: usize = 12;

/// 音色 id：必须与前端 src/sound.ts 保持一致。第一个为默认音色。
pub const KEY_TIMBRES: &[&str] = &[
    "blue", "tactile", "linear", "silent", "thock", "mahjong", "topre", "spring", "typewriter",
    "laptop", "bubble", "retro",
];
pub const MOUSE_TIMBRES: &[&str] = &["crisp", "silent", "gaming"];

pub fn is_known(id: &str) -> bool {
    CATALOG.iter().any(|(i, _, _)| *i == id)
}

/// 角色的默认名字，lang 为 i18n::resolve 的结果（"zh-CN" 或 "en"）。
pub fn default_name(id: &str, lang: &str) -> &'static str {
    CATALOG
        .iter()
        .find(|(i, _, _)| *i == id)
        .map(|(_, zh, en)| if lang == "en" { *en } else { *zh })
        .unwrap_or("")
}

/// 持久化到应用配置目录的用户设置。字段缺失时使用默认值，便于以后新增选项。
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct Settings {
    /// 当前坐在键盘前的角色
    pub character: String,
    /// 用户自定义名字，key 为角色 id
    pub names: HashMap<String, String>,
    /// 换班时播放交接动画（关闭则直接切换）
    pub transition: bool,
    /// 自动换班
    pub auto_switch: bool,
    pub auto_switch_minutes: u32,
    /// 对峙时播放音效
    pub clash_sound: bool,
    /// 桌宠大小，百分比
    pub pet_scale: u32,
    /// 现实镜像：水平翻转
    pub mirror: bool,
    /// 减少动态效果：关闭待机晃动等
    pub reduce_motion: bool,
    /// 显示桌宠
    pub show_pet: bool,
    pub always_on_top: bool,
    pub all_desktops: bool,
    /// 鼠标穿透：点击会穿过桌宠
    pub click_through: bool,
    /// 暂停键鼠同步
    pub paused: bool,
    /// 隐私模式：隐藏键名
    pub privacy: bool,
    /// 按键气泡：按下时在角色上方显示键名
    pub key_bubble: bool,
    pub key_sound: bool,
    pub key_volume: u32,
    /// 键盘音色，取值见 KEY_TIMBRES
    pub key_timbre: String,
    pub mouse_sound: bool,
    pub mouse_volume: u32,
    /// 鼠标音色，取值见 MOUSE_TIMBRES
    pub mouse_timbre: String,
    /// 界面语言，取值见 LANGUAGES；auto 跟随系统
    pub language: String,
    /// 操作台：work 跟随键鼠，party 跟随系统正在播放的音乐打碟
    pub stage_mode: String,
    /// 取景：full 全身（含凳子和桌腿），half 只显示上半身和键盘
    pub view: String,
    /// 桌宠键盘的布局，取值见 KB_LAYOUTS
    pub kb_layout: String,
    /// 在键盘右侧显示数字小键盘
    pub numpad: bool,
    /// 在键帽上显示字符
    pub keycap_legends: bool,
    /// 检测到正在输入密码时，不显示键名和键位
    pub password_guard: bool,
    /// 有应用全屏时自动隐藏桌宠
    pub fullscreen_hide: bool,
    /// 正在播放视频（或全屏）时静音键鼠音效
    pub video_mute: bool,
    /// 直播背景，取值见 LIVE_BGS；none 为透明
    pub live_bg: String,
    /// live_bg 为 custom 时使用的颜色，#rrggbb
    pub live_bg_color: String,
    /// 是否已完成首次运行引导
    pub onboarded: bool,
    /// 桌宠窗口的物理像素位置，拖动停下后自动保存。由 Rust 维护，设置窗口提交时不会覆盖。
    pub pet_pos: Option<(i32, i32)>,
    /// 设置结构版本，用于一次性迁移旧配置。由 Rust 维护。
    #[serde(default)]
    pub schema: u32,
}

/// 当前设置结构版本。1：角色改为全身造型，窗口变高，旧配置的桌宠大小按 70% 折算。
pub const SCHEMA: u32 = 1;

pub const LANGUAGES: &[&str] = &["auto", "zh-CN", "en"];
pub const STAGE_MODES: &[&str] = &["work", "party"];
pub const VIEWS: &[&str] = &["full", "half"];
pub const KB_LAYOUTS: &[&str] = &["60", "75", "87"];
pub const LIVE_BGS: &[&str] = &["none", "green", "blue", "magenta", "custom"];

fn is_hex_color(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].chars().all(|c| c.is_ascii_hexdigit())
}

/// 把不在候选列表里的取值重置为第一个（默认值）。
fn pick(value: &mut String, allowed: &[&str]) {
    if !allowed.contains(&value.as_str()) {
        *value = allowed[0].to_string();
    }
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            character: CATALOG[0].0.to_string(),
            names: HashMap::new(),
            transition: true,
            auto_switch: false,
            auto_switch_minutes: 30,
            clash_sound: true,
            pet_scale: 70,
            mirror: false,
            reduce_motion: false,
            show_pet: true,
            always_on_top: true,
            all_desktops: true,
            click_through: false,
            paused: false,
            privacy: false,
            key_bubble: true,
            key_sound: true,
            key_volume: 50,
            key_timbre: KEY_TIMBRES[0].to_string(),
            mouse_sound: true,
            mouse_volume: 50,
            mouse_timbre: MOUSE_TIMBRES[0].to_string(),
            language: LANGUAGES[0].to_string(),
            stage_mode: STAGE_MODES[0].to_string(),
            view: VIEWS[0].to_string(),
            kb_layout: KB_LAYOUTS[0].to_string(),
            numpad: false,
            keycap_legends: true,
            password_guard: true,
            fullscreen_hide: false,
            video_mute: false,
            live_bg: LIVE_BGS[0].to_string(),
            live_bg_color: "#00ff00".to_string(),
            onboarded: false,
            pet_pos: None,
            schema: SCHEMA,
        }
    }
}

impl Settings {
    /// 把任意来源的输入限制在合法范围内。
    pub fn sanitize(&mut self) {
        if !is_known(&self.character) {
            self.character = CATALOG[0].0.to_string();
        }
        self.names.retain(|id, name| {
            if !is_known(id) {
                return false;
            }
            *name = name.trim().chars().take(MAX_NAME_CHARS).collect();
            !name.is_empty()
        });
        self.pet_scale = self.pet_scale.clamp(50, 150);
        self.auto_switch_minutes = self.auto_switch_minutes.clamp(1, 240);
        self.key_volume = self.key_volume.min(100);
        self.mouse_volume = self.mouse_volume.min(100);
        pick(&mut self.key_timbre, KEY_TIMBRES);
        pick(&mut self.mouse_timbre, MOUSE_TIMBRES);
        pick(&mut self.language, LANGUAGES);
        pick(&mut self.stage_mode, STAGE_MODES);
        pick(&mut self.view, VIEWS);
        pick(&mut self.kb_layout, KB_LAYOUTS);
        pick(&mut self.live_bg, LIVE_BGS);
        if !is_hex_color(&self.live_bg_color) {
            self.live_bg_color = "#00ff00".to_string();
        }
    }

    pub fn party(&self) -> bool {
        self.stage_mode == "party"
    }

    /// 用户改过名就用用户的，否则用当前界面语言的默认名。
    pub fn name_for(&self, id: &str, lang: &str) -> String {
        self.names
            .get(id)
            .cloned()
            .unwrap_or_else(|| default_name(id, lang).to_string())
    }

    pub fn load(path: &Path) -> Self {
        let mut s: Settings = std::fs::read_to_string(path)
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_default();
        if s.schema < SCHEMA {
            // 旧版窗口是 320x260，全身后变成 320x470，大小按比例折算，避免升级后突然变得很大
            s.pet_scale = (s.pet_scale * 70 / 100 / 5 * 5).max(50);
            s.schema = SCHEMA;
        }
        s.sanitize();
        s
    }

    pub fn save(&self, path: &Path) {
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if let Ok(text) = serde_json::to_string_pretty(self) {
            let _ = std::fs::write(path, text);
        }
    }
}

#[derive(Serialize, Clone)]
pub struct CharacterInfo {
    pub id: String,
    pub name: String,
    pub default_name: String,
}

/// 发给设置窗口和桌宠窗口的完整状态。
#[derive(Serialize, Clone)]
pub struct SettingsPayload {
    #[serde(flatten)]
    pub settings: Settings,
    pub characters: Vec<CharacterInfo>,
    /// 开机自启是否开启（读取系统状态）
    pub autostart: bool,
    /// 输入监控权限是否已授予（读取系统状态）
    pub input_monitoring: bool,
    /// 辅助功能权限（macOS，用于识别密码输入框）
    pub accessibility: bool,
    /// 屏幕录制权限（macOS，Party Time 采集系统声音需要）
    pub screen_capture: bool,
    /// 实际使用的界面语言（auto 已解析为具体语言）
    pub lang: String,
    /// macos | windows | linux
    pub platform: &'static str,
    /// Party Time 采集失败时的原因
    pub party_error: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_clamps_and_filters() {
        let mut s = Settings {
            character: "nope".into(),
            pet_scale: 999,
            key_volume: 500,
            auto_switch_minutes: 0,
            key_timbre: "nope".into(),
            mouse_timbre: "silent".into(),
            language: "fr".into(),
            kb_layout: "87".into(),
            live_bg_color: "green".into(),
            ..Default::default()
        };
        s.names.insert("xuejie".into(), "  小学姐这个名字超过了十二个字的限制啊  ".into());
        s.names.insert("unknown".into(), "x".into());
        s.names.insert("lanlan".into(), "   ".into());
        s.sanitize();

        assert_eq!(s.character, CATALOG[0].0);
        assert_eq!(s.pet_scale, 150);
        assert_eq!(s.key_volume, 100);
        assert_eq!(s.auto_switch_minutes, 1);
        assert_eq!(s.key_timbre, KEY_TIMBRES[0]);
        assert_eq!(s.mouse_timbre, "silent");
        assert_eq!(s.language, "auto");
        assert_eq!(s.kb_layout, "87");
        assert_eq!(s.live_bg_color, "#00ff00");
        assert_eq!(s.names.len(), 1);
        assert_eq!(s.name_for("xuejie", "zh-CN").chars().count(), MAX_NAME_CHARS);
        assert_eq!(s.name_for("lanlan", "zh-CN"), "蓝蓝");
        assert_eq!(s.name_for("lanlan", "en"), "Blue");
    }

    #[test]
    fn old_config_scale_is_migrated_once() {
        let dir = std::env::temp_dir().join(format!("belle-clack-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("settings.json");
        std::fs::write(&path, r#"{"pet_scale":100}"#).unwrap();
        let s = Settings::load(&path);
        assert_eq!(s.pet_scale, 70);
        assert_eq!(s.schema, SCHEMA);
        s.save(&path);
        assert_eq!(Settings::load(&path).pet_scale, 70);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_fields_fall_back_to_defaults() {
        let s: Settings = serde_json::from_str(r#"{"character":"xiaokui","privacy":true}"#).unwrap();
        assert_eq!(s.character, "xiaokui");
        assert!(s.privacy);
        assert!(s.transition);
        assert_eq!(s.pet_scale, 70);
    }
}
