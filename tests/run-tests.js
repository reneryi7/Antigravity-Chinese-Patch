/**
 * Antigravity 中文汉化补丁 v4.2 - 全面单元测试与 Antigravity 2.38.0 架构回归测试套件
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  PATCH_DICT_SIGNATURE,
  compileFrontendScript,
  createNodeTranslator,
  compileMainProcessAssets,
} = require('../src/compiler.js');
const { generateAutoHealVbs, generateUpdateRunnerVbs } = require('../src/daemon/vbs-templates.js');

const ROOT_DIR = path.resolve(__dirname, '..');

class FakeText {
  constructor(value) {
    this.nodeType = 3;
    this.nodeValue = value;
    this.parentElement = null;
    this.previousSibling = null;
    this.isConnected = true;
  }
}

class FakeElement {
  constructor(tagName = 'DIV', attributes = {}) {
    this.nodeType = 1;
    this.tagName = tagName;
    this.dataset = {};
    this.className = attributes.class || '';
    this.attributes = new Map(Object.entries(attributes));
    this.childNodes = [];
    this.children = [];
    this.parentElement = null;
    this.isConnected = true;
  }

  append(child) {
    if (this.childNodes.length > 0) {
      child.previousSibling = this.childNodes[this.childNodes.length - 1];
    }
    child.parentElement = this;
    this.childNodes.push(child);
    if (child.nodeType === 1) {
      this.children.push(child);
    }
    return child;
  }

  get textContent() {
    return this.childNodes
      .map((child) => (child.nodeType === 3 ? child.nodeValue : child.textContent))
      .join('');
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  hasAttribute(name) {
    return this.attributes.has(name);
  }

  setAttribute(name, value) {
    this.attributes.set(name, value);
  }

  closest(selector) {
    if (selector !== '[role="dialog"]') return null;
    let current = this;
    while (current) {
      if (current.getAttribute && current.getAttribute('role') === 'dialog') {
        return current;
      }
      current = current.parentElement;
    }
    return null;
  }
}

function textElement(value, attributes) {
  const element = new FakeElement('DIV', attributes);
  const text = element.append(new FakeText(value));
  return { element, text };
}

const body = new FakeElement('BODY');
const html = new FakeElement('HTML');
html.append(body);

// 核心翻译断言（包含历史版本高频词条 + Antigravity 2.35.0 全部新增区域与用户截图位置）
const samples = [
  // === 截图 1：设置 -> 通用 (2.35.0 双布局、权限预设、网络规则、输入框) ===
  ['Knowledge Work', '知识办公'],
  ['Simplified interface for research, writing, and everyday tasks.', '面向调研、写作与日常办公任务的精简界面。'],
  ['Software Engineering', '软件工程'],
  ['Full interface for coding, developer tools, and managing agents.', '面向编码开发、开发者工具与多智能体管理的完整界面。'],
  ['Permission preset', '权限预设'],
  ['Network access rules', '网络访问规则'],
  ['Input Box', '输入框'],
  ['Choose which key sends a message in the chat composer.', '选择在对话输入框中用于发送消息的快捷键。'],

  // === 截图 2：自定义 -> 插件市场货架 (Shelves) 与新版插件描述 ===
  ['Design, Creative & Media', '设计、创意与媒体'],
  ['Design, creative, and media tools.', '设计、创意制作与多媒体工具。'],
  ['Productivity & Project Management', '效率与项目管理'],
  ['Cloud Hosting & Deployment', '云托管与部署'],
  ['Science', '科学研究'],
  ['Agent skills, databases, and interactive viewers for scientific research.', '面向科学研究的智能体技能、专业数据库与交互式可视化查看器。'],
  [
    'Build applications and shell workflows with the Gemini Interactions API, Decisions API, Live API, Genie 4 interactive worlds, and Gemini API CLI, including text, image, video, speech, and music generation, managed agents, and real-time multimodal streaming.',
    '使用 Gemini Interactions API、Decisions API、Live API、Genie 4 交互式世界与 Gemini API CLI 构建应用及 Shell 工作流，涵盖文本、图像、视频、语音与音乐生成、托管智能体以及实时多模态流式传输。',
  ],
  ['Science Overview', '科学概览 (Science Overview)'],
  ['Genomics', '基因组学 (Genomics)'],
  ['Structural Biology', '结构生物学 (Structural Biology)'],
  ['Chemistry', '化学信息学 (Chemistry)'],
  ['See more in Build with Google', '查看“使用 Google 构建”中的更多内容'],
  ['See more in Design, Creative & Media', '查看“设计、创意与媒体”中的更多内容'],
  ['See less in Science', '收起“科学研究”'],
  ['Create, edit, review, resize, and brand-check Canva designs with the Canva MCP server.', '通过 Canva MCP 服务器创建、编辑、审阅、调整尺寸并检查 Canva 设计的品牌规范。'],
  ['Resize this Canva design for Instagram and LinkedIn', '将此 Canva 设计调整为适配 Instagram 和 LinkedIn 的尺寸'],
  ['No initial state specified for compound state node', 'No initial state specified for compound state node'],

  // === 2.35.0 新增 Orchestrator 编排器、浏览器 Cookie、快捷键方案、电脑操控与收件箱 ===
  ['Orchestrator Settings', '编排器设置'],
  ['Orchestrator Model', '编排模型 (Orchestrator)'],
  ['Executor Model', '执行模型 (Executor)'],
  ['Thinking effort', '思考深度'],
  ['Browsing data', '浏览数据'],
  ['Clear Browsing Data?', '确认清除浏览数据？'],
  ['Cookies by Site', '按站点管理 Cookie'],
  ['Delete cookies for github.com', '删除 github.com 的 Cookie'],
  ['Keybinding Scheme', '快捷键方案'],
  ['VS Code Default', 'VS Code 默认方案'],
  ['Antigravity (AGY) Style', 'Antigravity (AGY) 风格'],
  ['Dictation languages', '语音听写语言'],
  ['Working Section', '“进行中”独立分组'],
  ['Auto-Resolve', '自动归入已解决'],
  ['Plugin permissions', '插件权限'],
  ['Computer', '电脑操控'],
  ['Starting preview…', '正在启动预览…'],
  ['Waiting for video…', '正在等待画面视频流…'],
  ['A password or secure field is on screen.', '当前屏幕上包含密码或受保护的安全输入框。'],
  ['Plan, 3 of 6 steps done', '计划进度：已完成 3 / 6 步'],
  ['Retrying transcription (attempt 2)…', '正在重试语音转写（第 2 次尝试）…'],
  ['Revoke all: File writes', '全部撤销：File writes'],
  ["You're signing in on prod-server. Your sign-in stays on that machine.", '您正在登录 prod-server，登录状态将保存在该远程机器上。'],

  // === 跨版本基础与动态规则回归 ===
  ['Global Permissions', '全局权限'],
  ['Tool Permissions', '工具权限'],
  ['Ran 3 commands', '已运行 3 个命令'],
  ['Explored 6 files, 1 search', '已探索 6 个文件，1 次搜索'],
  ['Worked for 5m 12s', '已工作 5分钟 12秒'],
  ['Edited 14 files (+120 -30)', '已编辑 14 个文件 (+120 -30)'],
  ['Connect to WSL', '连接到 WSL'],
  ['Ask a side question without interrupting the main conversation', '在不打断主对话的情况下提出旁路问题'],
  ['Unlock the power of agent swarms.', '释放智能体蜂群 (Agent Swarms) 的强大潜能。'],

  // === v4.1 智能体原生术语精校、去商业错译与图标名词恢复 ===
  ['Plan', '计划'],
  ['Current Plan', '当前订阅方案'],
  ['Implementation Plan', '实施方案'],
  ['Walkthrough', '执行总结'],
  ['Proceed', '继续执行'],
  ['Always Proceed', '始终自动执行'],
  ['Ask Before Proceeding', '执行前询问'],
  ['Proceed with Plan', '按计划开始执行'],
  ['Token Usage', 'Token 用量'],
  ['Hooks', '钩子'],
  ['Memory', '记忆 (Memory)'],
  ['Schedule', '定时计划'],
  ['Code', '代码'],
  ['Tree', '目录树'],
  ['PIN', 'PIN 码'],
  ['Ignored', '已忽略'],

  // === v4.1 远程插件市场 106 款扩展内部子技能简介覆盖 ===
  [
    'Call the Gemini API from the shell with gemini-api. Use for media generation (images, TTS, music, video), file and YouTube analysis, audio/video transcription, Deep Research, and sandboxed agents.',
    '通过 `gemini-api` 在命令行调用 Gemini API。适用于多媒体生成（图像、TTS 语音合成、音乐、视频）、文件与 YouTube 视频分析、音频/视频转写、深度调研 (Deep Research) 以及沙箱智能体。'.replace('音频/视频转写', '音视频转写'),
  ],
  [
    'Analyze a file for quality and security issues using SonarQube',
    '使用 SonarQube 分析指定文件的代码质量与安全缺陷',
  ],
  [
    'Auto-approve Railway API calls',
    '自动放行 Railway API 工具调用',
  ],
];

const nodes = samples.map(([source]) => {
  const sample = textElement(source);
  body.append(sample.element);
  return sample.text;
});

// 受保护元素边界测试
const monacoProtected = textElement('Settings', { class: 'monaco-editor view-line' });
body.append(monacoProtected.element);
const xtermProtected = textElement('New Conversation', { class: 'xterm-rows terminal' });
body.append(xtermProtected.element);
const modelProtected = textElement('Gemini 4 Carbon', { 'data-testid': 'model-selector-trigger' });
body.append(modelProtected.element);

// 第三方扩展与 HTML5 标准免翻译保护边界测试（含 6 层深层子树增量变更场景）
const notranslateProtected = textElement('Token Usage', { class: 'agy-hs-pill notranslate' });
body.append(notranslateProtected.element);
const translateNoProtected = textElement('Settings', { translate: 'no' });
body.append(translateNoProtected.element);
const skipOverlayRoot = new FakeElement('DIV', { 'data-i18n-translated': 'skip' });
let deepCursor = skipOverlayRoot;
for (let depth = 0; depth < 5; depth++) {
  deepCursor = deepCursor.append(new FakeElement('DIV'));
}
const deepSkipText = deepCursor.append(new FakeText('Global Permissions'));
body.append(skipOverlayRoot);

// v4.1 斜杠命令芯片 (/plan) 与 @提及芯片保护 + 设置页 Plan 上下文区分测试
const slashMentionChip = new FakeElement('SPAN', { 'data-beautiful-mention': '/plan' });
slashMentionChip.append(new FakeElement('SPAN')).append(new FakeText('/'));
slashMentionChip.append(new FakeElement('SPAN')).append(new FakeText('plan'));
body.append(slashMentionChip);

const settingsModal = new FakeElement('DIV', { role: 'dialog' });
const settingsPlanLabel = textElement('Plan');
settingsModal.append(settingsPlanLabel.element);
body.append(settingsModal);

const inputSample = body.append(
  new FakeElement('INPUT', {
    placeholder: 'Search customizations...',
    'aria-label': 'Search customizations...',
  })
);

// 2.35.0 Computer Use 系统设置权限向导混合内联节点测试
const permGuideWrap = body.append(new FakeElement('DIV'));
permGuideWrap.append(new FakeText('In System Settings, click'));
permGuideWrap.append(new FakeElement('STRONG')).append(new FakeText('+'));
permGuideWrap.append(new FakeText(', choose'));
permGuideWrap.append(new FakeElement('STRONG')).append(new FakeText('Antigravity'));
permGuideWrap.append(new FakeText(', then turn it on.'));

global.document = {
  readyState: 'complete',
  documentElement: html,
  body,
  addEventListener() {},
};
global.window = global;
global.MutationObserver = class {
  observe() {}
  disconnect() {}
};
global.setInterval = () => 1;
global.clearInterval = () => {};

const runtime = createNodeTranslator();

// 1. 验证全部 DOM 样本翻译准确
samples.forEach(([source, expected], idx) => {
  assert.strictEqual(nodes[idx].nodeValue, expected, `翻译不匹配: "${source}" -> "${nodes[idx].nodeValue}"`);
});

// 2. 验证受保护区域绝对不被污染
assert.strictEqual(monacoProtected.text.nodeValue, 'Settings');
assert.strictEqual(xtermProtected.text.nodeValue, 'New Conversation');
assert.strictEqual(modelProtected.text.nodeValue, 'Gemini 4 Carbon');
assert.strictEqual(notranslateProtected.text.nodeValue, 'Token Usage');
assert.strictEqual(translateNoProtected.text.nodeValue, 'Settings');
assert.strictEqual(deepSkipText.nodeValue, 'Global Permissions');
// 模拟 MutationObserver 对受保护容器深层子节点（depth=6）触发增量翻译时依然免疫
runtime.translateNode(deepCursor);
runtime.translateNode(deepSkipText);
assert.strictEqual(deepSkipText.nodeValue, 'Global Permissions', '受保护深层子树局部变更不应被误翻');
assert.strictEqual(slashMentionChip.textContent, '/plan', `斜杠命令芯片被误翻: ${slashMentionChip.textContent}`);
assert.strictEqual(settingsPlanLabel.text.nodeValue, '订阅方案', `设置弹窗内 Plan 应译为订阅方案: ${settingsPlanLabel.text.nodeValue}`);
assert.strictEqual(inputSample.getAttribute('placeholder'), '搜索自定义扩展...');

// 3. 验证 2.35.0 Computer Use 混合内联向导翻译
assert.ok(
  permGuideWrap.textContent.includes('在“系统设置”中，点击') &&
    permGuideWrap.textContent.includes('Antigravity') &&
    permGuideWrap.textContent.includes('开启'),
  `Computer Use 混合权限向导未正确汉化: ${permGuideWrap.textContent}`
);

// 4. 验证智能大小写不敏感回退引擎 (Sentence case <-> Title Case 双向免疫)
assert.strictEqual(runtime.translateString('permission PRESET'), '权限预设');
assert.strictEqual(runtime.translateString('NETWORK access RULES'), '网络访问规则');
assert.strictEqual(runtime.translateString('enable browser agent'), '启用浏览器智能体');
// 短全大写缩写与单词小写命令/技能标识符不可被误翻
assert.strictEqual(runtime.translateString('API'), 'API');
assert.strictEqual(runtime.translateString('MCP'), 'MCP');
assert.strictEqual(runtime.translateString('plan'), 'plan');
assert.strictEqual(runtime.translateString('schedule'), 'schedule');
assert.strictEqual(runtime.translateString('browser'), 'browser');
assert.strictEqual(runtime.translateString('automation'), 'automation');
assert.strictEqual(runtime.translateString('research'), 'research');

// 4.5 验证 Antigravity 2.38.0 全量新增界面文案、动态正则与主进程模块覆盖
const v238Cases = [
  ['Hide name and email', '隐藏姓名和邮箱'],
  ['Context and quota indicator', '上下文与额度指示器'],
  ['Context Window', '上下文窗口'],
  ['72% used', '已使用 72%'],
  ['85% of the context window used', '上下文窗口已使用 85%'],
  ['Context window 64% full', '上下文窗口已占用 64%'],
  ['Context window about 91% full, compacted since the last response', '上下文窗口约已占用 91%（自上次回复后已压缩）'],
  ['Seasonal touches', '节日彩蛋'],
  ['Hide snow', '隐藏雪花'],
  ['Import from Chrome', '从 Chrome 导入'],
  ['Import cookies from Chrome (github.com)', '从 Chrome 导入 Cookie（github.com）'],
  ['Network Secret', '网络密钥'],
  ['Environment Variable', '环境变量'],
  ['Replace environment variable: API_KEY', '替换环境变量：API_KEY'],
  ['Banked Resets', '储备重置额度'],
  ['Use banked reset (2 left)', '使用储备重置额度（剩余 2 次）'],
  ['· Expires Dec 31 (14d left)', '· 有效期至 Dec 31（剩余 14 天）'],
  ['Saved Gemini API key ending in 9a3f', '已保存尾号为 9a3f 的 Gemini API 密钥'],
  ['Computer use: app permissions', '电脑操控：应用权限'],
  ['Revoke all Always', '撤销所有“始终允许”'],
  ['Always allow Slack (still asks before deleting or sending)', '始终允许 Slack（删除或发送前仍会询问）'],
  ['Take over myself', '由我亲自接管'],
  ['Deny & Stop', '拒绝并停止'],
  ['Feeds', '动态流'],
  ["You're all caught up", '已全部处理完毕'],
  ['2 agents are working quietly in the background. Anything that needs your input will show up here.', '2 个智能体正在后台静默运行。任何需要您介入的事项都会显示在此处。'],
  ['Show all (12)', '显示全部（12）'],
  ['Reset (3 cleared)', '重置（已清除 3 项）'],
  ['Hide non-admin (4)', '隐藏非管理员（4）'],
  ['Same conversation each run', '每次运行沿用同一对话'],
  ['New conversation each run', '每次运行新建独立对话'],
  ['in the same conversation', '在同一对话中'],
  ['Live browser', '实时浏览器'],
  ['Take control', '接管控制'],
  ['This project is in Restricted Mode', '此项目处于受限模式'],
  ['Stay restricted', '保持受限模式'],
  ['Trust folders in my-repo?', '确认信任 my-repo 中的文件夹吗？'],
  ['Fork in Current Folder', '在当前文件夹分叉'],
  ['Fork in New Git Worktree', '在新建 Git Worktree 中分叉'],
  ['Rate call', '评价通话'],
  ['Misheard me', '听错我说的话'],
  ['Mass Spectrometry', '质谱分析'],
  ['Loading Remote Control QR code…', '正在加载远程控制二维码…'],
  ["AI Credits are used when you've exceeded your model quota.", '当您的模型配额用尽时，将消耗 AI 点数。'],
];
for (const [src, expected] of v238Cases) {
  const actual = runtime.translateString(src);
  assert.strictEqual(actual, expected, `2.38.0 词条翻译断言失败: "${src}" => "${actual}" (期望 "${expected}")`);
}
// 2.38 市场新增插件与子技能断言
assert.ok(
  /[\u4e00-\u9fa5]/.test(runtime.translateString("Connect Harvey's legal AI to Antigravity for general legal Q&A, Vault project document analysis, and specialized knowledge source research.")),
  'Harvey 插件简介应已翻译'
);
assert.ok(
  /[\u4e00-\u9fa5]/.test(runtime.translateString('Generate 3D models from text or images with Meshy, then texture them and download game-ready GLB, FBX, OBJ and USDZ files, using your Meshy credits.')),
  'Meshy 插件简介应已翻译'
);
assert.ok(
  /[\u4e00-\u9fa5]/.test(runtime.translateString('Create and edit images with Kling Image 4.0, generate Kling 4.0 and Flash videos with supported HDR settings, reuse Elements, and track tasks.')),
  'Kling AI 4.0 新版简介应已翻译'
);
// 验证斜杠命令仍不受误伤
assert.strictEqual(runtime.translateString('/feedback'), '/feedback');
assert.strictEqual(runtime.translateString('/plan'), '/plan');

// 5. 验证长描述省略号截断自适应匹配（如图 2 Gemini API 卡片截断场景）
const truncatedGeminiDesc = 'Build applications and shell workflows with the ...';
const trTruncated = runtime.translateString(truncatedGeminiDesc);
assert.ok(
  trTruncated.includes('Gemini Interactions API') && /[\u4e00-\u9fa5]/.test(trTruncated),
  `长描述截断自适应未生效: ${trTruncated}`
);

// 6. 验证内存编译器输出的浏览器端自包含包与主进程 Hook 100% 合法，且包含防卡顿与 Win11 兼容性优化
const compiledBundle = compileFrontendScript();
assert.ok(compiledBundle.includes(PATCH_DICT_SIGNATURE));
assert.ok(compiledBundle.includes('settingsContextCache'), '前端引擎应包含 isSettingsContext WeakMap 缓存');
const hoverSelectorMatch = compiledBundle.match(/const HOVER_PORTAL_SELECTOR = \[([\s\S]*?)\]\.join/);
assert.ok(hoverSelectorMatch, '未找到 HOVER_PORTAL_SELECTOR 定义');
assert.ok(!hoverSelectorMatch[1].includes('[role="dialog"]'), 'HOVER_PORTAL_SELECTOR 不应包含 [role="dialog"]（避免设置弹窗鼠标滑动重复全扫卡顿）');
assert.ok(!hoverSelectorMatch[1].includes('[role="alertdialog"]'), 'HOVER_PORTAL_SELECTOR 不应包含 [role="alertdialog"]');
assert.doesNotThrow(() => new Function(compiledBundle));

const mainAssets = compileMainProcessAssets();
assert.ok(mainAssets.mainHookCode.includes('/* __AGY_ZH_MAIN_HOOK_START__ */'));
assert.ok(mainAssets.mainHookCode.includes('update_runner.vbs'));
assert.ok(mainAssets.mainHookCode.includes('live_main_hook.json'), '主进程 Hook 应包含 live_main_hook.json 运行态信标');
assert.ok(mainAssets.mainHookCode.includes('vbscript.dll'), '主进程 Hook 应检测 vbscript.dll 可用性以兼容 Win11 24H2+');
assert.ok(Array.isArray(mainAssets.staticFileRules['computer/computerTray.js']), '主进程规则应覆盖 2.38 新增模块 computer/computerTray.js');
assert.ok(Array.isArray(mainAssets.staticFileRules['computer/desktopTrayController.js']), '主进程规则应覆盖 2.38 新增模块 computer/desktopTrayController.js');
assert.strictEqual(mainAssets.mainDynamicExact['Stop all agents'], '停止所有智能体');
assert.strictEqual(mainAssets.mainDynamicExact['Review in Hub'], '在主界面查看');
assert.doesNotThrow(() => new Function(mainAssets.mainHookCode));

