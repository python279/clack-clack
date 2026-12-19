//! 全局键鼠监听。只关心「按了哪个键 / 鼠标做了什么」，不读取输入的文字。
//!
//! macOS 直接使用 CGEventTap：rdev 0.5.3 会在监听线程里调用输入法接口把键码转成字符，
//! 新版 macOS 要求这些接口在主线程调用；它也不处理「监听因超时被系统关闭」的情况。
//! 其他平台继续使用 rdev。

pub enum Input {
    /// 参数为键码名（与 rdev::Key 的 Debug 名一致，如 KeyA、Space）
    KeyDown(String),
    KeyUp(String),
    MouseDown,
    MouseUp,
    MouseMove,
    Wheel,
    /// 监听曾被系统停用（超时或用户操作），期间的松键事件可能已经丢失，前端应当把所有键视为已松开
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    Reset,
}

#[cfg(target_os = "macos")]
pub use macos::listen;

#[cfg(not(target_os = "macos"))]
pub fn listen(mut callback: impl FnMut(Input) + 'static) -> Result<(), String> {
    use rdev::EventType as E;
    rdev::listen(move |event| {
        let input = match event.event_type {
            E::KeyPress(k) => Input::KeyDown(format!("{k:?}")),
            E::KeyRelease(k) => Input::KeyUp(format!("{k:?}")),
            E::ButtonPress(_) => Input::MouseDown,
            E::ButtonRelease(_) => Input::MouseUp,
            E::MouseMove { .. } => Input::MouseMove,
            E::Wheel { .. } => Input::Wheel,
        };
        callback(input);
    })
    .map_err(|e| format!("{e:?}"))
}

#[cfg(target_os = "macos")]
mod macos {
    use super::Input;
    use std::cell::{Cell, RefCell};
    use std::ffi::c_void;
    use std::ptr;

