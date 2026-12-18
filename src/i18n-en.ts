/** 英文翻译表：key 是页面和代码中的中文原文。缺失的条目会原样显示中文。 */
export const EN: Record<string, string> = {
  // ---- 设置：导航 ----
  设置: "Settings",
  通用: "General",
  键鼠同步: "Input Sync",
  隐私与权限: "Privacy & Permissions",
  关于: "About",
  请作者喝咖啡: "Buy Me a Coffee",
  退出: "Quit",
  版本: "Version",

  // ---- 通用 ----
  外观与动效: "Appearance & Motion",
  "语言 / Language": "Language / 语言",
  "跟随系统时，中文系统显示简体中文，其他语言显示英文":
    "When following the system, Chinese systems use Simplified Chinese and all others use English",
  跟随系统: "Follow system",
  角色: "Character",
  "切换当前坐在键盘前的角色，也可以在右键菜单的「换班」里选择":
    "Choose who sits at the keyboard. You can also pick from “Switch Character” in the right-click menu",
  改名: "Rename",
  保存: "Save",
  取消: "Cancel",
  "最多 12 个字": "Up to 12 characters",
  换班动画: "Shift-change animation",
  "换角色时播放两个角色交接的动画；关闭则直接切换":
    "Play a hand-over animation when switching characters; off switches instantly",
  自动换班: "Auto shift change",
  "按设定时长依次切换角色，修改时间后重新计时":
    "Rotate characters at the set interval; changing the interval restarts the timer",
  分钟: "min",
  对峙配音: "Face-off voices",
  "换班时两个角色叽叽喳喳吵一架（合成拟声，没有真实语音）":
    "The two characters bicker during a shift change (synthesized babble, no real speech)",
  试听: "Preview",
  桌宠大小: "Pet size",
  取景: "Framing",
  "全身显示头到脚和凳子；半身只显示上半身和键盘，占用屏幕更少":
    "Full body shows head to toe with the stool; half body shows only the upper body and keyboard, taking less screen space",
  全身: "Full body",
  半身: "Half body",
  现实镜像: "Mirror",
  "水平翻转桌宠与键鼠画面，使动作方向与现实双手一致":
    "Flip the pet horizontally so her hands match your real hands",
  减少动态效果: "Reduce motion",
  "关闭待机晃动和气泡跳动，保留敲击反馈": "Turn off idle sway and bubble bounce; keep typing feedback",
  行为: "Behavior",
  显示桌宠: "Show pet",
  "关闭后桌宠会隐藏，可从菜单栏（托盘）图标重新打开":
    "When off the pet is hidden; bring it back from the menu bar (tray) icon",
  全屏时隐藏桌宠: "Hide during full screen",
  "其他应用全屏（看视频、演示、玩游戏）时自动隐藏，退出全屏后恢复":
    "Hide automatically when another app goes full screen (videos, slides, games) and come back afterwards",
  看视频时静音: "Mute while watching videos",
  "检测到正在播放视频或有应用全屏时，暂停键鼠音效和对峙配音":
    "Silence typing sounds and voices while a video is playing or an app is full screen",
  当前检测结果: "Current detection",
  每隔一两秒检测一次: "Checked every second or two",
  有应用全屏: "App in full screen",
  正在播放视频: "Video playing",
  未检测到: "Nothing detected",
  桌面窗口: "Desktop Window",
  始终置顶: "Always on top",
  让桌宠显示在其他窗口上方: "Keep the pet above other windows",
  在所有桌面显示: "Show on all desktops",
  "切换桌面时，桌宠跟过来": "The pet follows you across desktops",
  鼠标穿透: "Click-through",
  "点击会穿过桌宠，落到后面的窗口。关闭时可用托盘菜单的「切换完全穿透」":
    "Clicks pass through the pet to the window behind. Use “Click-through” in the tray menu to turn it off",
  桌宠位置: "Pet position",
  将桌宠移回屏幕可见区域: "Move the pet back onto the visible screen",
  找回桌宠: "Find pet",
  直播背景: "Streaming Background",
  背景: "Background",
  "给桌宠铺一层纯色背景，在 OBS 里用「色度键」滤镜抠掉即可":
    "Put a solid color behind the pet, then remove it in OBS with a Chroma Key filter",
  "透明（默认）": "Transparent (default)",
  绿幕: "Green screen",
  蓝幕: "Blue screen",
  洋红: "Magenta",
  自定义颜色: "Custom color",

  // ---- 键鼠同步 ----
  工作台模式: "Desk Mode",
  当前操作台: "Current desk",
  "Party Time 模式会停止监听键鼠，改为跟随电脑正在播放的音乐打碟":
    "Party Time stops following your keyboard and mouse and DJs to whatever music your computer is playing",
  "牛马模式（跟随键鼠）": "Work mode (follow input)",
  "Party Time（跟随音乐）": "Party Time (follow music)",
  系统声音采集: "System audio capture",
  "播放音乐时角色会戴上耳机打碟，灯光跟着节拍变化":
    "When music plays she puts on headphones and DJs, with lights pulsing to the beat",
  正在聆听: "Listening",
  未开始: "Not running",
  重新启动应用: "Relaunch app",
  授权屏幕录制: "Allow Screen Recording",
  连接状态: "Connection",
  全局键鼠监听: "Global input listener",
  桌宠正在跟随键盘和鼠标: "The pet is following your keyboard and mouse",
  暂停键鼠同步: "Pause input sync",
  "暂停期间，桌宠会停止跟随键盘和鼠标": "While paused the pet ignores your keyboard and mouse",
  键盘反馈: "Keyboard",
  键盘布局: "Keyboard layout",
  "桌宠面前的键盘样式，按下的键会同步高亮": "The keyboard in front of the pet; pressed keys light up",
  "60%（紧凑）": "60% (compact)",
  "75%（带功能键和方向键）": "75% (function and arrow keys)",
  "87%（无数字区标准键盘）": "87% (tenkeyless)",
  数字小键盘: "Numpad",
  在键盘侧面显示独立的数字小键盘区: "Show a separate numeric keypad beside the keyboard",
  按键气泡: "Key bubbles",
  "按下键盘时，在桌宠上方显示键名": "Show the key name above the pet when you press a key",
  键帽刻字: "Keycap legends",
  在桌宠的键盘上显示按键字符: "Print characters on the pet's keycaps",
  键鼠音效: "Sounds",
  键盘敲击声: "Typing sound",
  "实际按下时播放一次，长按不会连续播放": "Plays once per press; holding a key doesn't repeat it",
  键盘音色: "Keyboard sound",
  "程序实时合成，每次敲击略有变化，大键更低沉":
    "Synthesized live, slightly different each press; big keys sound deeper",
  键盘音量: "Keyboard volume",
  鼠标点击声: "Click sound",
  "点击鼠标左键、右键或中键时播放": "Plays on left, right or middle click",
  鼠标音色: "Mouse sound",
  鼠标音量: "Mouse volume",

  // ---- 音色 ----
  "青轴 · 清脆咔嗒": "Blue switch · crisp click",
  "茶轴 · 柔和段落": "Brown switch · soft bump",
  "红轴 · 顺滑线性": "Red switch · smooth linear",
  "静音轴 · 轻柔安静": "Silent switch · hushed",
  "奶油轴 · 厚重 Thock": "Creamy · deep thock",
  "麻将音 · 清亮碰撞": "Mahjong · bright clack",
  "静电容 · 圆润闷响": "Topre · round and muted",
  "弹簧轴 · 复古机械": "Buckling spring · retro",
  "打字机 · 金属敲击": "Typewriter · metal strike",
  "剪刀脚 · 笔记本键盘": "Scissor · laptop keyboard",
  "泡泡音 · 软萌": "Bubble · soft and cute",
  "像素电子 · 8-bit": "Pixel · 8-bit",
  清脆点击: "Crisp click",
  静音微动: "Silent click",
  电竞鼠标: "Gaming mouse",

  // ---- 隐私与权限 ----
  隐私: "Privacy",
  隐私模式: "Privacy mode",
  "打字时只显示双爪轻拍，隐藏键名和具体键位": "Only show tapping paws; hide key names and positions",
  密码保护: "Password guard",
  "正在输入密码时，不显示键名和具体键位": "Hide key names and positions while you type a password",
  "正在输入密码时，不显示键名和具体键位。授权「辅助功能」后可识别更多密码框":
    "Hide key names and positions while you type a password. Allow Accessibility to detect more password fields",
  "键鼠状态只在本机内存中处理，不保存按键记录，也不上传任何数据。":
    "Input is processed in memory on this device only. Nothing is recorded or uploaded.",
  启动方式: "Startup",
  开机自启: "Launch at login",
  "登录系统时自动打开 Belle Clack": "Open Belle Clack when you log in",
  系统权限: "System Permissions",
  输入监控: "Input Monitoring",
  "允许桌宠在其他应用中监听键鼠。未授权时，请在系统设置中勾选 Belle Clack":
    "Lets the pet follow your input in other apps. If not allowed, enable Belle Clack in System Settings",
  系统设置: "System Settings",
  辅助功能: "Accessibility",
  "可选。用于识别网页和应用里的密码输入框，配合「密码保护」使用":
    "Optional. Detects password fields in web pages and apps for Password guard",
  授权辅助功能: "Allow Accessibility",
  屏幕录制: "Screen Recording",
  "可选。仅 Party Time 使用：macOS 需要它才能采集系统播放的声音，不会录制画面":
    "Optional, Party Time only: macOS requires it to capture system audio. The screen is never recorded",
  "Windows 不需要额外授权。": "Windows needs no extra permissions.",
  已允许: "Allowed",
  未允许: "Not allowed",

  // ---- 关于 ----
  "一只陪你敲键盘的桌宠。": "A desktop pet that types along with you.",
  版本更新: "Updates",
  检查更新: "Check for updates",
  点击后从发布渠道获取最新版本信息: "Fetch the latest version info from the release channel",
  下载并安装: "Download & install",
  更新内容: "What's new",
  "正在检查…": "Checking…",
  已是最新版本: "You're up to date",
  "发现新版本 {v}（当前 {c}）": "Version {v} is available (current {c})",
  "检查失败：": "Check failed: ",
  "正在下载并安装，完成后会自动重启…": "Downloading and installing; the app will restart when done…",
  "安装失败：": "Install failed: ",
  关于隐私: "Privacy",
  "Belle Clack 不采集任何个人信息，不保存按键记录，也不上传任何数据。":
    "Belle Clack collects no personal information, keeps no keystroke history and uploads nothing.",
  "除你点击「检查更新」时访问发布渠道获取版本信息外，应用不会发起任何网络请求。键鼠事件只在本机驱动动画。":
    "Apart from contacting the release channel when you click “Check for updates”, the app makes no network requests. Input only drives the animation locally.",
  首次打开: "First Launch",
  新手引导: "Welcome guide",
  重新查看首次运行时的图文引导: "Show the first-run guide again",
  打开引导: "Open guide",
  "当前安装包没有做 Apple 公证和 Windows 代码签名，首次打开可能被系统拦截。":
    "The installers are not notarized by Apple or code-signed for Windows, so the system may block the first launch.",
  "：打开「系统设置 → 隐私与安全性」，在页面下方找到 Belle Clack，点击「仍要打开」。然后在「隐私与安全性 → 输入监控」中勾选 Belle Clack，按提示重新打开应用，桌宠才能跟随键鼠。":
    ": open System Settings → Privacy & Security, find Belle Clack near the bottom and click “Open Anyway”. Then enable Belle Clack under Privacy & Security → Input Monitoring and reopen the app when asked.",
  "：在 SmartScreen 提示窗口中点击「更多信息 → 仍要运行」。":
    ": in the SmartScreen dialog click “More info → Run anyway”.",

  // ---- 打赏 ----
  "Belle Clack 免费使用，不含广告，也不上传任何数据。如果它陪你工作得很开心，欢迎扫码赞赏，支持项目持续维护。":
    "Belle Clack is free, ad-free and uploads nothing. If it makes your workday nicer, a tip helps keep the project going.",
  "微信扫一扫 · python279 的赞赏码": "Scan with WeChat · python279's tip code",
  "赞赏纯属自愿，与任何功能无关。": "Tips are entirely voluntary and unlock nothing.",
  微信赞赏码: "WeChat tip code",

  // ---- 引导 ----
  "欢迎使用 Belle Clack": "Welcome to Belle Clack",
  "一只陪你敲键盘的桌宠：你打字，她也打字；你点鼠标，她也点鼠标。":
    "A desktop pet that keeps you company: when you type, she types; when you click, she clicks.",
  "隐私与安全性 › 输入监控": "Privacy & Security › Input Monitoring",
  允许监听键盘和鼠标: "Allow keyboard and mouse monitoring",
  "macOS 需要你在「系统设置 → 隐私与安全性 → 输入监控」里打开 Belle Clack 的开关，桌宠才能跟着你敲键盘。":
    "macOS needs you to turn on Belle Clack under System Settings → Privacy & Security → Input Monitoring so the pet can follow your typing.",
  打开系统设置: "Open System Settings",
  授权后重新启动应用: "Relaunch after allowing",
  "只读取按下了哪个键，用来驱动动画；不记录输入内容，也不上传任何数据。":
    "Only which key was pressed is read, to drive the animation. Nothing you type is recorded or uploaded.",
  "Windows 不需要额外授权，桌宠已经在跟随你的键盘和鼠标了。":
    "Windows needs no permission; the pet is already following your keyboard and mouse.",
  和桌宠相处: "Living with your pet",
  拖动: "Drag",
  "：按住桌宠可以把她放到屏幕任意位置，位置会自动记住":
    ": hold the pet to move her anywhere; the position is remembered",
  右键: "Right-click",
  "：打开菜单，可以换班、改名、暂停同步、打开设置":
    ": open the menu to switch characters, rename, pause syncing or open settings",
  菜单栏图标: "Menu bar icon",
  "：桌宠被隐藏或穿透时，从这里找回她": ": bring the pet back from here when she's hidden or click-through",
  "：播放音乐时，她会戴上耳机跟着节拍打碟": ": when music plays she puts on headphones and DJs to the beat",
  "：设置里可以开启绿幕，方便在 OBS 中抠图": ": turn on a green screen in settings to key her out in OBS",
  可选功能: "Optional features",
  "下面这些权限都不是必需的，以后也可以在「设置 → 隐私与权限」里打开。":
    "None of these are required. You can enable them later in Settings → Privacy & Permissions.",
  "：识别网页和应用里的密码输入框，输入密码时不显示按键":
    ": detect password fields in web pages and apps and hide keys while you type passwords",
  授权: "Allow",
  "：仅 Party Time 使用，用来采集系统播放的声音，不会录制画面":
    ": Party Time only, used to capture system audio. The screen is never recorded",
  "：已自动开启，在密码框中输入时不显示按键": ": on by default; keys are hidden while typing in password fields",
  "：直接采集系统声音，不需要额外授权": ": captures system audio directly, no permission needed",
  上一步: "Back",
  下一步: "Next",
  打开设置: "Open Settings",
  开始使用: "Get started",

  // ---- 桌宠 ----
  "输入新名字，回车保存": "Type a new name, press Enter to save",
  空格: "Space",
  "Party Time！播放音乐就开始打碟": "Party Time! Play some music and she'll start DJing",
  "Party Time 无法采集声音，详见设置": "Party Time can't capture audio. See Settings",

  // ---- Rust 返回的错误 ----
  "需要「屏幕录制」权限才能采集系统声音，授权后请重启应用":
    "Screen Recording permission is required to capture system audio. Relaunch the app after allowing it",
  启动系统声音采集超时: "Timed out starting system audio capture",
  当前平台不支持采集系统声音: "System audio capture isn't supported on this platform",
  没有找到声音输出设备: "No audio output device found",
  没有找到显示器: "No display found",
};
