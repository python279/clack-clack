# Belle Clack

一个住在 macOS 和 Windows 桌面上的键鼠同步桌宠：你敲键盘，她也敲键盘；你动鼠标，她也握着鼠标。

> 创意灵感来自 Clack Clack。本项目是独立实现，代码、角色形象和音效均为原创或程序合成，不使用原项目的任何素材。

<p align="center">
  <img src="docs/images/characters.png" alt="13 位原创角色" width="100%" />
</p>

## 功能一览

### 13 位原创全身角色

每位角色都是从头到脚的程序化 SVG 骨骼：发型、刘海、眼镜、配色、上衣 / 外套 / 下装 / 袜 / 鞋、配饰和坐姿全部由人设数据生成，没有任何外部素材。她们坐在高脚凳上面对键盘，会眨眼，也会随着你的操作改变表情。

| 名字 | 人设 | 名字 | 人设 |
| --- | --- | --- | --- |
| 学姐 | 温柔的文学系学姐 | 小满 | 元气满满的少女 |
| 小葵 | 活泼的向日葵少女 | 月见 | 温柔文艺的少女 |
| 蓝蓝 | 酷酷的机车少女 | 艾琳 | 复古摩登的港风美人 |
| 夏晚 | 性感御姐 | 奶糖 | 甜酷 Y2K 少女 |
| 林知夏 | 知性学姐 | 沈青 | 干练的职场精英 |
| 桃桃 | 青春活力少女 | 星野 | 戴着耳机的游戏宅 |
| 苏墨 | 冷艳理性的程序员 | | |

名字可以在设置页、右键菜单和托盘菜单里自由改名，三处同步更新。

### 键鼠同步

<table>
  <tr>
    <td width="50%"><img src="docs/images/typing.png" alt="敲键盘" /></td>
    <td width="50%"><img src="docs/images/keyboard-87.png" alt="87 键布局加数字小键盘" /></td>
  </tr>
  <tr>
    <td align="center">手落在真正按下的键上，按键名在上方浮出</td>
    <td align="center">60% / 75% / 87% 布局，可加数字小键盘</td>
  </tr>
</table>

- **全局监听**键盘和鼠标：你在任何应用里敲键盘、点鼠标，桌宠都会同步。
- **手臂二段 IK**：双手根据按下的键位置伸过去，左右手分工，F / J 是回到的基准键位。
- **鼠标在她的右手边**：移动、点击、滚动鼠标时，右手会握着鼠标动；一段时间没有鼠标操作后回到键盘。
- **键盘**：60%（紧凑）/ 75%（带功能键和方向键）/ 87%（无数字区标准键盘）三种布局，可选数字小键盘和键帽刻字，按下的键同步高亮。
- **按键气泡**：按下的键名在桌宠上方浮出（可关闭）。
- **自动重复不吵人**：长按键只响一次；漏掉松键事件时也不会让后续按键失声。

下面是同一位角色在不同状态下的样子：敲键盘、握鼠标、走路、叉腰对峙、戴耳机打碟。

<p align="center">
  <img src="docs/images/poses.png" alt="敲键盘、握鼠标、走路、叉腰、打碟" width="100%" />
</p>

### 换班：交接、对峙、入座

在右键菜单、托盘菜单或设置里切换角色时，不是直接闪一下换掉，而是一小段交接动画：

1. 当前角色从凳子上站起来；
2. 新角色从左侧走入；
3. 两人叉腰对峙，头顶冒出“!!”，开启“对峙配音”后，两人还会用合成拟声吵一架；
4. 旧角色走开，新角色走到键盘前坐下。

<table>
  <tr>
    <td width="50%"><img src="docs/images/handover.png" alt="新角色走入" /></td>
    <td width="50%"><img src="docs/images/confront-greenscreen.png" alt="两人对峙（半身取景，绿幕背景）" /></td>
  </tr>
  <tr>
    <td align="center">新角色走入</td>
    <td align="center">两人对峙</td>
  </tr>
</table>

还可以开启**自动换班**，每隔设定的分钟数依次轮换角色；换班动画可以整体关闭，改成直接切换。

### 全身 / 半身取景

设置 → 通用 → 取景，可以选只显示上半身和键盘，占用的屏幕更小，适合放在角落或做直播画面。桌宠大小另有滑块调节（现实镜像、减少动态效果也在这里）。

<p align="center">
  <img src="docs/images/half.png" alt="半身取景" width="100%" />
</p>

### 音效

- **12 种键盘音色**：青轴、茶轴、红轴、静音轴、奶油轴、麻将音、静电容、弹簧轴、打字机、剪刀脚、泡泡音、像素电子。
- **3 种鼠标音色**：清脆点击、静音微动、电竞鼠标。
- 全部由 WebAudio **实时合成**，每次敲击略有变化，大键更低沉；键盘和鼠标音量分别调节，设置里可以试听。
- 键盘音效实际按下时才播放一次，长按不会连续播放。

### Party Time：跟着音乐打碟

工作台模式切到 Party Time 后，桌宠会采集电脑**正在播放的声音**做节拍检测：角色戴上耳机站到调音台前打碟，灯光跟着节拍变化。播放停止后自动安静下来。

