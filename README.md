# 忘川笔记 · Lethe Notes

> **警告：本软件的核心功能是不可逆地销毁你的数据，请勿在此存放任何有价值、需要留存或无法承受丢失的信息。**
>
> *WARNING: The core purpose of this software is to irreversibly degrade and destroy your data. Do not store anything valuable, actionable, or irreplaceable here.*

---

## 一、理念：无用之用与坐忘

**忘川笔记 (Lethe Notes)** 是一款基于庄子「无用之用」与「坐忘」思想的反效率 AI 笔记应用。

现代笔记软件都在帮助你囤积、分类、检索与永生保存；而忘川笔记反其道而行——利用 AI 算力主动为你的文字制造**熵增**，剥离其中的功利性诉求、数字与待办，将其坍缩为毫无实用价值的残诗意象，并最终在时间流中彻底蒸发为一抹留白。

为了贯彻反效率哲学，本应用**严格禁止**以下一切功能：
- 无文件夹、无标签、无搜索框、无排序筛选
- 无字数统计、无置顶、无星标
- 无导出功能、无回收站、无历史版本恢复
- 无云端同步、无账号系统（换设备或清空浏览器缓存即彻底消失，天然契合无常）

---

## 二、四阶段 AI 风化引擎 (Entropy Engine)

每篇笔记仅在本地 `IndexedDB` 中记录 `createdAt`、`stage` 与 `viewCount`，**绝不保留原文备份**。每次打开页面时，前端以懒加载方式扫描笔记年龄，异步推进风化并不可逆覆写原文：

| 阶段 | 触发阈值 | 表现与风化方式 |
| :--- | :--- | :--- |
| **Stage 1 · 初落墨** | 第 1 天（`< 3` 天） | 保留原文，墨色透明度随时间缓缓衰减 |
| **Stage 2 · 去功利化** | 第 3 天（`3` 天） | 调用 LLM 抽离时间、人名、KPI、数字、待办与功利诉求，仅保留情绪底色与平淡克制的散文短句 |
| **Stage 3 · 意象坍缩** | 第 7 天（`7` 天） | 彻底抛弃原意，坍缩为一句毫无实用价值的残诗、抽象梦呓或自然意象（严格 `<= 20` 字） |
| **Stage 4 · 彻底蒸发** | 第 30 天（`30` 天） | 永久清空文字内容，仅在时间流中留下一块不可点击的淡墨留白印记 |

### 反执念惩罚机制
- 在阅读过往笔记时，如果试图**复制 / 剪切**文字（`copy` / `cut`），或反复点开同一篇笔记**超过 3 次**（`viewCount > 3`）：
- 系统将判定「执念过重」——立即阻断复制，播放文字模糊与墨尘颗粒消散动画，并**强制将该笔记立刻跳级风化至 Stage 3**。

### 随机闪回
- 每次打开应用时，有极低概率（`15%`）在视口左下角浮现一条处于 Stage 3 的残句余烬；
- 点击「拂去」关闭后，该笔记将立刻彻底蒸发至 Stage 4。

---

## 三、本地运行

```bash
npm install
npm run dev
```

构建生产包与运行测试：

```bash
npm run typecheck
npm run test
npm run build
```

### 桌面端运行与打包 (Electron · Windows)

桌面端版本内置 `app://lethe` 独立本地存储协议与主进程网络桥接，调用 Ollama 或各厂商 API 时**不受浏览器跨域 (CORS) 限制**：

```bash
# 本地启动桌面窗口
npm run electron:start

# 打包 Windows 绿色便携版 (.exe) 与安装程序 (Setup.exe)
npm run electron:dist
```

打包产物位于 `release/` 目录：
- `release/LetheNotes-0.1.0-portable.exe`（双击即用便携版）
- `release/LetheNotes-0.1.0-Setup.exe`（带桌面快捷方式的安装程序）

