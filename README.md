# Belle Clack

一个住在 macOS 和 Windows 桌面上的键鼠同步桌宠：你敲键盘，她也敲键盘；你动鼠标，她也握着鼠标。

> 创意灵感来自 Clack Clack。本项目是独立实现，代码、角色形象和音效均为原创或程序合成，不使用原项目的任何素材。

## 功能

- **全身角色**：13 位原创女性角色，从头到脚的程序化 SVG 骨骼，坐在高脚凳上，衣服、发型、配饰和坐姿都由人设数据生成；设置里可切换全身 / 半身取景。
- **键鼠同步**：全局监听键盘和鼠标，手臂用 IK 落在真正按下的键上，握鼠标时右手跟着动，按键名会在上方浮出。
- **换班**：从右键菜单或设置里切换角色，旧角色从凳子上站起来，新角色从左侧走入，两人叉腰对峙后旧角色离开，新角色走到键盘前坐下。
- **角色改名**：设置页、右键菜单和托盘菜单同步显示新名字。
- **音效**：12 种键盘音色、3 种鼠标音色，程序实时合成，可分别调节音量；换班时两个角色会合成拟声吵一架。
- **键盘**：60% / 75% / 87% 布局，可选数字小键盘和键帽刻字，按下的键同步高亮。
- **Party Time**：采集电脑正在播放的声音做节拍检测，角色戴上耳机打碟，灯光跟着节拍变化。
- **工作 / 视频模式**：其他应用全屏时自动隐藏桌宠，看视频时自动静音。
- **隐私**：隐私模式只显示双手敲击；密码保护在输入密码时隐藏键名和键位。
- **直播背景**：绿幕、蓝幕、洋红或自定义纯色背景，方便在 OBS 里用色度键抠图。
- **桌宠窗口**：置顶、所有桌面可见、鼠标穿透、大小调节、现实镜像，位置自动记忆。
- **多语言**：简体中文 / English，默认跟随系统。
- **首次运行引导**：图文介绍授权步骤和基本操作，可在设置 → 关于里重新打开。
- **应用内更新**：设置 → 关于 → 检查更新。

## 安装

在 [Releases](https://github.com/python279/clack-clack/releases) 下载对应平台的安装包：

| 平台 | 文件 |
| --- | --- |
| Apple 芯片 Mac（macOS 12.3+） | `*_aarch64.dmg` |
| Intel 芯片 Mac（macOS 12.3+） | `*_x64.dmg` |
| Windows 10 / 11（64 位） | `*_x64-setup.exe` 或 `*.msi` |

### 首次打开

当前安装包没有做 Apple 公证和 Windows 代码签名，首次打开可能被系统拦截：

- **macOS**：打开「系统设置 → 隐私与安全性」，在页面下方找到 Belle Clack，点击「仍要打开」。
- **Windows**：在 SmartScreen 提示窗口中点击「更多信息 → 仍要运行」。

### 让桌宠跟着你动（macOS）

首次启动时系统会弹出输入监控授权框，点「打开系统设置」并勾选 Belle Clack 即可（也可以手动到「系统设置 → 隐私与安全性 → 输入监控」勾选）。授权后应用会自动开始监听；如果没有反应，点设置里的「重新启动应用」。设置 → 隐私与权限 里可以看到当前授权状态。

另外两个权限是可选的：

- **辅助功能**：识别网页和应用里的密码输入框（不授权时仍会通过系统「安全输入」识别大部分密码框）。
- **屏幕录制**：仅 Party Time 使用，macOS 需要它才能采集系统声音（需要 macOS 13 及以上），不会录制画面。授权后需要重启应用。

Windows 不需要任何额外授权。

### 打开设置

右键桌宠，或点击菜单栏（Windows 为通知区域）的托盘图标，选择「设置…」。

## 隐私

键鼠事件只在本机内存中驱动动画，不保存按键记录，不读取剪贴板和输入法文字，也不上传任何数据。Party Time 采集的系统声音只在内存中计算音量和节拍，不保存也不上传。应用唯一的网络请求是你点击「检查更新」时读取版本清单。

## 开发

需要 Node.js 和 Rust（stable）。

```bash
npm install
npm run tauri dev      # 开发运行
npm run tauri build    # 打包
```

调试时可以加启动参数 `--open-settings` 直接打开设置窗口。

本地打包测试（macOS）：`./scripts/build-local.sh` 会打包、安装到 `/Applications` 并启动。如果登录钥匙串里有名为「Belle Clack Local Signing」的代码签名证书（可用钥匙串访问 → 证书助理 → 创建证书，类型选「代码签名」），会用它签名，签名在多次打包之间不变，输入监控只需授权一次；否则使用 ad-hoc 签名，每次打包后需要重新授权。

目录结构：

| 路径 | 说明 |
| --- | --- |
| `src/` | 桌宠窗口前端（角色渲染、换班动画、音效） |
| `src/characters/` | 角色数据（`catalog.ts`）、造型生成（`figure.ts`、`garments.ts`、`hair.ts`）、骨骼动画（`rig.ts`） |
| `gallery.html`、`dev-main.html`、`dev-onboarding.html` | 仅开发用：角色画廊（`/gallery.html?pose=sit\|type\|stand\|walk\|confront\|dj&only=xuejie&scale=1`）、用模拟后端在浏览器里跑桌宠页和引导页，不会打进安装包；`icon.html` 用来生成应用图标（见 `src/dev/icon.ts` 顶部说明） |
| `src/settings/`、`settings.html` | 设置窗口 |
| `src-tauri/src/lib.rs` | 窗口、托盘与菜单、键鼠监听、更新命令 |
| `src-tauri/src/settings.rs` | 设置的定义、校验与持久化 |

新增角色时，需要同时修改 `src/characters/catalog.ts` 和 `src-tauri/src/settings.rs` 里的 `CATALOG`（id、中文默认名、英文默认名），两边的 id 必须一致。角色只是一份数据：体型（girl / youth / mature）、发型、刘海、眼镜、配色、上衣 / 外套 / 下装 / 袜 / 鞋、配饰和坐姿，改完用画廊页看效果。

全身造型是纯程序生成的 SVG 骨骼：各部件的绘制函数集中在 `garments.ts` 和 `hair.ts`，以后想换成手绘或位图，只需替换对应部件。

## 发版

1. 把 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json` 的版本号改成同一个。
2. 提交后执行 `git tag vX.Y.Z && git push origin vX.Y.Z`。
3. GitHub Actions 会构建 macOS（Apple 芯片、Intel）和 Windows 安装包，上传到 Release，并生成供应用内更新使用的 `latest.json`。

需要在仓库的 Actions Secrets 中配置 `TAURI_SIGNING_PRIVATE_KEY`（更新包签名私钥）。对应的公钥已写入 `tauri.conf.json`。

## 支持作者

软件免费使用。如果它陪你工作得很开心，可以在 设置 → 请作者喝咖啡 中扫码赞赏，纯属自愿。
