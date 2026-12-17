//! 系统权限相关的查询和跳转。

#[cfg(target_os = "macos")]
#[link(name = "CoreGraphics", kind = "framework")]
unsafe extern "C" {
    fn CGPreflightListenEventAccess() -> bool;
}

/// 输入监控权限是否已授予（macOS）。其他平台默认视为已授予。
pub fn input_monitoring_granted() -> bool {
    #[cfg(target_os = "macos")]
    {
        // SAFETY: 无参数的系统函数，只读查询权限状态。
        unsafe { CGPreflightListenEventAccess() }
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

/// 打开「系统设置 → 隐私与安全性 → 输入监控」。
pub fn open_input_monitoring_settings() {
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent")
            .spawn();
    }
}