### PWA 手机 / 桌面独立安装（离线可用）

执行 `npm run build` 后，`dist/` 已内置完整的 `manifest.webmanifest`、离线缓存 Service Worker 与多尺寸宣纸印章图标：

- **本地体验 PWA**：运行 `npm run preview`，在 Chrome / Edge 地址栏点击「安装忘川笔记」即可作为无地址栏独立应用运行，断网后仍可完整打开与本地风化。
- **部署到手机主屏**：将 `dist/` 部署到任意 HTTPS 静态托管（如 Vercel、Cloudflare Pages、GitHub Pages）：
  - **iOS Safari**：打开链接 → 底部「分享」→「添加到主屏幕」
  - **Android Chrome / Edge**：打开链接 → 菜单 →「安装应用」/「添加到主屏幕」

### Android 原生安装包 (`.apk` · Capacitor)

项目已内置完整的 Capacitor Android 原生工程（`android/`，已启用 `CapacitorHttp` 原生网络免 CORS、宣纸状态栏、启动屏与印章图标）：

- **方式一：GitHub Actions 云端自动出 APK（推荐，本机零安装、不占 C 盘）**
  - 已配置 [.github/workflows/build-android-apk.yml](.github/workflows/build-android-apk.yml)。
  - 将仓库推送到 GitHub 后，在仓库的 **Actions → Build Android APK** 页面点击 `Run workflow`（或每次推送到 `main` 自动触发），约 2 分钟即可在产物区直接下载 `LetheNotes-Android-APK`（内含可直接传手机安装的 `LetheNotes-android.apk`）。
- **方式二：本机非 C 盘编译 APK**
  - 若想本地构建，可将 JDK 21、Android SDK 与 Gradle 缓存全部放到空间充裕的 `D:` 或 `E:` 盘，避免占用 C 盘：
    ```powershell
    $env:ANDROID_HOME = "E:\Android\Sdk"
    $env:GRADLE_USER_HOME = "E:\Android\gradle-cache"
    $env:JAVA_HOME = "E:\Tools\jdk-21"
    npm run cap:sync
    cd android
    .\gradlew.bat assembleDebug
    # 产物路径：android\app\build\outputs\apk\debug\app-debug.apk
    ```

---

## 四、模型接入 (BYOK) 与本地降级

点击右上角 **「设置」**，即可切换并配置 **OpenAI 兼容协议**（`/v1/chat/completions`）或 **Claude / Anthropic 协议**（`/v1/messages`，自动附带官方浏览器直连请求头）。所有请求均由浏览器直接发出，不经过任何第三方服务器。

- **未配置 API 或离线时**：应用仍可开箱即用。当未配置接口或模型请求失败/超时时，风化引擎会自动回退至内置的**本地诗意熵增降级算法**，确保四阶段风化与反执念惩罚体验完整可用。
- **内置一键预设**：
  - 本地与国际：`Ollama 本地`、`OpenAI`、`Claude (Anthropic)`
  - 国内常见厂商：`DeepSeek`、`通义千问（阿里云百炼）`、`智谱 GLM`、`Kimi（月之暗面）`、`豆包（火山方舟）`、`硅基流动`
- **一键加载并选择模型**：填写接口地址与密钥后，点击模型输入框旁的 **「加载模型」**，即可自动拉取当前接口的可用模型列表并在下拉框中直接选择（也支持随时手动输入自定义模型名或接入点 ID）。
- **接入本地 Ollama**：
  1. 在设置中点击 `Ollama 本地` 预设（默认 `http://localhost:11434/v1`），`API Key` 留空，点击「加载模型」即可自动读取本机已拉取的模型（如 `qwen2.5:7b`）。
  2. 若在浏览器端使用，由于跨域限制启动 Ollama 前请允许跨域来源（桌面端 App 无需此配置）：
     ```powershell
     $env:OLLAMA_ORIGINS="*"
     ollama serve
     ```