<p align="center">
  <img src="docs/images/party.png" alt="Party Time" width="320" />
</p>

macOS 需要「屏幕录制」权限才能采集系统声音（仅用于声音，不录制画面）；Windows 不需要。采集只在内存里计算音量和节拍，不保存也不上传任何音频。

### 工作 / 视频模式

- **全屏时隐藏桌宠**：其他应用全屏（看视频、演示、玩游戏）时自动隐藏，退出全屏后恢复。
- **看视频时静音**：检测到正在播放视频或有应用全屏时，暂停键鼠音效和对峙配音。

### 隐私

<p align="center">
  <img src="docs/images/settings-privacy.png" alt="隐私与权限设置" width="640" />
</p>

- **隐私模式**：打字时只显示双爪轻拍，隐藏键名和具体键位。
- **密码保护**：检测到正在输入密码时，自动隐藏键名和键位。
- 键鼠事件只在本机内存里驱动动画，不保存按键记录，不读取剪贴板和输入法文字，不上传任何数据。

### 直播背景

给桌宠铺一层绿幕、蓝幕、洋红或自定义纯色背景，在 OBS 里用“色度键”滤镜就能把角色干净地抠出来（上面的对峙截图就是绿幕 + 半身取景）。

### 桌宠窗口

置顶、所有桌面可见、鼠标穿透（或托盘菜单一键完全穿透）、大小调节、现实镜像（水平翻转，使动作方向与现实双手一致）、位置自动记忆，丢失时可以“找回桌宠”。

### 睡眠唤醒后照常工作

电脑睡眠 / 唤醒、锁屏、切换输出设备之后，桌宠会自动恢复：重建音频，重新启用被系统停用的键鼠监听，清掉可能卡住的按键，Party Time 的声音采集也会自动重新建立，不需要重启应用。

### 设置窗口

右键桌宠或点击托盘图标，选择“设置…”。设置分为通用、键鼠同步、隐私与权限、关于、请作者喝咖啡几页。

<table>
  <tr>
    <td width="50%"><img src="docs/images/settings-general.png" alt="通用设置" /></td>
    <td width="50%"><img src="docs/images/settings-sync.png" alt="键鼠同步设置" /></td>
  </tr>
  <tr>
    <td align="center">通用：角色、换班、取景、窗口、直播背景</td>
    <td align="center">键鼠同步：工作台模式、键盘布局、音效</td>
  </tr>
</table>

### 其他

- **多语言**：简体中文 / English，默认跟随系统。
- **首次运行引导**：图文介绍授权步骤和基本操作，可在设置 → 关于里重新打开。
- **应用内更新**：设置 → 关于 → 检查更新。
- **开机自启**：设置 → 隐私与权限 → 启动方式。

<p align="center">
  <img src="docs/images/onboarding.png" alt="首次运行引导" width="420" />
</p>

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
| `gallery.html`、`dev-main.html`、`dev-settings.html`、`dev-onboarding.html` | 仅开发用：角色画廊（`/gallery.html?pose=type,mouse,walk,confront,dj&only=xuejie,lanlan&scale=0.8&view=half`，pose 和 only 都可用逗号组合）、用模拟后端在浏览器里跑桌宠页、设置页和引导页，不会打进安装包；README 里的截图就是这样截的；`icon.html` 用来生成应用图标（见 `src/dev/icon.ts` 顶部说明） |
| `src/settings/`、`settings.html` | 设置窗口 |
| `src-tauri/src/lib.rs` | 窗口、托盘与菜单、键鼠监听、更新命令 |
| `src-tauri/src/settings.rs` | 设置的定义、校验与持久化 |
| `src-tauri/src/party.rs` | Party Time 的系统声音采集与节拍检测（睡眠唤醒后自动重建） |
| `docs/images/` | README 用到的截图 |

新增角色时，需要同时修改 `src/characters/catalog.ts` 和 `src-tauri/src/settings.rs` 里的 `CATALOG`（id、中文默认名、英文默认名），两边的 id 必须一致。角色只是一份数据：体型（girl / youth / mature）、发型、刘海、眼镜、配色、上衣 / 外套 / 下装 / 袜 / 鞋、配饰和坐姿，改完用画廊页看效果。

全身造型是纯程序生成的 SVG 骨骼：各部件的绘制函数集中在 `garments.ts` 和 `hair.ts`，以后想换成手绘或位图，只需替换对应部件。

## 发版

1. 把 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json` 的版本号改成同一个。
2. 提交后执行 `git tag vX.Y.Z && git push origin vX.Y.Z`。
3. GitHub Actions 会构建 macOS（Apple 芯片、Intel）和 Windows 安装包，上传到 Release，并生成供应用内更新使用的 `latest.json`。

需要在仓库的 Actions Secrets 中配置 `TAURI_SIGNING_PRIVATE_KEY`（更新包签名私钥）。对应的公钥已写入 `tauri.conf.json`。

## 支持作者

软件免费使用。如果它陪你工作得很开心，可以在 设置 → 请作者喝咖啡 中扫码赞赏，纯属自愿。

<p align="center">
  <img src="public/donate-qr.jpg" alt="微信赞赏码" width="260" />
</p>
