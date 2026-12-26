/**
 * Antigravity 中文汉化补丁 v5.0 - 轻量级差异化动态正则与官方机翻热精校规则
 *
 * 说明：
 * 1. Antigravity v2.43.1 官方 /i18n/zh-CN.json 已原生覆盖 1,379 条占位符与 167 条 ICU 复数模板，
 *    本模块大幅减负，仅保留官方未覆盖的前端硬编码动态模板、市场货架卡片与 Swarm Board 动态文案；
 * 2. 新增 OFFICIAL_ZH_REGEX_POLISH（配合快速关键词短路），用于不重启客户端（CDP 热注入）时
 *    对屏幕上已渲染的带变量官方机翻句子即时原地精校。
 */

'use strict';

function createPatterns(helpers = {}) {
  const translateString = helpers.translateString || ((s) => s);
  const translateDuration = helpers.translateDuration || ((s) => s);

  const REGEX_TRANSLATIONS = [
    // === 1. Web 前端 main.js 未接入 chrome.i18n 的硬编码动态模板 ===
    [/^Permission:\s*(.+)$/, (_, perm) => `权限：${translateString(perm) || perm}`],
    [/^Microphone blocked\. Allow in (.+)\.$/, '麦克风已被阻止。请在 $1 中允许访问。'],
    [/^Install\s+(.+)$/, '安装 $1'],
    [/^More actions for\s+(.+)$/, '$1 的更多操作'],
    [/^Failed to update\s+(.+)$/, '更新 $1 失败'],
    [/^Pushed\s+(\d+)\s+commits?\s+to\s+(.+?)\.?$/, '已向 $2 推送 $1 个提交。'],
    [/^(\d+)\s+questions?$/i, '$1 个问题'],
    [/^\+(\d+)\s+attachments?$/i, '+$1 个附件'],
    [/^(\d+)\s+of\s+(\d+)\s+steps?\s+done$/i, '已完成 $1 / $2 步'],
    [/^Plan,\s*(\d+)\s+of\s+(\d+)\s+steps?\s+done$/i, '计划进度：已完成 $1 / $2 步'],
    [/^Show\s+(.+)\s+in sidebar$/i, '在侧边栏中显示 $1'],
    [/^Hide\s+(.+)\s+from sidebar$/i, '从侧边栏中隐藏 $1'],
    [/^(\d+)\s+days?$/i, '$1 天'],
    [/^(\d+)\s+needing your input$/i, '$1 项需要您介入'],
    [/^Help me update my remote automation\s+(.+):$/i, '帮我更新远程自动化任务 $1：'],
    [/^Reset\s+(\d+)\s+overrides?$/i, '重置 $1 项覆盖设置'],
    [/^Error while\s+(.+)$/i, (_, act) => `${translateString(act) || act} 时出错`],
    [/^Waiting for command completion \(up to (\d+) seconds?\)$/i, '正在等待命令执行完成（最多 $1 秒）'],
    [/^Compare responses from (\d+) models side-by-side to find the best result\.$/i, '并排对比 $1 个模型的回复以选出最佳结果。'],
    [/^(\d+)\s+agents?\s+(?:is|are)?\s*working quietly in the background\. Anything that needs your input will show up here\.$/i, '$1 个智能体正在后台静默运行。任何需要您介入的事项都会显示在此处。'],
    [/^·\s*\+(\d+)\s+more$/i, '· 还有 $1 项'],
    [/^Failed to save project Google3 configuration:\s*(.+)$/i, '保存项目 Google3 配置失败：$1'],
    [/^The browser blocked the download of\s+(.+)$/i, '浏览器已阻止下载 $1'],
    [/^Blocked cross-origin subframe "(.+)"$/i, '已阻止跨域子框架“$1”'],
    [/^Blocked navigation to "(.+)"$/i, '已阻止导航至“$1”'],
    [/^Blocked popup to "(.+)"$/i, '已阻止弹窗跳转至“$1”'],
    [/^Blocked external popup navigation to "(.+)"$/i, '已阻止外部弹窗导航至“$1”'],
    [/^(.+)\. Starting in local workspace\.$/i, (_, msg) => `${translateString(msg) || msg}。将在本地工作区中启动。`],
    [/^Show all\s*\((\d+)(?:\s+hidden)?\)$/i, (_, n) => `显示全部（${n}）`],
    [/^Reset\s*\((\d+)\s+cleared\)$/i, '重置（已清除 $1 项）'],
    [/^Hide non-admin\s*\((\d+)\)$/i, '隐藏非管理员（$1）'],
    [/^Give each Best of N fork a full clone of your workspace, including its local commit history\. Choosing a winner then gives your workspace that fork's state, so the commits it made are kept\. Forks take longer to create than the default CitC clone\.(.*)$/i, (_, tail) => `为每个 Best of N 分叉提供工作区的完整克隆（含本地提交历史）。选定胜出方案后，您的工作区将应用该分叉的状态并保留其提交记录。创建完整克隆比默认 CitC 克隆耗时更长。${tail || ''}`],
    [/^You have hit your weekly limit, the 5-hour limit does not currently apply\. Your weekly limit will fully refresh in\s*(.+?)\.?$/i, (_, t) => `您已达到每周限额，当前不适用 5 小时限额。每周限额将在 ${translateDuration(t)} 后完全刷新。`],
    [/^You have hit your 5-hour limit, so the weekly limit does not currently apply\. Your 5-hour limit will refresh in\s*(.+?)\.?$/i, (_, t) => `您已达到 5 小时限额，因此当前不适用每周限额。5 小时限额将在 ${translateDuration(t)} 后刷新。`],
    [/^Searched web:\s*"(.+)"$/i, '已搜索网页：“$1”'],
    [/^Message queued\.\s*(\d+)\s+messages?\s+in queue\.\s*(.*)$/i, (_, n, tail) => `消息已排队（队列中还有 ${n} 条）。${tail ? (translateString(tail) || tail) : ''}`],
    [/^Script screenshots\s*\((\d+)\)$/i, '脚本截图（$1）'],
    [/^Waiting for approval to\s+(.+)$/i, (_, act) => `正在等待批准：${translateString(act) || act}`],
    [/^(.+?)\s+couldn't save this change\. Try again\.$/i, '$1 无法保存此更改，请重试。'],
    [/^(.+?)\s+couldn't save this choice\. Choose an option below instead\.$/i, '$1 无法保存此选择，请改选下方选项。'],
    [/^Approved · Code-Review \+(\d+)$/i, '已批准 · 代码审查 +$1'],

    // === 2. PDF 查看器未国际化动态模板 ===
    [/^Page\s+(\d+)\s+failed to load$/i, '第 $1 页加载失败'],
    [/^Go to page\s+(\d+)$/i, '跳转到第 $1 页'],
    [/^Failed to load page\s+(\d+):\s*(.+)$/i, '加载第 $1 页失败：$2'],
    [/^Scroll to:\s*(.+?)\s+on page\s+(\d+)$/i, '滚动至第 $2 页：$1'],
    [/^Failed to evict annotation index for page\s+(\d+)$/i, '清理第 $1 页批注索引失败'],

    // === 3. 插件市场货架 (Shelves) 动态卡片 ===
    [/^See more in\s+(.+)$/i, (_, shelf) => `查看“${translateString(shelf) || shelf}”中的更多内容`],
    [/^See less in\s+(.+)$/i, (_, shelf) => `收起“${translateString(shelf) || shelf}”`],
    [/^Explore\s+(.+)$/i, (_, shelf) => `探索 ${translateString(shelf) || shelf}`],

    // === 4. Swarm Board 蜂群侧边栏动态文案 ===
    [/^Posted in #(.+?); click to show only #(.+)$/i, '发布于 #$1 频道；点击仅查看 #$2'],
    [/^(\d+)\s+members?$/i, '$1 位成员'],
    [/^(\d+)\s+posts?$/i, '$1 条消息'],
    [/^(\d+)\s+channels?$/i, '$1 个频道'],

    // === 5. IPC 右键菜单/通知与后端直出动态兜底 ===
    [/^Open\s+(.+)$/, (_, target) => `打开 ${translateString(target) || target}`],
    [/^Worked for\s+(.+)$/i, (_, time) => `已工作 ${translateDuration(time)}`],
    [/^Ran\s+(\d+)\s+commands?$/i, '已运行 $1 个命令'],
    [/^Explored\s+(\d+)\s+files?,\s*(\d+)\s+search(?:es)?$/i, '已探索 $1 个文件，$2 次搜索'],
    [/^Edited\s+(\d+)\s+files?\s*(\([^)]+\))?$/i, (_, n, diff) => `已编辑 ${n} 个文件${diff ? ' ' + diff : ''}`],
    [/^No\s+agents?\s+running$/i, '无智能体运行'],
    [/^(\d+)\s+agents?\s+running$/i, '$1 个智能体运行中'],
  ];

  // 针对未重启客户端（CDP 实时热注入）场景：将屏幕上已由官方渲染出的含变量机翻中文原地精校
  // 注：仅在命中中文字符 + OFFICIAL_ZH_REGEX_TRIGGER 快速前置校验时才会执行，对正常官方中文 0 开销且绝不误伤纯英文
  const OFFICIAL_ZH_REGEX_TRIGGER =
    /工作树|计算机使用|浏览器使用|子代理|允许或拒绝代理|支线提问|侧边提问|分支问题|附带问题|侧边问题|\bskills?\b|\bhooks?\b|\bFork\b|上传到 Remote|Remote 中可用|Live 对话|Orchestrator|Build [Ww]ith|变更回顾|季节性点缀|储备重置保险柜|总是直接继续|准备好进行审查|在“|”中的插件|收起“|Enterprise Gateway|Gemini platform API|Battle Mode|另一个 Hub 窗口|在 Hub 中打开|Hub 返回了/i;

  const OFFICIAL_ZH_REGEX_POLISH = [
    // 插件市场官方中文框架内嵌的英文货架/分类名动态补全
    [/^在“([A-Za-z][^”]+)”中查看更多$/, (_, shelf) => `在“${translateString(shelf) || shelf}”中查看更多`],
    [/^在“([A-Za-z][^”]+)”中显示更少$/, (_, shelf) => `收起“${translateString(shelf) || shelf}”`],
    [/^收起“([A-Za-z][^”]+)”$/, (_, shelf) => `收起“${translateString(shelf) || shelf}”`],
    [/^在“插件”中显示更少$/, '收起“插件”'],
    [/^“([A-Za-z][^”]+)”中的插件$/, (_, sec) => `“${translateString(sec) || sec}”中的插件`],

    // 企业网关 / 平台 API / 竞技模式 / 主界面 残留英文精校
    [/Enterprise Gateway/g, '企业网关（Enterprise Gateway）'],
    [/Gemini platform API/g, 'Gemini 平台 API'],
    [/Battle Mode/g, '竞技模式（Battle Mode）'],
    [/在 Hub 中打开/g, '在主界面中打开'],
    [/另一个 Hub 窗口/g, '另一个主界面窗口'],
    [/^Hub 返回了意外的响应。$/, '主界面返回了意外响应。'],
    // 电脑操控 / 浏览器操控
    [/^计算机使用无法控制\s*(.+?)。您的组织管理员已停用浏览器使用。$/, '电脑操控无法控制 $1。您的组织管理员已禁用浏览器操控。'],
    [/^计算机使用无法控制\s*(.+?)。请在“浏览器设置”中设置浏览器使用，以处理网页。$/, '电脑操控无法控制 $1。请在“浏览器设置”中配置浏览器操控以处理网页。'],
    [/^计算机使用无法控制\s*(.+?)。浏览器使用目前无法处理网页。$/, '电脑操控无法控制 $1。浏览器操控当前无法处理网页。'],
    [/计算机使用/g, '电脑操控'],
    [/浏览器使用/g, '浏览器操控'],

    // Subagent / Agent 误译为子代理/代理
    [/浏览器子代理/g, '浏览器子智能体'],
    [/打开子代理：/g, '打开子智能体：'],
    [/停止子代理/g, '停止子智能体'],
    [/^子代理$/, '子智能体'],
    [/允许或拒绝代理对特定 URL 的浏览器操作访问。/, '允许或拒绝智能体在浏览器中访问并操作特定 URL。'],
    [/允许或拒绝代理从特定站点下载浏览器文件。/, '允许或拒绝智能体通过浏览器从特定站点下载文件。'],

    // Side Question 5 种分裂译名统一
    [/支线提问|侧边提问|分支问题|附带问题|侧边问题/g, '旁路提问'],

    // Worktree 机械直译“工作树”修正
    [/已暂存的索引更改和工作树更改/g, '已暂存的索引更改和工作区更改'],
    [/以往工作树/g, '历史 Worktree'],
    [/新建工作树/g, '新建 Worktree'],
    [/新工作树/g, '新 Worktree'],
    [/未知工作树/g, '未知 Worktree'],
    [/选择工作树/g, '选择 Worktree'],
    [/创建工作树/g, '创建 Worktree'],
    [/加载工作树/g, '加载 Worktree'],
    [/Git 工作树/g, 'Git Worktree'],
    [/JJ 工作树/g, 'JJ Worktree'],
    [/工作树/g, 'Worktree'],

    // Fork / Skill / Hook / Orchestrator / Remote / Live / Build with 残留英文精校
    [/^正在为 Fork(?: 的)?对话创建 (Git )?Worktree…$/, '正在为分叉对话创建 $1Worktree…'],
    [/^在新 Git Worktree 中 Fork$/, '在新建 Git Worktree 中分叉'],
    [/^在当前文件夹中 Fork$/, '在当前文件夹中分叉'],
    [/^在新沙箱中 Fork$/, '在新建沙箱中分叉'],
    [/^Fork 自(.+)$/, '分叉自$1'],
    [/^Fork 对话(.*)$/, '分叉对话$1'],
    [/^正在创建 Fork(.*)$/, '正在创建分叉$1'],
    [/^未能 Fork 对话$/, '分叉对话失败'],
    [/^Fork 环境通知$/, '分叉环境提示'],
    [/^Fork 警告$/, '分叉警告'],
    [/\bSkills?\b/gi, '技能'],
    [/\bHooks?\b/gi, '钩子'],
    [/^Orchestrator 模型$/, '编排器模型'],
    [/^Orchestrator 设置$/, '编排器设置'],
    [/^Orchestrator 模型选择$/, '编排器模型选择'],
    [/^Orchestrator 自带规划器$/, '编排器自带规划器'],
    [/上传到 Remote/g, '上传至远程'],
    [/Remote 中可用/g, '远程可用'],
    [/打开 Live 对话记录/g, '打开实时通话记录'],
    [/^Live 对话记录$/, '实时通话记录'],
    [/^开启 Live 对话$/, '开启实时语音对话'],
    [/^结束 Live 对话$/, '结束实时语音对话'],
    [/^Live 对话进行中$/, '实时语音对话进行中'],
    [/^Live 对话(.*)$/, '实时语音对话$1'],
    [/Build [Ww]ith Google 插件/g, '使用 Google 构建插件'],
    [/Build [Ww]ith Google 目录/g, '“使用 Google 构建”目录'],
    [/Build with (.+?) 插件/g, '基于 $1 构建的插件'],
  ];

  return {
    REGEX_TRANSLATIONS,
    COMMUNITY_REGEX_PATTERNS: [],
    PARTIAL_TRANSLATIONS: [],
    OFFICIAL_ZH_REGEX_TRIGGER,
    OFFICIAL_ZH_REGEX_POLISH,
  };
}

module.exports = { createPatterns };
