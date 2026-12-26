/**
 * Antigravity 中文汉化补丁 v5.0 - 官方中文伴生补全与精校内存编译器
 *
 * 职责：
 * 1. 读取 locales/zh-CN/ 下的差异化精简词库（frontend-gaps / marketplace / marketplace-skills / skills-agents）、
 *    官方中文源头精校表（official-overrides.json）与精简动态规则（patterns.js）；
 * 2. 编译两套互补载荷并通过 V8 Function 语法自检：
 *    - 主世界 /i18n/zh-CN.json 源头 fetch 拦截脚本（0ms 零闪烁，100% 支持带变量与 ICU 复数模板）；
 *    - 渲染进程轻量级 DOM 补漏 + CDP 零重启官方机翻热替换引擎；
 * 3. 导出 Electron 主进程全量原生菜单/托盘/弹窗/向导静态与动态钩子资产。
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { initAntigravityZhRuntime } = require('./runtime/engine-template.js');
const { buildMainProcessHookCode } = require('./runtime/main-hook-template.js');
const { PRELOAD_IPC_SNIPPET } = require('./runtime/preload-ipc-snippet.js');

const PATCH_VERSION = '5.0.1';
const TARGET_AGY_VERSION = '2.43.1';
const PATCH_DICT_SIGNATURE = `v${PATCH_VERSION}-${TARGET_AGY_VERSION}`;

const DEFAULT_LOCALES_DIR = path.resolve(__dirname, '..', 'locales', 'zh-CN');

const EXACT_JSON_FILES = [
  'frontend-gaps.json',
  'marketplace.json',
  'marketplace-skills.json',
  'skills-agents.json',
];

// 仅限按官方消息 ID 精确覆盖、不参与全局官方中文文本兜底匹配的歧义短词
const CONTEXT_SENSITIVE_OFFICIAL_ZH = new Set([
  '计算机',
]);

let _cachedFrontendBundle = null;
let _cachedFetchHook = null;
let _cachedMainAssets = null;

function buildOfficialOverrideMaps(officialOverrides) {
  const byId = {};
  const byOfficialZhCatalog = {};
  const byOfficialZhDom = {};

  for (const [id, entry] of Object.entries(officialOverrides || {})) {
    if (!entry || typeof entry.polished !== 'string' || !entry.polished.trim()) continue;
    byId[id] = entry.polished;

    const off = typeof entry.official === 'string' ? entry.official.trim() : '';
    if (!off || off === entry.polished || CONTEXT_SENSITIVE_OFFICIAL_ZH.has(off)) continue;

    // 供 /i18n/zh-CN.json 源头按官方旧译文防 hash 变动兜底
    if (!Object.prototype.hasOwnProperty.call(byOfficialZhCatalog, off)) {
      byOfficialZhCatalog[off] = entry.polished;
    }

    // 供 DOM 引擎在 CDP 不重启热注入时做 O(1) 静态精校（跳过含 $VAR$ 或 ICU 语法的模板）
    const isTemplate = /\$[A-Z0-9_]+\$|\{[A-Za-z0-9_]+(?:,|\})/.test(off);
    if (!isTemplate && !Object.prototype.hasOwnProperty.call(byOfficialZhDom, off)) {
      byOfficialZhDom[off] = entry.polished;
    }
  }

  return { byId, byOfficialZhCatalog, byOfficialZhDom };
}

function loadLocaleData(localesDir = DEFAULT_LOCALES_DIR) {
  const exact = {};
  const fileStats = {};
  for (const fname of EXACT_JSON_FILES) {
    const fpath = path.join(localesDir, fname);
    const parsed = JSON.parse(fs.readFileSync(fpath, 'utf8'));
    fileStats[fname] = Object.keys(parsed).length;
    Object.assign(exact, parsed);
  }

  const settingsContextPath = path.join(localesDir, 'settings-context.json');
  const settingsContext = fs.existsSync(settingsContextPath)
    ? JSON.parse(fs.readFileSync(settingsContextPath, 'utf8'))
    : {};

  const officialOverridesPath = path.join(localesDir, 'official-overrides.json');
  const officialOverrides = fs.existsSync(officialOverridesPath)
    ? JSON.parse(fs.readFileSync(officialOverridesPath, 'utf8'))
    : {};

  const overrideMaps = buildOfficialOverrideMaps(officialOverrides);

  const { createPatterns } = require(path.join(localesDir, 'patterns.js'));
  const mainProcess = require(path.join(localesDir, 'main-process.js'));

  return {
    exact,
    fileStats,
    settingsContext,
    officialOverrides,
    overrideMaps,
    createPatterns,
    mainProcess,
  };
}

/**
 * 编译生成注入到渲染进程主世界 (Main World) 的 /i18n/zh-CN.json 源头精校 fetch 拦截器
 * 在 main.js 加载官方语言包前 0ms 生效：零闪烁、零 DOM 遍历开销、100% 支持带占位符与 ICU 复数模板
 */
