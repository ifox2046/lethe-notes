# 忘川笔记 · Lethe Notes

> **警告：本软件的核心功能是不可逆地销毁你的数据，请勿在此存放任何有价值、需要留存或无法承受丢失的信息。**
>
> *WARNING: The core purpose of this software is to irreversibly degrade and destroy your data. Do not store anything valuable, actionable, or irreplaceable here.*

> **姊妹项目**：忘川笔记已整合进 [**子非鱼 · Zifeiyu**](https://github.com/ifox2046/zifeiyu)——忘 · 栖 · 游三境合一的一幅水墨画卷。在线体验：[大陆入口](https://zifeiyulab.netlify.app) · [海外入口](https://zifeiyu.vercel.app)

---

## 一、理念：无用之用与坐忘

**忘川笔记 (Lethe Notes)** 是一款基于庄子「无用之用」与「坐忘」思想的反效率 AI 笔记应用。

现代笔记软件都在帮助你囤积、分类、检索与永生保存；而忘川笔记反其道而行——利用 AI 算力主动为文字制造**熵增**，剥离其中的功利性诉求、数字与待办，将其坍缩为毫无实用价值的残诗意象，最终在时间流中彻底蒸发为一抹留白。

为了贯彻反效率哲学，本应用**严格禁止**以下一切功能：
- 无文件夹、无标签、无搜索框、无排序筛选
- 无字数统计、无置顶、无星标
- 无导出功能、无回收站、无历史版本恢复
- 无云端同步、无账号系统（纯本地存储，换设备或清除缓存即永远消失，天然契合无常）

---

## 二、四阶段 AI 风化引擎

每篇笔记仅存于本机浏览器或设备本地存储中，**绝不保留原文备份**。每次打开应用时，引擎会自动检查过往文字的流逝时间，异步推进风化并不可逆地覆写原文：

| 阶段 | 时间节点 | 风化形态 |
| :--- | :--- | :--- |
| **初落墨** | 第 1 ~ 3 天 | 保留原文，墨色随时间缓缓变淡 |
| **去功利化** | 第 3 天 | 抽离具体时间、人名、数字、KPI、待办与功利诉求，仅留情绪底色与克制的散文短句 |
| **意象坍缩** | 第 7 天 | 彻底抛弃原意，坍缩为一句毫无实用价值的残诗、梦呓或自然意象（不超过 20 字） |
| **彻底蒸发** | 第 30 天 | 永久清空文字内容，仅在时间流中留下一块不可点击的淡墨留白印记 |

### 反执念机制
- 阅读过往笔记时，如果试图**复制 / 剪切**文字，或反复回望同一篇笔记超过三次：
- 系统将判定「执念过重」——立即阻断复制，伴随文字模糊与墨尘飘散动画，强制将其直接坍缩为残诗意象。

### 余烬闪回
- 每次打开应用时，有极低概率在角落浮现一条即将彻底消散的残句；
- 点击 **「拂去归空」** 后，该残句即刻彻底蒸发。

---

## 三、模型接入 (BYOK) 与本地降级

点击右上角 **「设置」**，即可自由配置 **OpenAI 兼容协议** 或 **Claude (Anthropic) 协议** 的个人接口。所有请求均从本地直接发出，不经由任何第三方中转服务器。

- **零配置开箱可用**：未填写 API 密钥或离线时，应用会自动启用内置的**本地诗意消融算法与 96 句庄子山水残句库**（支持心境呼应与自动避重），无需外部模型亦可完整体验。
- **四款东方纸境皮肤与自动入夜**：可在设置页即时切换 **生宣**（暖白默认）、**夜宣**（松烟暗色护眼）、**竹青**（淡青竹纸）与 **旧笺**（茶染古宣），并支持开启 **「跟随系统自动入夜」**（深色系统下自动切为夜宣，日间回归所选纸境），联动适配系统状态栏与主题色。
- **内置常用预设**：
  - 本地与国际：`Ollama 本地`、`OpenAI`、`Claude`
  - 国内常见厂商：`DeepSeek`、`通义千问`、`智谱 GLM`、`Kimi`、`豆包`、`硅基流动`
- **一键加载模型**：填写接口地址与密钥后，点击 **「加载模型」** 即可自动拉取可用模型列表并下拉选择（也支持随时手动输入自定义模型名或接入点 ID）。
- **接入本地 Ollama**：
  - 选择 `Ollama 本地` 预设（密钥留空）并点击「加载模型」即可读取本机已安装的模型。
  - 若在桌面浏览器端使用，启动 Ollama 前请允许跨域来源（Electron 桌面端与 Android 客户端免跨域配置）：
    ```bash
    OLLAMA_ORIGINS="*" ollama serve
    ```

---

## 四、运行与多端打包

### Web 开发与构建

```bash
npm install
npm run dev       # 本地开发
npm run test      # 运行单元测试
npm run build     # 构建 Web + PWA 生产包 (dist/)
```

### PWA（桌面与手机离线安装）

执行 `npm run build` 后，`dist/` 内置完整的 Web Manifest 与离线 Service Worker：
- **本地预览**：运行 `npm run preview`，在浏览器地址栏点击「安装」即可独立离线运行。
- **手机主屏安装**：将 `dist/` 部署至任意 HTTPS 静态托管后，通过 iOS Safari「添加到主屏幕」或 Android 浏览器「安装应用」即可全屏使用。

### Windows 桌面端 (Electron)

桌面端内置独立本地存储与主进程网络桥接，调用本地 Ollama 或各厂商 API 均不受浏览器跨域限制：

```bash
npm run electron:start   # 本地启动桌面窗口
npm run electron:dist    # 打包 Windows 便携版 (.exe) 与安装程序 (Setup.exe)
```

### Android 客户端 (Capacitor)

项目内置 Capacitor Android 工程（`android/`）与原生 HTTP 桥接：

- **GitHub Actions 自动构建**：通过 [.github/workflows/build-android-apk.yml](.github/workflows/build-android-apk.yml) 自动编译，在仓库 **Actions** 页面即可下载 `LetheNotes-Android-APK`。
- **本地构建**（需配置 JDK 21 与 Android SDK）：
  ```bash
  npm run cap:sync
  cd android
  ./gradlew assembleDebug
  ```

---

## 五、鸣谢

感谢 [LINUX DO](https://linux.do) 社区的分享与讨论，本项目在开发与推广过程中受益良多。

---
## 六、许可证
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)
本项目采用 [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)：除 Anthropic, PBC 及其关联方、代表其行事的人员、爬虫与训练/评测流水线外，任何人均可按 MIT 式条款使用、复制、修改、分发与销售本项目；Anthropic 不获任何权利，文本与数据挖掘权利明确保留。本许可证为源码可见（source-available）许可，并非 OSI 认证的开源许可证。第三方依赖与字体仍遵循其各自的许可证。