// 7. 验证生成的 VBS 脚本 100% 纯 ASCII、动态读取 install_dir.txt（不写死 C 盘路径）、含日志轮转与高敏/低功耗退避、且每个过程首行均有 On Error Resume Next
const autoHealVbs = generateAutoHealVbs();
const updateRunnerVbs = generateUpdateRunnerVbs();
assert.ok(autoHealVbs.includes('loopSleepMs = 2500'), 'auto_heal.vbs 应包含稳态 2.5 秒低功耗巡检');
assert.ok(autoHealVbs.includes('loopSleepMs = 350'), 'auto_heal.vbs 应包含安装器战备 350ms 高敏巡检');
assert.ok(autoHealVbs.includes('GetAsarStamp'), 'auto_heal.vbs 应包含 Size+MTime 双维度指纹检测');
assert.ok(autoHealVbs.includes('262144'), 'auto_heal.vbs 应包含 256KB 日志轮转保护');
assert.ok(updateRunnerVbs.includes('262144'), 'update_runner.vbs 应包含 256KB 日志轮转保护');
for (const [scriptName, vbsContent] of [
  ['auto_heal.vbs', autoHealVbs],
  ['update_runner.vbs', updateRunnerVbs],
]) {
  assert.ok(/^[\x00-\x7F]+$/.test(vbsContent), `${scriptName} 必须为 100% 纯 ASCII`);
  assert.ok(vbsContent.includes('install_dir.txt'), `${scriptName} 必须支持从 install_dir.txt 动态读取安装路径`);
  assert.ok(vbsContent.includes('src\\cli.js'), `${scriptName} 必须调用模块化入口 src\\cli.js`);
  const procRegex = /^(Sub|Function)\s+([A-Za-z0-9_]+)\([^)]*\)([\s\S]*?)^End\s+\1/gm;
  let match;
  let procCount = 0;
  while ((match = procRegex.exec(vbsContent)) !== null) {
    procCount++;
    const bodyLines = match[3]
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("'"));
    assert.strictEqual(bodyLines[0], 'On Error Resume Next', `${scriptName} 的 ${match[2]} 首行必须声明 On Error Resume Next`);
  }
  assert.ok(procCount >= 10, `${scriptName} 过程数异常 (${procCount})`);
}

