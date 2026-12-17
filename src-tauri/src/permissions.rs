//! 系统权限相关的查询、申请和跳转。

#[cfg(target_os = "macos")]
#[link(name = "CoreGraphics", kind = "framework")]
unsafe extern "C" {
    fn CGPreflightListenEventAccess() -> bool;
    fn CGRequestListenEventAccess() -> bool;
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

/// 向系统申请输入监控权限：未决定时会弹出系统授权对话框，
/// 并把应用加入「输入监控」列表。已决定（允许/拒绝）后不会再次弹窗。
pub fn request_input_monitoring() -> bool {
    #[cfg(target_os = "macos")]
    {
        // SAFETY: 无参数的系统函数，只触发系统授权流程。
        unsafe { CGRequestListenEventAccess() }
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
