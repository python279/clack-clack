//! 轮询系统状态：是否有应用全屏、是否在播放视频、焦点是否在密码输入框。
//!
//! - macOS：全屏 = 当前桌面上有普通层级窗口铺满某个显示器；视频 = 有进程阻止显示器休眠
//!   （浏览器和播放器播放视频时都会这么做）；密码 = 系统「安全输入」已开启，
//!   或（授予辅助功能权限后）焦点控件是安全文本框。
//! - Windows：全屏/视频 = 系统报告全屏应用、D3D 全屏或演示模式；密码 = 焦点是带 ES_PASSWORD 的编辑框。

#[derive(Default, Clone, Copy, PartialEq, Eq, Debug)]
pub struct SystemState {
    pub fullscreen: bool,
    pub video: bool,
}

#[cfg(target_os = "macos")]
mod imp {
    use super::SystemState;
    use core_foundation::array::CFArray;
    use core_foundation::base::{CFType, CFTypeRef, TCFType};
    use core_foundation::dictionary::{CFDictionary, CFDictionaryRef};
    use core_foundation::number::CFNumber;
    use core_foundation::string::{CFString, CFStringRef};
    use core_graphics::display::CGDisplay;
    use core_graphics::geometry::CGRect;
    use core_graphics::window::{
        copy_window_info, kCGNullWindowID, kCGWindowListExcludeDesktopElements,
        kCGWindowListOptionOnScreenOnly,
    };
    use std::ffi::c_void;

    #[link(name = "IOKit", kind = "framework")]
    unsafe extern "C" {
        fn IOPMCopyAssertionsStatus(status: *mut CFDictionaryRef) -> i32;
    }

    #[link(name = "Carbon", kind = "framework")]
    unsafe extern "C" {
        fn IsSecureEventInputEnabled() -> bool;
    }

    #[link(name = "ApplicationServices", kind = "framework")]
    unsafe extern "C" {
        fn AXUIElementCreateSystemWide() -> *mut c_void;
        fn AXUIElementCopyAttributeValue(
            element: *mut c_void,
            attribute: CFStringRef,
            value: *mut CFTypeRef,
        ) -> i32;
        fn AXUIElementSetMessagingTimeout(element: *mut c_void, seconds: f32) -> i32;
    }

    fn number(dict: &CFDictionary<CFString, CFType>, key: &'static str) -> Option<i64> {
        dict.find(CFString::from_static_string(key))?
            .downcast::<CFNumber>()?
            .to_i64()
    }

    fn fullscreen() -> bool {
        let displays: Vec<CGRect> = CGDisplay::active_displays()
            .unwrap_or_default()
            .into_iter()
            .map(|id| CGDisplay::new(id).bounds())
            .collect();
        let Some(windows) = copy_window_info(
            kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements,
            kCGNullWindowID,
        ) else {
            return false;
        };
        let own_pid = std::process::id() as i64;
        let windows: CFArray<CFDictionary<CFString, CFType>> =
            // SAFETY: CGWindowListCopyWindowInfo 返回的数组元素都是 CFDictionary。
            unsafe { CFArray::wrap_under_get_rule(windows.as_concrete_TypeRef()) };
        windows.iter().any(|w| {
            if number(&w, "kCGWindowLayer") != Some(0)
                || number(&w, "kCGWindowOwnerPID") == Some(own_pid)
            {
                return false;
            }
            let Some(bounds) = w
                .find(CFString::from_static_string("kCGWindowBounds"))
                .and_then(|b| b.downcast::<CFDictionary>())
                .and_then(|b| CGRect::from_dict_representation(&b))
            else {
                return false;
            };
            displays.iter().any(|d| {
                (bounds.origin.x - d.origin.x).abs() < 1.0
                    && (bounds.origin.y - d.origin.y).abs() < 1.0
                    && (bounds.size.width - d.size.width).abs() < 1.0
                    && (bounds.size.height - d.size.height).abs() < 1.0
            })
        })
    }