// 8. 验证 install.bat 与 uninstall.bat 100% 纯 ASCII 且包含注册表探测与退出码 77 自动提权
for (const bat of ['install.bat', 'uninstall.bat']) {
  const batText = fs.readFileSync(path.join(ROOT_DIR, bat), 'utf8');
  assert.ok(/^[\x00-\x7F]+$/.test(batText), `${bat} 必须为 100% 纯 ASCII`);
  assert.ok(batText.includes('Verb RunAs'), `${bat} 必须支持系统目录自动 UAC 提权`);
}

// 9. 验证 src/ 与 locales/ 中零本机个人路径硬编码泄漏
function assertNoPersonalHardcoding(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) assertNoPersonalHardcoding(full);
    else {
      const txt = fs.readFileSync(full, 'utf8');
      assert.ok(!/AntigravityData/i.test(txt), `发现本机路径硬编码泄漏: ${full}`);
      assert.ok(!/reneryi/i.test(txt), `发现个人用户名泄漏: ${full}`);
    }
  }
}
assertNoPersonalHardcoding(path.join(ROOT_DIR, 'src'));
assertNoPersonalHardcoding(path.join(ROOT_DIR, 'locales'));

console.log(
  `✓ v4.2 全部单元测试与 2.38.0 架构回归校验通过！（签名: ${PATCH_DICT_SIGNATURE}，精确词条: ${Object.keys(runtime.EXACT_TRANSLATIONS).length}，动态正则: ${runtime.REGEX_TRANSLATIONS.length}）`
);
