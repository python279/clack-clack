use std::collections::HashMap;
use std::path::Path;

use serde::{Deserialize, Serialize};

/// 角色目录：id 必须与前端 src/characters/catalog.ts 保持一致。第一个为默认角色。
pub const CATALOG: &[(&str, &str)] = &[
    ("xuejie", "学姐"),
    ("xiaokui", "小葵"),
    ("lanlan", "蓝蓝"),
];
pub const MAX_NAME_CHARS: usize = 12;

/// 音色 id：必须与前端 src/sound.ts 保持一致。第一个为默认音色。
pub const KEY_TIMBRES: &[&str] = &[
    "blue", "tactile", "linear", "silent", "thock", "mahjong", "topre", "spring", "typewriter",
    "laptop", "bubble", "retro",
];
pub const MOUSE_TIMBRES: &[&str] = &["crisp", "silent", "gaming"];

pub fn is_known(id: &str) -> bool {
    CATALOG.iter().any(|(i, _)| *i == id)
}

pub fn default_name(id: &str) -> &'static str {
    CATALOG
        .iter()
        .find(|(i, _)| *i == id)
        .map(|(_, n)| *n)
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
    /// 桌宠窗口的物理像素位置，拖动停下后自动保存。由 Rust 维护，设置窗口提交时不会覆盖。
    pub pet_pos: Option<(i32, i32)>,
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
            pet_scale: 100,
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
            pet_pos: None,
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
        if !KEY_TIMBRES.contains(&self.key_timbre.as_str()) {
            self.key_timbre = KEY_TIMBRES[0].to_string();
        }
        if !MOUSE_TIMBRES.contains(&self.mouse_timbre.as_str()) {
            self.mouse_timbre = MOUSE_TIMBRES[0].to_string();
        }
    }

    pub fn name_of(&self, id: &str) -> String {
        self.names
            .get(id)
            .cloned()
            .unwrap_or_else(|| default_name(id).to_string())
    }

    pub fn load(path: &Path) -> Self {
        let mut s: Settings = std::fs::read_to_string(path)
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_default();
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
        assert_eq!(s.names.len(), 1);
        assert_eq!(s.name_of("xuejie").chars().count(), MAX_NAME_CHARS);
        assert_eq!(s.name_of("lanlan"), "蓝蓝");
    }

    #[test]
    fn missing_fields_fall_back_to_defaults() {
        let s: Settings = serde_json::from_str(r#"{"character":"xiaokui","privacy":true}"#).unwrap();
        assert_eq!(s.character, "xiaokui");
        assert!(s.privacy);
        assert!(s.transition);
        assert_eq!(s.pet_scale, 100);
    }
}