function compileMainWorldFetchHook(localesDir = DEFAULT_LOCALES_DIR) {
  if (_cachedFetchHook && localesDir === DEFAULT_LOCALES_DIR) {
    return _cachedFetchHook;
  }

  const { overrideMaps } = loadLocaleData(localesDir);

  const code = `(() => {
'use strict';
if (globalThis.__AGY_ZH_FETCH_OVERRIDE_SIG__ === ${JSON.stringify(PATCH_DICT_SIGNATURE)}) return;
globalThis.__AGY_ZH_FETCH_OVERRIDE_SIG__ = ${JSON.stringify(PATCH_DICT_SIGNATURE)};
const BY_ID = ${JSON.stringify(overrideMaps.byId)};
const BY_ZH = ${JSON.stringify(overrideMaps.byOfficialZhCatalog)};
const hasOwn = Object.prototype.hasOwnProperty;
const applyOverrides = (catalog) => {
  if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) return catalog;
  for (const id of Object.keys(catalog)) {
    const entry = catalog[id];
    if (!entry || typeof entry.message !== 'string') continue;
    if (hasOwn.call(BY_ID, id)) {
      entry.message = BY_ID[id];
    } else if (hasOwn.call(BY_ZH, entry.message)) {
      entry.message = BY_ZH[entry.message];
    }
  }
  return catalog;
};
const origFetch = globalThis.__AGY_ZH_ORIG_FETCH__ || globalThis.fetch;
if (typeof origFetch !== 'function') return;
globalThis.__AGY_ZH_ORIG_FETCH__ = origFetch;
globalThis.fetch = function(input, init) {
  let urlStr = '';
  try {
    urlStr = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : String(input || ''));
  } catch {}
  const isZhCatalog = /(?:^|\\/)i18n\\/zh-CN\\.json(?:\\?|$)/i.test(urlStr);
  const promise = origFetch.call(this, input, init);
  if (!isZhCatalog) return promise;
  return promise.then((res) => {
    if (!res || !res.ok) return res;
    return res.clone().json().then((data) => {
      const patched = applyOverrides(data);
      const headers = new Headers(res.headers);
      headers.delete('content-length');
      headers.set('content-type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify(patched), {
        status: res.status,
        statusText: res.statusText,
        headers,
      });
    }).catch(() => res);
  });
};
globalThis.__AGY_ZH_APPLY_CATALOG_OVERRIDES__ = applyOverrides;
})();`;

  new Function(code);

  if (localesDir === DEFAULT_LOCALES_DIR) {
    _cachedFetchHook = code;
  }
  return code;
}

/**
 * 编译生成注入到浏览器渲染进程 / Preload / CDP 的自包含单文件 JS 代码
 */
function compileFrontendScript(localesDir = DEFAULT_LOCALES_DIR) {
  if (_cachedFrontendBundle && localesDir === DEFAULT_LOCALES_DIR) {
    return _cachedFrontendBundle;
  }

  const { exact, settingsContext, overrideMaps, createPatterns } = loadLocaleData(localesDir);

  const code = `/**
 * Antigravity 中文汉化补丁 - 编译态前端差异补全与精校载荷 (${PATCH_DICT_SIGNATURE})
 * 自动由 src/compiler.js 从 locales/zh-CN/ 内存编译生成
 */
(() => {
'use strict';
// Antigravity 中文汉化补丁 - 前端翻译引擎注入
const __AGY_CREATE_PATTERNS__ = ${createPatterns.toString()};
const __AGY_INIT_RUNTIME__ = ${initAntigravityZhRuntime.toString()};
const __AGY_EXPORTS__ = __AGY_INIT_RUNTIME__({
  signature: ${JSON.stringify(PATCH_DICT_SIGNATURE)},
  exact: ${JSON.stringify(exact)},
  officialZhPolish: ${JSON.stringify(overrideMaps.byOfficialZhDom)},
  settingsContext: ${JSON.stringify(settingsContext)},
  createPatterns: __AGY_CREATE_PATTERNS__,
});
void __AGY_EXPORTS__;
})();
`;

  // V8 编译期语法校验（零执行开销，100% 阻断转义错误进入 app.asar）
  new Function(code);

  if (localesDir === DEFAULT_LOCALES_DIR) {
    _cachedFrontendBundle = code;
  }
  return code;
}

/**
 * 在 Node.js 环境中直接创建运行时翻译器（供单元测试与覆盖率审计使用）
 */
function createNodeTranslator(localesDir = DEFAULT_LOCALES_DIR) {
  const { exact, settingsContext, overrideMaps, createPatterns } = loadLocaleData(localesDir);
  return initAntigravityZhRuntime({
    signature: PATCH_DICT_SIGNATURE,
    exact,
    officialZhPolish: overrideMaps.byOfficialZhDom,
    settingsContext,
    createPatterns,
  });
}

/**
 * 编译生成 Electron 主进程静态规则、动态 Hook 与 Preload IPC 片段
 */
function compileMainProcessAssets(localesDir = DEFAULT_LOCALES_DIR) {
  if (_cachedMainAssets && localesDir === DEFAULT_LOCALES_DIR) {
    return _cachedMainAssets;
  }
  const { mainProcess } = loadLocaleData(localesDir);
  const mainHookCode = buildMainProcessHookCode({
    mainDynamicExact: mainProcess.MAIN_DYNAMIC_EXACT,
    roleLabels: mainProcess.ROLE_LABELS,
  });

  // V8 编译期语法校验
  new Function(mainHookCode);
  new Function(PRELOAD_IPC_SNIPPET);

  const result = {
    staticFileRules: mainProcess.STATIC_FILE_RULES,
    mainDynamicExact: mainProcess.MAIN_DYNAMIC_EXACT,
    roleLabels: mainProcess.ROLE_LABELS,
    mainHookCode,
    preloadIpcSnippet: PRELOAD_IPC_SNIPPET,
  };

  if (localesDir === DEFAULT_LOCALES_DIR) {
    _cachedMainAssets = result;
  }
  return result;
}

module.exports = {
  PATCH_VERSION,
  TARGET_AGY_VERSION,
  PATCH_DICT_SIGNATURE,
  DEFAULT_LOCALES_DIR,
  EXACT_JSON_FILES,
  loadLocaleData,
  compileMainWorldFetchHook,
  compileFrontendScript,
  createNodeTranslator,
  compileMainProcessAssets,
};