    fn video() -> bool {
        let mut status: CFDictionaryRef = std::ptr::null();
        // SAFETY: 成功时返回一个需要调用方释放的字典（create rule）。
        if unsafe { IOPMCopyAssertionsStatus(&mut status) } != 0 || status.is_null() {
            return false;
        }
        let dict: CFDictionary<CFString, CFType> =
            unsafe { CFDictionary::wrap_under_create_rule(status) };
        number(&dict, "PreventUserIdleDisplaySleep").unwrap_or(0) > 0
    }

    pub fn system_state() -> SystemState {
        SystemState {
            fullscreen: fullscreen(),
            video: video(),
        }
    }

    fn copy_attr(element: *mut c_void, name: &'static str) -> Option<CFType> {
        let mut value: CFTypeRef = std::ptr::null();
        let attr = CFString::from_static_string(name);
        // SAFETY: 成功时 value 为 +1 引用，交给 CFType 管理。
        let err = unsafe {
            AXUIElementCopyAttributeValue(element, attr.as_concrete_TypeRef(), &mut value)
        };
        (err == 0 && !value.is_null()).then(|| unsafe { CFType::wrap_under_create_rule(value) })
    }

    /// 焦点是否在密码输入框。`use_ax` 为 true 时额外通过辅助功能接口检查焦点控件类型。
    pub fn in_password_field(use_ax: bool) -> bool {
        // SAFETY: 无参数的系统函数。
        if unsafe { IsSecureEventInputEnabled() } {
            return true;
        }
        if !use_ax {
            return false;
        }
        // SAFETY: 系统级 AXUIElement 由我们创建，用完通过 CFType 释放。
        let system = unsafe { AXUIElementCreateSystemWide() };
        if system.is_null() {
            return false;
        }
        let system = unsafe { CFType::wrap_under_create_rule(system as CFTypeRef) };
        let raw = system.as_CFTypeRef() as *mut c_void;
        // 目标应用无响应时不要卡住轮询线程
        unsafe { AXUIElementSetMessagingTimeout(raw, 0.25) };
        let Some(focused) = copy_attr(raw, "AXFocusedUIElement") else {
            return false;
        };
        copy_attr(focused.as_CFTypeRef() as *mut c_void, "AXSubrole")
            .and_then(|s| s.downcast::<CFString>())
            .is_some_and(|s| s == CFString::from_static_string("AXSecureTextField"))
    }
}

#[cfg(windows)]
mod imp {
    use super::SystemState;
    use windows_sys::Win32::UI::Shell::{
        QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
        SHQueryUserNotificationState,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GUITHREADINFO, GWL_STYLE, GetForegroundWindow, GetGUIThreadInfo, GetWindowLongW,
        GetWindowThreadProcessId,
    };

    const ES_PASSWORD: i32 = 0x0020;

    pub fn system_state() -> SystemState {
        let mut state = 0;
        // SAFETY: 输出参数指向本地变量。
        let ok = unsafe { SHQueryUserNotificationState(&mut state) } == 0;
        let busy = ok
            && matches!(
                state,
                QUNS_BUSY | QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE
            );
        SystemState {
            fullscreen: busy,
            video: busy,
        }
    }

    pub fn in_password_field(_use_ax: bool) -> bool {
        // SAFETY: 只读查询前台窗口和其线程的焦点控件。
        unsafe {
            let fg = GetForegroundWindow();
            if fg.is_null() {
                return false;
            }
            let tid = GetWindowThreadProcessId(fg, std::ptr::null_mut());
            let mut info: GUITHREADINFO = std::mem::zeroed();
            info.cbSize = std::mem::size_of::<GUITHREADINFO>() as u32;
            if GetGUIThreadInfo(tid, &mut info) == 0 || info.hwndFocus.is_null() {
                return false;
            }
            GetWindowLongW(info.hwndFocus, GWL_STYLE) & ES_PASSWORD != 0
        }
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
mod imp {
    use super::SystemState;
    pub fn system_state() -> SystemState {
        SystemState::default()
    }
    pub fn in_password_field(_use_ax: bool) -> bool {
        false
    }
}

pub use imp::{in_password_field, system_state};