    type Ref = *mut c_void;
    type TapCallback = extern "C" fn(proxy: Ref, kind: u32, event: Ref, user_info: Ref) -> Ref;

    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGEventTapCreate(
            tap: u32,
            place: u32,
            options: u32,
            events_of_interest: u64,
            callback: TapCallback,
            user_info: Ref,
        ) -> Ref;
        fn CGEventTapEnable(tap: Ref, enable: bool);
        fn CGEventGetIntegerValueField(event: Ref, field: u32) -> i64;
        fn CGEventGetFlags(event: Ref) -> u64;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        static kCFRunLoopCommonModes: Ref;
        fn CFMachPortCreateRunLoopSource(allocator: Ref, port: Ref, order: isize) -> Ref;
        fn CFRunLoopGetCurrent() -> Ref;
        fn CFRunLoopAddSource(run_loop: Ref, source: Ref, mode: Ref);
        fn CFRunLoopRun();
        fn CFRelease(cf: Ref);
    }

    const SESSION_TAP: u32 = 1;
    const HEAD_INSERT: u32 = 0;
    const LISTEN_ONLY: u32 = 1;
    const FIELD_KEYCODE: u32 = 9;

    const LEFT_DOWN: u32 = 1;
    const LEFT_UP: u32 = 2;
    const RIGHT_DOWN: u32 = 3;
    const RIGHT_UP: u32 = 4;
    const MOVED: u32 = 5;
    const LEFT_DRAGGED: u32 = 6;
    const RIGHT_DRAGGED: u32 = 7;
    const KEY_DOWN: u32 = 10;
    const KEY_UP: u32 = 11;
    const FLAGS_CHANGED: u32 = 12;
    const SCROLL: u32 = 22;
    const OTHER_DOWN: u32 = 25;
    const OTHER_UP: u32 = 26;
    const OTHER_DRAGGED: u32 = 27;
    const DISABLED_BY_TIMEOUT: u32 = 0xFFFF_FFFE;
    const DISABLED_BY_USER_INPUT: u32 = 0xFFFF_FFFF;

    type Callback = Box<dyn FnMut(Input)>;

    thread_local! {
        static CALLBACK: RefCell<Option<Callback>> = const { RefCell::new(None) };
        static TAP: Cell<Ref> = const { Cell::new(ptr::null_mut()) };
    }

    extern "C" fn on_event(_proxy: Ref, kind: u32, event: Ref, _user_info: Ref) -> Ref {
        if kind == DISABLED_BY_TIMEOUT || kind == DISABLED_BY_USER_INPUT {
            let tap = TAP.with(Cell::get);
            if !tap.is_null() {
                // SAFETY: tap 是本线程创建且仍然存活的 CFMachPort。
                unsafe { CGEventTapEnable(tap, true) };
            }
            CALLBACK.with(|cb| {
                if let Ok(mut cb) = cb.try_borrow_mut()
                    && let Some(cb) = cb.as_mut()
                {
                    cb(Input::Reset);
                }
            });
            return event;
        }
        // SAFETY: event 由系统传入，在回调期间有效。
        let input = unsafe { convert(kind, event) };
        if let Some(input) = input {
            CALLBACK.with(|cb| {
                if let Ok(mut cb) = cb.try_borrow_mut()
                    && let Some(cb) = cb.as_mut()
                {
                    cb(input);
                }
            });
        }
        event
    }

    unsafe fn convert(kind: u32, event: Ref) -> Option<Input> {
        let keycode = || unsafe { CGEventGetIntegerValueField(event, FIELD_KEYCODE) } as u16;
        Some(match kind {
            LEFT_DOWN | RIGHT_DOWN | OTHER_DOWN => Input::MouseDown,
            LEFT_UP | RIGHT_UP | OTHER_UP => Input::MouseUp,
            MOVED | LEFT_DRAGGED | RIGHT_DRAGGED | OTHER_DRAGGED => Input::MouseMove,
            SCROLL => Input::Wheel,
            KEY_DOWN => Input::KeyDown(key_name(keycode())),
            KEY_UP => Input::KeyUp(key_name(keycode())),
            FLAGS_CHANGED => {
                let code = keycode();
                let mask = modifier_mask(code)?;
                let flags = unsafe { CGEventGetFlags(event) };
                if flags & mask != 0 {
                    Input::KeyDown(key_name(code))
                } else {
                    Input::KeyUp(key_name(code))
                }
            }
            _ => return None,
        })
    }

    /// 修饰键对应的 CGEventFlags 位。
    fn modifier_mask(code: u16) -> Option<u64> {
        Some(match code {
            57 => 0x0001_0000,      // CapsLock
            56 | 60 => 0x0002_0000, // Shift
            59 | 62 => 0x0004_0000, // Control
            58 | 61 => 0x0008_0000, // Option
            55 | 54 => 0x0010_0000, // Command
            63 => 0x0080_0000,      // Fn
            _ => return None,
        })
    }

    /// macOS 虚拟键码 → 与 rdev::Key 一致的名字。
    fn key_name(code: u16) -> String {
        let name = match code {
            0 => "KeyA", 11 => "KeyB", 8 => "KeyC", 2 => "KeyD", 14 => "KeyE", 3 => "KeyF",
            5 => "KeyG", 4 => "KeyH", 34 => "KeyI", 38 => "KeyJ", 40 => "KeyK", 37 => "KeyL",
            46 => "KeyM", 45 => "KeyN", 31 => "KeyO", 35 => "KeyP", 12 => "KeyQ", 15 => "KeyR",
            1 => "KeyS", 17 => "KeyT", 32 => "KeyU", 9 => "KeyV", 13 => "KeyW", 7 => "KeyX",
            16 => "KeyY", 6 => "KeyZ",
            29 => "Num0", 18 => "Num1", 19 => "Num2", 20 => "Num3", 21 => "Num4",
            23 => "Num5", 22 => "Num6", 26 => "Num7", 28 => "Num8", 25 => "Num9",
            49 => "Space", 36 => "Return", 48 => "Tab", 51 => "Backspace", 53 => "Escape",
            117 => "Delete", 57 => "CapsLock", 63 => "Function",
            56 => "ShiftLeft", 60 => "ShiftRight", 59 => "ControlLeft", 62 => "ControlRight",
            58 => "Alt", 61 => "AltGr", 55 => "MetaLeft", 54 => "MetaRight",
            123 => "LeftArrow", 124 => "RightArrow", 125 => "DownArrow", 126 => "UpArrow",
            115 => "Home", 119 => "End", 116 => "PageUp", 121 => "PageDown",
            50 => "BackQuote", 27 => "Minus", 24 => "Equal", 33 => "LeftBracket",
            30 => "RightBracket", 42 => "BackSlash", 41 => "SemiColon", 39 => "Quote",
            43 => "Comma", 47 => "Dot", 44 => "Slash",
            122 => "F1", 120 => "F2", 99 => "F3", 118 => "F4", 96 => "F5", 97 => "F6",
            98 => "F7", 100 => "F8", 101 => "F9", 109 => "F10", 103 => "F11", 111 => "F12",
            82 => "Kp0", 83 => "Kp1", 84 => "Kp2", 85 => "Kp3", 86 => "Kp4", 87 => "Kp5",
            88 => "Kp6", 89 => "Kp7", 91 => "Kp8", 92 => "Kp9", 76 => "KpReturn",
            78 => "KpMinus", 69 => "KpPlus", 67 => "KpMultiply", 75 => "KpDivide",
            65 => "KpDelete", 71 => "NumLock", 114 => "Insert",
            _ => return format!("Unknown({code})"),
        };
        name.to_string()
    }

    /// 在当前线程创建事件监听并阻塞运行。只在监听无法建立或运行循环退出时返回。
    pub fn listen(callback: impl FnMut(Input) + 'static) -> Result<(), String> {
        let mask = [
            LEFT_DOWN, LEFT_UP, RIGHT_DOWN, RIGHT_UP, MOVED, LEFT_DRAGGED, RIGHT_DRAGGED,
            KEY_DOWN, KEY_UP, FLAGS_CHANGED, SCROLL, OTHER_DOWN, OTHER_UP, OTHER_DRAGGED,
        ]
        .iter()
        .fold(0u64, |m, t| m | (1u64 << t));

        CALLBACK.with(|cb| *cb.borrow_mut() = Some(Box::new(callback)));
        // SAFETY: 标准的 CGEventTap + CFRunLoop 用法；创建的对象在返回前释放。
        unsafe {
            let tap = CGEventTapCreate(
                SESSION_TAP,
                HEAD_INSERT,
                LISTEN_ONLY,
                mask,
                on_event,
                ptr::null_mut(),
            );
            if tap.is_null() {
                return Err("无法创建事件监听（可能缺少输入监控权限）".into());
            }
            let source = CFMachPortCreateRunLoopSource(ptr::null_mut(), tap, 0);
            if source.is_null() {
                CFRelease(tap);
                return Err("无法创建运行循环源".into());
            }
            TAP.with(|t| t.set(tap));
            CFRunLoopAddSource(CFRunLoopGetCurrent(), source, kCFRunLoopCommonModes);
            CGEventTapEnable(tap, true);
            CFRunLoopRun();

            TAP.with(|t| t.set(ptr::null_mut()));
            CFRelease(source);
            CFRelease(tap);
        }
        Err("事件监听意外退出".into())
    }
}
