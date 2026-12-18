//! 系统权限相关的查询、申请和跳转。macOS 以外的平台没有这些权限，一律视为已授予。

#[cfg(target_os = "macos")]
mod ffi {
    use core_foundation::base::TCFType;
    use core_foundation::boolean::CFBoolean;
    use core_foundation::dictionary::{CFDictionary, CFDictionaryRef};
    use core_foundation::string::{CFString, CFStringRef};

    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        pub fn CGPreflightListenEventAccess() -> bool;
        pub fn CGRequestListenEventAccess() -> bool;
        pub fn CGPreflightScreenCaptureAccess() -> bool;
        pub fn CGRequestScreenCaptureAccess() -> bool;
    }

    #[link(name = "ApplicationServices", kind = "framework")]
    unsafe extern "C" {
        pub fn AXIsProcessTrusted() -> bool;
        fn AXIsProcessTrustedWithOptions(options: CFDictionaryRef) -> bool;
        static kAXTrustedCheckOptionPrompt: CFStringRef;
    }

    /// 带提示地检查辅助功能权限：未授权时系统会弹窗，并把应用加入列表。
    pub fn ax_request() -> bool {
        // SAFETY: kAXTrustedCheckOptionPrompt 是系统提供的常量字符串。
        let key = unsafe { CFString::wrap_under_get_rule(kAXTrustedCheckOptionPrompt) };
        let options = CFDictionary::from_CFType_pairs(&[(key, CFBoolean::true_value())]);
        // SAFETY: options 在调用期间有效。
        unsafe { AXIsProcessTrustedWithOptions(options.as_concrete_TypeRef()) }
    }
}

fn open_privacy_pane(_anchor: &str) {
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .arg(format!(
                "x-apple.systempreferences:com.apple.preference.security?{_anchor}"
            ))
            .spawn();
    }
}

/// 输入监控权限是否已授予。
pub fn input_monitoring_granted() -> bool {
    #[cfg(target_os = "macos")]
    {
        // SAFETY: 无参数的系统函数，只读查询权限状态。
        unsafe { ffi::CGPreflightListenEventAccess() }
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
        unsafe { ffi::CGRequestListenEventAccess() }
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

pub fn open_input_monitoring_settings() {
    open_privacy_pane("Privacy_ListenEvent");
}

/// 辅助功能权限是否已授予（用于读取当前焦点控件是否为密码框）。
pub fn accessibility_granted() -> bool {
    #[cfg(target_os = "macos")]
    {
        // SAFETY: 无参数的系统函数，只读查询权限状态。
        unsafe { ffi::AXIsProcessTrusted() }
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

pub fn request_accessibility() -> bool {
    #[cfg(target_os = "macos")]
    {
        ffi::ax_request()
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

pub fn open_accessibility_settings() {
    open_privacy_pane("Privacy_Accessibility");
}

/// 屏幕录制权限是否已授予（Party Time 通过屏幕录制接口采集系统声音）。
pub fn screen_capture_granted() -> bool {
    #[cfg(target_os = "macos")]
    {
        // SAFETY: 无参数的系统函数，只读查询权限状态。
        unsafe { ffi::CGPreflightScreenCaptureAccess() }
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

pub fn request_screen_capture() -> bool {
    #[cfg(target_os = "macos")]
    {
        // SAFETY: 无参数的系统函数，只触发系统授权流程。
        unsafe { ffi::CGRequestScreenCaptureAccess() }
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

pub fn open_screen_capture_settings() {
    open_privacy_pane("Privacy_ScreenCapture");
}
