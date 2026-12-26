/**
 * Antigravity 中文汉化补丁 v5.0 - 官方中文伴生补全、源头精校与 2.43.1 架构回归测试套件
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {
  PATCH_DICT_SIGNATURE,
  compileMainWorldFetchHook,
  compileFrontendScript,
  createNodeTranslator,
  compileMainProcessAssets,
  loadLocaleData,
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

// 核心差异化翻译与官方机翻热精校断言
const samples = [
  // === 1. 官方 zh-CN.json 漏翻与机翻热精校（DOM O(1) 静态 + 动态正则） ===
  ['Skill', '技能'],
  ['Hook', '钩子'],
  ['Fork', '分叉'],
  ['Default Plugins', '默认插件'],
  ['Verification required', '需要验证'],
  ['Loading PDF viewer', '正在加载 PDF 查看器'],
  ['Unable to load PDF viewer.', '无法加载 PDF 查看器。'],
  ['计算机使用', '电脑操控'],
  ['浏览器使用', '浏览器操控'],
  ['计算机使用无法控制 Chrome。请在“浏览器设置”中设置浏览器使用，以处理网页。', '电脑操控无法控制 Chrome。请在“浏览器设置”中配置浏览器操控以处理网页。'],
  ['工作树', 'Worktree'],
  ['以往工作树', '历史 Worktree'],
  ['新建工作树', '新建 Worktree'],
  ['在新 Git 工作树中 Fork', '在新建 Git Worktree 中分叉'],
  ['支线提问', '旁路提问'],
  ['侧边提问', '旁路提问'],
  ['分支问题', '旁路提问'],
  ['删除分支问题：测试标题', '删除旁路提问：测试标题'],
  ['子代理', '子智能体'],
  ['停止子代理', '停止子智能体'],
  ['打开子代理：浏览器（测试）', '打开子智能体：浏览器（测试）'],
  ['季节性点缀', '节日彩蛋'],
  ['总是直接继续', '始终自动执行'],
  ['准备好进行审查', '待审阅'],
  ['储备重置保险柜', '储备重置额度库'],
  ['审查计划和变更回顾', '审阅实施方案与执行总结'],
  ['Live 对话记录', '实时通话记录'],
  ['开启 Live 对话', '开启实时语音对话'],
  ['上传到 Remote', '上传至远程'],
  ['Orchestrator 设置', '编排器设置'],
  ['Build With Google 插件', '使用 Google 构建插件'],
  ['在“Developer Tools”中查看更多', '在“开发者工具”中查看更多'],
  ['在“Science”中显示更少', '收起“科学研究”'],
  ['“Design, Creative & Media”中的插件', '“设计、创意与媒体”中的插件'],
  ['在“插件”中显示更少', '收起“插件”'],
  ['Gemini platform API', 'Gemini 平台 API'],
  ['由 Enterprise Gateway 管理', '由企业网关（Enterprise Gateway）管理'],
  ['在 Hub 中打开', '在主界面中打开'],

  // === 2. Web 前端 main.js 未接入 chrome.i18n 的硬编码英文 UI ===
  ['Enable terminal sandbox', '启用终端沙箱'],
  ['Run terminal commands with sandbox restrictions.', '在沙箱限制下运行终端命令。'],
  ['Enable browser agent', '启用浏览器智能体'],
  ['Enable Remote Control', '启用远程控制'],
  ['Manage your conversations from the companion website.', '通过配套网页端管理您的对话。'],
  ['Files and resources in cloud workspaces', '云端工作区中的文件与资源'],
  ['Before you get started', '开始使用之前'],
  ['Customize your setup', '自定义您的配置'],
  ['Know the security risks', '了解安全风险'],
  ['Verify agent actions', '核验智能体操作'],
  ['New Personal Agent', '新建个人智能体'],
  ['New Team Agent', '新建团队智能体'],
  ['Create Coordinator', '创建协调器'],
  ['Archive Workspace', '归档工作区'],
  ['Fork conversation in this folder', '在此文件夹中分叉对话'],
  ['Something went wrong!', '出了点问题！'],
  ['Download PDF', '下载 PDF'],
  ['Administrator access (UAC)', '管理员权限（UAC）'],
  ['Sensitive action confirmation', '敏感操作确认'],
  ['Permission: File writes', '权限：File writes'],
  ['3 of 6 steps done', '已完成 3 / 6 步'],
  ['Plan, 3 of 6 steps done', '计划进度：已完成 3 / 6 步'],
  ['Pushed 2 commits to main.', '已向 main 推送 2 个提交。'],
  ['Waiting for command completion (up to 30 seconds)', '正在等待命令执行完成（最多 30 秒）'],
  ['Page 4 failed to load', '第 4 页加载失败'],
  ['Go to page 7', '跳转到第 7 页'],
  ['Cmd+click to open', 'Cmd+点击打开'],
  ['Ctrl+click to open', 'Ctrl+点击打开'],
  ['Search in document...', '在文档中搜索...'],
  ['You have exhausted your quota on this model.', '您在此模型上的配额已耗尽。'],
  ['Searched web: "antigravity plugins"', '已搜索网页：“antigravity plugins”'],
  ['Message queued. 2 messages in queue. Sends after agent finishes working.', '消息已排队（队列中还有 2 条）。将在智能体完成当前工作后发送。'],
  ['You have hit your weekly limit, the 5-hour limit does not currently apply. Your weekly limit will fully refresh in 2 days.', '您已达到每周限额，当前不适用 5 小时限额。每周限额将在 2天 后完全刷新。'],
  ['Script screenshots (3)', '脚本截图（3）'],

  // === 3. 内置 Swarm Board 蜂群侧边栏（官方 0% 覆盖） ===
  ["Looking for this conversation's swarm…", '正在查找当前对话的蜂群 (Swarm)…'],
  ['No swarm in this conversation', '当前对话中暂无蜂群'],
  ['Open coordinator chat', '打开协调器对话'],
  ['Export GIF', '导出 GIF'],
  ['Hide inactive', '隐藏未活跃成员'],
  ['Expand @all', '展开 @all'],
  ['Even pacing', '匀速回放'],
  ['Real-time gaps', '按真实时间间隔'],
  ['Posted in #frontend; click to show only #frontend', '发布于 #frontend 频道；点击仅查看 #frontend'],

  // === 4. 后端 Mendel 货架 Shelves、引导角色与 163 款插件市场（官方 <1% 覆盖） ===
  ['Design, Creative & Media', '设计、创意与媒体'],
  ['Design, creative, and media tools.', '设计、创意制作与多媒体工具。'],
  ['Robotics & Hardware Engineering', '机器人与硬件工程'],
  ['Productivity & Project Management', '效率与项目管理'],
  ['Cloud Hosting & Deployment', '云托管与部署'],
  ['See more in Design, Creative & Media', '查看“设计、创意与媒体”中的更多内容'],
  ['See less in Science', '收起“科学研究”'],
  ['Earth Science', '地球科学 (Earth Science)'],
  ['CAD and Simulation', 'CAD 与物理仿真 (CAD & Simulation)'],
  ['Deep Review', '论文深度审阅 (Deep Review)'],
  ['Robotics Simulation (MuJoCo)', '机器人仿真 (MuJoCo)'],
  ['Antigravity can review code, trace errors, and ship across your stack.', 'Antigravity 可协助审查代码、追踪错误并完成全栈交付。'],
  ['Build a MuJoCo simulation of a tabletop robot stacking colored blocks and open it live in MuJoCo Studio', '构建一个桌面机器人堆叠彩色积木的 MuJoCo 仿真场景，并在 MuJoCo Studio 中实时打开'],
  ['Review, understand, update, or delete what the agent remembers across chats.', '查看、了解、更新或删除智能体在跨对话中记住的记忆内容。'],
  ['Compact the conversation now (summarize history to free up the context window).', '立即压缩当前对话（总结历史记录以释放上下文窗口空间）。'],
  ['Analyze a file for quality and security issues using SonarQube', '使用 SonarQube 分析指定文件的代码质量与安全缺陷'],
  ['Auto-approve Railway API calls', '自动放行 Railway API 工具调用'],
  // === 5. 全量 176 款线上插件市场新增词条、子技能与智能标点归一化测试 ===
  ['Google Slides', 'Google 幻灯片'],
  ['Juro contracts', 'Juro 合同管理'],
  ['Identity and Access Management', '身份与访问管理'],
  ['Record work, get insights about your time.', '自动记录工作活动，洞察您的时间分配情况。'],
  ["Search your firm’s documents, read source material, and run legal research tasks with DeepJudge.", '使用 DeepJudge 检索律所内部文档、查阅原始资料并执行法律研究任务。'],
  ['Search the live web, fetch content from known URLs, and get cited answers, step-by-step reasoning, and deep research in Antigravity via Perplexity\'s hosted MCP server and skill.', '通过 Perplexity 托管 MCP 服务器与技能，在 Antigravity 中搜索实时网页、抓取指定 URL 内容，并获取带引用的解答、分步推理与深度研究。'],
  ['Set up Sentry monitoring, investigate production errors, and configure alerts and releases with expert skills and live context from your Sentry projects.', '借助专家技能与 Sentry 项目的实时上下文，配置 Sentry 监控、排查生产环境错误，并设置告警与版本发布追踪。'],
  ['Explore designs on a live canvas from a prompt or running app, iterate visually, and build into code.', '基于提示词或运行中的应用在实时画布上探索界面设计、可视化迭代，并直接构建为代码。'],
  ['Routing map for the Google Cloud skill catalog.', 'Google Cloud 技能目录路由指南。'],
  ['Show overview of all Sinch commands available in this plugin', '显示此插件中所有可用 Sinch 命令的概览。'],
  ['Sets up a Unity project for XR. Use when user asks for XR, OpenXR, Quest graphics or XR rig.', '为 Unity 项目配置 XR 支持，涵盖 OpenXR、Quest 图形配置与 XR 装备（XR Rig）。'],
  ['No initial state specified for compound state node', 'No initial state specified for compound state node'],
  // 严防官方中文正则误伤纯英文句中的 skill/hook/fork
  ['Unknown third-party skill description with custom hook and fork.', 'Unknown third-party skill description with custom hook and fork.'],
];

const nodes = samples.map(([source]) => {
  const sample = textElement(source);
  body.append(sample.element);
  return sample.text;
});

// 受保护元素边界测试
const monacoProtected = textElement('Enable terminal sandbox', { class: 'monaco-editor view-line' });
body.append(monacoProtected.element);
const xtermProtected = textElement('Download PDF', { class: 'xterm-rows terminal' });
body.append(xtermProtected.element);
const modelProtected = textElement('Gemini 4 Carbon', { 'data-testid': 'model-selector-trigger' });
body.append(modelProtected.element);
const notranslateProtected = textElement('计算机使用', { class: 'agy-hs-pill notranslate' });
body.append(notranslateProtected.element);
const translateNoProtected = textElement('工作树', { translate: 'no' });
body.append(translateNoProtected.element);
const skipOverlayRoot = new FakeElement('DIV', { 'data-i18n-translated': 'skip' });
let deepCursor = skipOverlayRoot;
for (let depth = 0; depth < 5; depth++) {
  deepCursor = deepCursor.append(new FakeElement('DIV'));
}
const deepSkipText = deepCursor.append(new FakeText('Enable terminal sandbox'));
body.append(skipOverlayRoot);

// 斜杠命令芯片 (/plan) 保护 + 设置弹窗 Plan 上下文区分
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
    placeholder: 'Target text in PDF...',
    'aria-label': 'Filter plugins',
  })
);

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

// 1. 验证全部 DOM 样本翻译与机翻精校准确
samples.forEach(([source, expected], idx) => {
  assert.strictEqual(nodes[idx].nodeValue, expected, `翻译不匹配: "${source}" -> "${nodes[idx].nodeValue}" (期望 "${expected}")`);
});

// 2. 验证正常官方中文完全不被误改（O(1) 短路零干扰）
const cleanOfficialZh = [
  '智能体正在等待您的输入。',
  '配置模型选择、编排器路由和 API 密钥。',
  '您的模型和配额现已按新方案更新。',
  '没有符合条件的对话。',
  '在设置中更改语言',
];
for (const zh of cleanOfficialZh) {
  assert.strictEqual(runtime.translateString(zh), zh, `正常官方中文不应被修改: ${zh}`);
}

// 3. 验证受保护区域与斜杠命令芯片零误伤
assert.strictEqual(monacoProtected.text.nodeValue, 'Enable terminal sandbox');
assert.strictEqual(xtermProtected.text.nodeValue, 'Download PDF');
assert.strictEqual(modelProtected.text.nodeValue, 'Gemini 4 Carbon');
assert.strictEqual(notranslateProtected.text.nodeValue, '计算机使用');
assert.strictEqual(translateNoProtected.text.nodeValue, '工作树');
assert.strictEqual(deepSkipText.nodeValue, 'Enable terminal sandbox');
runtime.translateNode(deepCursor);
runtime.translateNode(deepSkipText);
assert.strictEqual(deepSkipText.nodeValue, 'Enable terminal sandbox', '受保护深层子树局部变更不应被误翻');
assert.strictEqual(slashMentionChip.textContent, '/plan');
assert.strictEqual(settingsPlanLabel.text.nodeValue, '订阅方案');
assert.strictEqual(inputSample.getAttribute('placeholder'), '在 PDF 中查找目标文本...');
assert.strictEqual(inputSample.getAttribute('aria-label'), '筛选插件');
assert.strictEqual(runtime.translateString('API'), 'API');
assert.strictEqual(runtime.translateString('MCP'), 'MCP');
assert.strictEqual(runtime.translateString('/plan'), '/plan');
assert.strictEqual(runtime.translateString('/feedback'), '/feedback');

// 4. 验证主世界 /i18n/zh-CN.json 源头 fetch 拦截器（精确 ID 覆盖 + 防 hash 漂移兜底 + 非目标直通）
const fetchHookCode = compileMainWorldFetchHook();
assert.doesNotThrow(() => new Function(fetchHookCode));

(async () => {
  const mockOfficialCatalog = {
    '1006144710795670375': { message: 'Skill' },
    '4647701045091369649': { message: '{COUNT, plural, =1 {1 result} other {# results}}' },
    '3972207550325075005': { message: '计算机使用无法控制 $BROWSER_NAME$。请在“浏览器设置”中设置浏览器使用，以处理网页。' },
    '4988015752949034730': { message: '计算机' },
    '9999999999999999999': { message: '总是直接继续' }, // 模拟未来版本 ID 变化触发 BY_ZH 兜底
    '8888888888888888888': { message: '计算机' },       // 歧义短词不应被 BY_ZH 误覆盖
    '7777777777777777777': { message: '智能体正在等待您的输入。' },
  };
  let passThroughCalled = false;
  const sandbox = {
    Headers: global.Headers,
    Response: global.Response,
    fetch: async (url) => {
      if (String(url).includes('/api/other')) {
        passThroughCalled = true;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify(mockOfficialCatalog), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(fetchHookCode, sandbox);

  const zhRes = await sandbox.fetch('http://127.0.0.1:9118/i18n/zh-CN.json?v=test');
  const patchedCatalog = await zhRes.json();
  assert.strictEqual(patchedCatalog['1006144710795670375'].message, '技能');
  assert.strictEqual(patchedCatalog['4647701045091369649'].message, '{COUNT, plural, =1 {1 条结果} other {# 条结果}}');
  assert.strictEqual(
    patchedCatalog['3972207550325075005'].message,
    '电脑操控无法控制 $BROWSER_NAME$。请在“浏览器设置”中配置浏览器操控以处理网页。'
  );
  assert.strictEqual(patchedCatalog['4988015752949034730'].message, '电脑操控', '精确 ID 应覆盖 4988015752949034730 为电脑操控');
  assert.strictEqual(patchedCatalog['9999999999999999999'].message, '始终自动执行', 'BY_ZH 兜底应免疫官方 ID 重算');
  assert.strictEqual(patchedCatalog['8888888888888888888'].message, '计算机', '歧义短词“计算机”不应被 BY_ZH 误改');
  assert.strictEqual(patchedCatalog['7777777777777777777'].message, '智能体正在等待您的输入。');

  const otherRes = await sandbox.fetch('http://127.0.0.1:9118/api/other');
  assert.ok(passThroughCalled && (await otherRes.json()).ok === true);

  // 5. 验证前端载荷、主进程 2.43.1 新模块规则、VBS 纯 ASCII 与零本机路径泄漏
  const compiledBundle = compileFrontendScript();
  assert.ok(compiledBundle.includes(PATCH_DICT_SIGNATURE));
  assert.ok(compiledBundle.includes('settingsContextCache'));
  assert.ok(compiledBundle.includes('OFFICIAL_ZH_POLISH'));
  assert.doesNotThrow(() => new Function(compiledBundle));

  const mainAssets = compileMainProcessAssets();
  assert.ok(Array.isArray(mainAssets.staticFileRules['ideInstall/wizardHtml.js']), '主进程应覆盖 2.43.1 新增的 ideInstall/wizardHtml.js');
  assert.ok(Array.isArray(mainAssets.staticFileRules['webviewBrowser.js']), '主进程应覆盖 webviewBrowser.js 剪贴板弹窗');
  assert.strictEqual(mainAssets.mainDynamicExact['Stop all desktop agents'], '停止所有桌面智能体');
  assert.strictEqual(mainAssets.mainDynamicExact['Clipboard access'], '剪贴板访问权限');
  assert.doesNotThrow(() => new Function(mainAssets.mainHookCode));

  for (const [scriptName, vbsContent] of [
    ['auto_heal.vbs', generateAutoHealVbs()],
    ['update_runner.vbs', generateUpdateRunnerVbs()],
  ]) {
    assert.ok(/^[\x00-\x7F]+$/.test(vbsContent), `${scriptName} 必须为纯 ASCII`);
    assert.ok(vbsContent.includes('install_dir.txt'));
    assert.ok(vbsContent.includes('src\\cli.js'));
  }

  for (const bat of ['install.bat', 'uninstall.bat']) {
    const batText = fs.readFileSync(path.join(ROOT_DIR, bat), 'utf8');
    assert.ok(/^[\x00-\x7F]+$/.test(batText));
    assert.ok(batText.includes('Verb RunAs'));
  }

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

  const data = loadLocaleData();
  console.log(
    `✓ v5.0 全部单元测试、源头 /i18n/zh-CN.json 拦截测试与 2.43.1 回归校验通过！（签名: ${PATCH_DICT_SIGNATURE}，未覆盖精确词条: ${Object.keys(data.exact).length}，官方漏翻/机翻精校: ${Object.keys(data.officialOverrides).length}，动态正则: ${runtime.REGEX_TRANSLATIONS.length}）`
  );
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
