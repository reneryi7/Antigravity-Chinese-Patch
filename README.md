# Antigravity 中文汉化补丁 (v5.0.1)

![Version](https://img.shields.io/badge/版本-v5.0.1-blue)
![Antigravity](https://img.shields.io/badge/适配版本-Antigravity%202.43.1%2B-brightgreen)
![Platform](https://img.shields.io/badge/平台-Windows%2010%2F11-0078D6)
![Dependencies](https://img.shields.io/badge/外部依赖-0%20Dependencies-success)
![Architecture](https://img.shields.io/badge/架构-官方中文伴生补全%20%2B%20304%20条源头精校-orange)

面向 [Google Antigravity](https://antigravity.google/) 桌面客户端打造的**官方中文伴生补全与精校补丁**（模块化、零外部依赖、全自动路径探测、支持零重启热生效与更新自愈）。

自 **Antigravity v2.43.x** 起，官方已为 Web 前端核心界面引入原生多语言（`/i18n/zh-CN.json`，共 7,577 条）。然而经过全软件 5 大文本源及线上全部 176 款插件压缩包深度排查，官方中文在 **Electron 原生主进程（0% 覆盖）、176 款线上插件市场与 1,277 条子技能（<1% 覆盖）、后端 Mendel 货架与引导卡片（8% 覆盖）、前端未国际化硬编码 UI 与 Swarm 蜂群面板** 中仍存在大面积英文盲区，同时官方中文包内存在 **304 条明显漏翻与机翻/术语分裂条目**。

因此，**v5.0.x 彻底完成战略减负与架构转型**：不再背负全量英文词库（核心精确词条减负 **62%**，动态正则瘦身 **90%+**），专注做好两件事——**填补官方未覆盖的 4 大盲区（含全量 176 款线上插件与内部子技能）** + **在源头零闪烁精校官方中文的漏翻与机翻重灾区**！

---

## ✨ v5.0.1 核心升级亮点

1. **双层源头拦截：零闪烁精校官方中文 304 条漏翻与机翻重灾区**
   - **主世界 `fetch('/i18n/zh-CN.json')` 0ms 源头覆盖**：在页面加载前于主世界拦截官方中文语言包并按消息 ID 精准覆写（附带防 ID 漂移兜底），零闪烁、零 DOM 遍历开销，**100% 兼容带 `$PLACEHOLDER$` 与 ICU `{COUNT, plural, ...}` 复数语法的动态模板**；
   - **CDP 不重启热替换与安全边界防护**：官方机翻动态正则严格限定仅作用于已含中文的文本（彻底杜绝误伤纯英文句），并补齐官方中文框架内嵌英文货架名（如 `在“Developer Tools”中查看更多` → `在“开发者工具”中查看更多`）；
   - **典型官方漏翻与机翻治理清单**：
     - **37 条官方纯英文漏翻补全**：`Skill` / `Hook` / `Fork` / `Default Plugins` / `Verification required` / `Loading PDF viewer` / `Unable to load PDF viewer.` / `Code search is only available for local workspaces.` / `{COUNT, plural, =1 {1 result} other {# results}}` / 节日重置赠礼等；
     - **电脑/浏览器操控机翻重写**：修正“计算机使用无法控制网页浏览器，请设置浏览器使用”→ **“电脑操控” / “浏览器操控”**；
     - **术语分裂全面统一**：修正 `Side Question` 分裂成“支线提问 / 侧边提问 / 分支问题 / 附带问题 / 侧边问题” 5 种译名 → 统一为 **`旁路提问`**；修正 9 处漏网 `子代理/代理` → **`子智能体 / 智能体`**；修正 44 处生硬 `工作树` → **`Worktree`**；修正残留 `Skill` / `Hook` / `Fork` / `Orchestrator` / `Remote` / `Live 对话` / `Build With Google` / `Enterprise Gateway` / `Gemini platform API` / `Battle Mode` / `Hub`；
     - **生硬直译润色**：`Always Proceed`（“总是直接继续” → **`始终自动执行`**）、`Seasonal touches`（“季节性点缀” → **`节日彩蛋`**）、`Ready to review`（“准备好进行审查” → **`待审阅`**）、`Banked resets vault`（“储备重置保险柜” → **`储备重置额度库`**）、`Walkthrough`（“变更回顾” → **`执行总结`**）、`Provisioning`（“正在预配” → **`正在初始化环境`**）、`Stalled`（“已卡住” → **`已停滞`**）。
2. **全量补齐官方未覆盖的 4 大英文盲区（含全量 176 款线上插件）**
   - **Electron 原生主进程 (`app.asar`，官方 0% 覆盖)**：全面适配 v2.43.1 全部 209 个主进程模块（顶部菜单、系统托盘、`computerTray` / `desktopTrayController`、原生退出/SSH/WSL/通行密钥/剪贴板弹窗、以及全新 `ideInstall/wizardHtml.js` 安装向导页面），必需规则 **0 失配**；
   - **全部 176 款线上插件市场与 1,277 条子技能（官方 <1% 覆盖）**：直连核查 `gstatic.com` 最新官方（39 款）+ 合作伙伴（137 款）插件目录及全部 176 个 `.zip` 压缩包，100% 补齐最新上线扩展（`Boost`、`Bigdata.com`、`Bright Data`、`Datasite`、`DeepJudge`、`Clarivate IPOne`、`Juro 合同管理`、`Laurel`、`LegalZoom`、`Lloyd`、`Perplexity API`、更新后的 `GitHub`/`Gemini API`/`Sentry`/`Stitch`）以及全部内部子技能/子智能体/护栏规则与 Unity 37 项技能描述；引擎同时新增弯引号/长破折号归一化回退，杜绝标点差异漏匹；
   - **后端 Mendel 动态配置与内置技能**：100% 覆盖 6 大引导角色卡片与全部示例提示词、市场货架分类 (`Shelves`)、以及 2.43.1 新增的内置技能；
   - **Web 前端未国际化硬编码 UI 与内置 Swarm Board 面板**：精准覆盖 `main.js` 中未接入 `chrome.i18n` 的设置项、限额提示、网页搜索/排队状态、PDF 查看器、错误提示、图标选择器以及内置蜂群侧边栏 (`swarm_board`) 全套界面。
3. **大幅减负瘦身，零卡顿、零依赖、更新自愈**
   - 剔除原全量词库中已被官方良好覆盖或已废弃的冗余英文词条，核心精准聚焦差异补全与精校；
   - 保留零外部依赖内存编译器、五级路径探测、UAC 自动提权、四通道零重启热生效与更新自愈守护。

---

## 🚀 快速开始（建议配合官方简体中文使用）

1. **开启官方简体中文**（推荐）：在 Antigravity 客户端中打开 **设置 (`Ctrl + ,`) → 外观 (Appearance) → 语言 (Language)**，选择 **简体中文**。
2. **下载并解压本补丁**：前往 **[Releases 页面](../../releases/latest)** 下载 `Antigravity-Chinese-Patch-v5.0.1.zip` 并完整解压到任意目录。
3. **双击运行 `install.bat`**：
   - 当前已打开的窗口会通过 CDP 实时补全未覆盖英文并原地精校官方机翻；
   - 重启一次客户端后，主世界 `/i18n/zh-CN.json` 源头精校拦截与 Electron 原生菜单/托盘汉化将 100% 零闪烁生效。

### 🧹 如何卸载（恢复官方原版）
双击运行 **`uninstall.bat`**，自动移除后台自愈服务并将客户端无损恢复为官方原包，重启生效。

---

## 📂 项目工程结构（v5.0 减负架构）

```text
Antigravity-Chinese-Patch/
├── locales/zh-CN/               # 差异化瘦身词库 + 官方源头精校表
│   ├── official-overrides.json  # 官方 /i18n/zh-CN.json 304 条漏翻与机翻源头精校表（含占位符校验）
│   ├── frontend-gaps.json       # 前端未国际化硬编码 UI、Swarm Board 面板与后端斜杠/IPC 补漏
│   ├── marketplace.json         # 176 款线上市场货架分类 (Shelves)、扩展简介与推荐提示词
│   ├── marketplace-skills.json  # 176 款市场扩展与本地生态 1,277 条子技能、子智能体与护栏规则简介
│   ├── skills-agents.json       # 内置技能、后端 Mendel 6 大引导角色卡片与示例提示词
│   ├── settings-context.json    # 极简设置短词上下文消歧映射
│   ├── patterns.js              # 精简动态正则（仅覆盖未国际化模板、货架卡片与 CDP 热精校）
│   └── main-process.js          # Electron 主进程 dist/*.js 静态替换与原生菜单/托盘/弹窗词表
├── src/                         # 核心源码（100% Node.js 标准库，零外部依赖）
│   ├── cli.js                   # 统一命令行调度入口 (install / uninstall / status / daemon)
│   ├── compiler.js              # 内存级编译器（主世界 fetch 拦截器 + 轻量前端载荷 + 主进程钩子）
│   ├── core/                    # 五级路径探测 (detector)、纯内存 ASAR 引擎、CDP 热注入与补丁编排
│   ├── daemon/                  # 动态路径 VBS 守护生成、更新代理与软链接被动保护
│   └── runtime/                 # 渲染进程 DOM 补漏/热精校运行时与主进程/Preload 钩子
├── tools/                       # 开发者维护与构建工具
│   ├── extract-all.js           # 五源合一差异审计器（实时拉取官方 zh-CN.json 与全软件对比）
│   ├── lint-locales.js          # 词库去重、官方精校占位符 100% 一致性门禁与纯 ASCII 校验
│   └── build-release.js         # 最小化纯净 Release 打包与隐私门禁校验工具
├── tests/
│   └── run-tests.js             # 单元测试、主世界 fetch 拦截测试与 2.43.1 架构回归测试套件
├── install.bat                  # Windows 一键双击安装入口
└── uninstall.bat                # Windows 一键双击卸载入口
```

---

## 🛠️ 开发者命令

```powershell
# 查看客户端版本、汉化状态与守护进程体检报告
node src/cli.js status

# 运行词库占位符门禁静态检查与全部自动化回归测试
npm test

# 运行五源合一官方中文差异与覆盖率审计（客户端升级新版本后排查新漏翻/新机翻）
npm run audit

# 纯内存模拟打补丁校验（不修改任何磁盘文件）
npm run dry-run

# 打包纯净的 GitHub Release 发布压缩包（输出至 dist-release/）
npm run build
```

---

## 📄 开源协议与免责声明

本项目基于 [MIT License](LICENSE) 开源，仅供个人学习与客户端本地化研究交流使用，并非 Google 官方出品。`Google Antigravity` 品牌名称及相关客户端软件归 Google LLC 所有。
