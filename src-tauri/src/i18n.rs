//! Rust 侧需要的界面文字（菜单、窗口标题）。网页里的文字由前端 src/i18n.ts 翻译。

/// 把设置里的 language 解析为具体语言：zh-CN 或 en。
pub fn resolve(language: &str) -> &'static str {
    match language {
        "zh-CN" => "zh-CN",
        "en" => "en",
        _ => {
            let locale = sys_locale::get_locale().unwrap_or_default().to_lowercase();
            if locale.starts_with("zh") { "zh-CN" } else { "en" }
        }
    }
}

/// 按语言取文字。key 使用中文原文，英文缺失时回退为中文。
pub fn t(lang: &str, zh: &'static str) -> &'static str {
    if lang != "en" {
        return zh;
    }
    match zh {
        "显示 / 隐藏桌宠" => "Show / Hide Pet",
        "换班" => "Switch Character",
        "改名…" => "Rename…",
        "Party Time" => "Party Time",
        "设置…" => "Settings…",
        "切换暂停 / 恢复" => "Pause / Resume",
        "切换隐私模式" => "Privacy Mode",
        "切换完全穿透" => "Click-through",
        "重置桌宠位置" => "Reset Pet Position",
        "重启 Belle Clack" => "Restart Belle Clack",
        "退出 Belle Clack" => "Quit Belle Clack",
        "设置" => "Settings",
        "欢迎使用 Belle Clack" => "Welcome to Belle Clack",
        _ => zh,
    }
}
