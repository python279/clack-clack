fn main() {
    swift_compat_libs();
    tauri_build::build()
}

/// screencapturekit 的 Swift 桥需要链接 Swift 兼容库。它只在完整 Xcode 的路径下查找，
/// 只装了 Command Line Tools 时兼容库在 <developer dir>/usr/lib/swift/macosx，这里补上。
fn swift_compat_libs() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("macos") {
        return;
    }
    let Ok(out) = std::process::Command::new("xcode-select").arg("-p").output() else {
        return;
    };
    let dev = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let dir = std::path::Path::new(&dev).join("usr/lib/swift/macosx");
    if dir.is_dir() {
        println!("cargo:rustc-link-search=native={}", dir.display());
    }
}
