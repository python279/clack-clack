# Belle Clack

一个住在 macOS 和 Windows 桌面上的键鼠同步桌宠：你敲键盘，她也敲键盘；你动鼠标，她也握着鼠标。

> 创意灵感来自 Clack Clack。本项目是独立实现，代码、角色形象和音效均为原创或程序合成，不使用原项目的任何素材。

## 功能

- **键鼠同步**：全局监听键盘和鼠标，角色左右手交替敲键、握鼠标，按键名会在上方浮出。
- **换班**：从右键菜单或设置里切换角色，新角色从左侧走入，两人对峙后旧角色离开，新角色坐下。
- **角色改名**：设置页、右键菜单和托盘菜单同步显示新名字。
- **音效**：键盘敲击声、鼠标点击声，程序实时合成，可分别调节音量。
- **隐私模式**：只显示双手敲击，隐藏键名。
- **桌宠窗口**：置顶、所有桌面可见、鼠标穿透、大小调节、现实镜像，位置自动记忆。
- **应用内更新**：设置 → 关于 → 检查更新。

尚未实现：Party Time 打碟模式、全屏时自动隐藏、数字小键盘与键帽刻字。

## 安装

在 [Releases](https://github.com/python279/clack-clack/releases) 下载对应平台的安装包：

| 平台 | 文件 |
| --- | --- |
| Apple 芯片 Mac（macOS 12+） | `*_aarch64.dmg` |
| Intel 芯片 Mac（macOS 12+） | `*_x64.dmg` |
| Windows 10 / 11（64 位） | `*_x64-setup.exe` 或 `*.msi` |

### 首次打开

当前安装包没有做 Apple 公证和 Windows 代码签名，首次打开可能被系统拦截：

- **macOS**：打开「系统设置 → 隐私与安全性」，在页面下方找到 Belle Clack，点击「仍要打开」。
- **Windows**：在 SmartScreen 提示窗口中点击「更多信息 → 仍要运行」。

### 让桌宠跟着你动（macOS）

首次启动时系统会弹出输入监控授权框，点「打开系统设置」并勾选 Belle Clack 即可（也可以手动到「系统设置 → 隐私与安全性 → 输入监控」勾选）。授权后应用会自动开始监听；如果没有反应，点设置里的「重新启动应用」。设置 → 隐私与权限 里可以看到当前授权状态。

### 打开设置

右键桌宠，或点击菜单栏（Windows 为通知区域）的托盘图标，选择「设置…」。

## 隐私

键鼠事件只在本机内存中驱动动画，不保存按键记录，不读取剪贴板和输入法文字，也不上传任何数据。应用唯一的网络请求是你点击「检查更新」时读取版本清单。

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
| `src/characters/` | 角色定义（`catalog.ts`）和渲染器（`render.ts`） |
| `src/settings/`、`settings.html` | 设置窗口 |
| `src-tauri/src/lib.rs` | 窗口、托盘与菜单、键鼠监听、更新命令 |
| `src-tauri/src/settings.rs` | 设置的定义、校验与持久化 |

新增角色时，需要同时修改 `src/characters/catalog.ts` 和 `src-tauri/src/settings.rs` 里的 `CATALOG`，两边的 id 必须一致。

## 发版

1. 把 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json` 的版本号改成同一个。
2. 提交后执行 `git tag vX.Y.Z && git push origin vX.Y.Z`。
3. GitHub Actions 会构建 macOS（Apple 芯片、Intel）和 Windows 安装包，上传到 Release，并生成供应用内更新使用的 `latest.json`。

需要在仓库的 Actions Secrets 中配置 `TAURI_SIGNING_PRIVATE_KEY`（更新包签名私钥）。对应的公钥已写入 `tauri.conf.json`。

## 支持作者

软件免费使用。如果它陪你工作得很开心，可以在 设置 → 请作者喝咖啡 中扫码赞赏，纯属自愿。
