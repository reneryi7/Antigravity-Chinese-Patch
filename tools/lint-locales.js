/**
 * Antigravity 中文汉化补丁 v5.0 - 差异化词库、官方精校占位符完整性与纯 ASCII 脚本静态检查器
 */

'use strict';

const fs = require('fs');
const path = require('path');
const {
  DEFAULT_LOCALES_DIR,
  EXACT_JSON_FILES,
  compileMainWorldFetchHook,
  compileFrontendScript,
  compileMainProcessAssets,
} = require('../src/compiler.js');
const { generateAutoHealVbs, generateUpdateRunnerVbs } = require('../src/daemon/vbs-templates.js');

const ROOT_DIR = path.resolve(__dirname, '..');
const FIX_MODE = process.argv.includes('--fix');

function extractPlaceholders(str) {
  const vars = [...str.matchAll(/\$[A-Z0-9_]+\$/g)].map((m) => m[0]).sort();
  const icuVars = [...str.matchAll(/\{[A-Za-z0-9_]+\}/g)].map((m) => m[0]).sort();
  const hasPlural = /\{[A-Za-z0-9_]+,\s*(?:plural|select|selectordinal)\s*,/.test(str);
  return { vars: vars.join(','), icuVars: icuVars.join(','), hasPlural };
}

function main() {
  let errors = 0;
  const seenKeys = new Map();
  let totalExact = 0;

  // 1. 校验差异化精确英文补漏词库
  for (const fname of [...EXACT_JSON_FILES, 'settings-context.json']) {
    const fpath = path.join(DEFAULT_LOCALES_DIR, fname);
    if (!fs.existsSync(fpath)) {
      console.error(`✗ 缺少词库文件: ${fname}`);
      errors++;
      continue;
    }

    const raw = fs.readFileSync(fpath, 'utf8');
    let obj;
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      console.error(`✗ JSON 语法错误 (${fname}): ${e.message}`);
      errors++;
      continue;
    }

    const keys = Object.keys(obj);
    if (fname !== 'settings-context.json') {
      totalExact += keys.length;
      for (const k of keys) {
        if (seenKeys.has(k)) {
          console.error(`✗ 跨文件重复词条 "${k}": 同时存在于 ${seenKeys.get(k)} 与 ${fname}`);
          errors++;
        } else {
          seenKeys.set(k, fname);
        }
        if (typeof obj[k] !== 'string' || !obj[k].trim()) {
          console.error(`✗ 空译文或非字符串值 (${fname}): "${k}"`);
          errors++;
        }
      }
    }

    const sortedKeys = [...keys].sort((a, b) => a.localeCompare(b));
    if (FIX_MODE) {
      const sortedObj = {};
      for (const k of sortedKeys) sortedObj[k] = obj[k];
      fs.writeFileSync(fpath, JSON.stringify(sortedObj, null, 2) + '\n', 'utf8');
    }
  }

  // 2. 校验官方中文源头精校表 (official-overrides.json) 结构与占位符 100% 一致性
  const overridesPath = path.join(DEFAULT_LOCALES_DIR, 'official-overrides.json');
  let overrideCount = 0;
  if (!fs.existsSync(overridesPath)) {
    console.error('✗ 缺少官方精校覆盖文件: official-overrides.json');
    errors++;
  } else {
    try {
      const overrides = JSON.parse(fs.readFileSync(overridesPath, 'utf8'));
      const ids = Object.keys(overrides);
      overrideCount = ids.length;
      for (const id of ids) {
        const entry = overrides[id];
        if (!entry || typeof entry !== 'object') {
          console.error(`✗ official-overrides.json 条目格式无效: ${id}`);
          errors++;
          continue;
        }
        for (const field of ['en', 'official', 'polished', 'category']) {
          if (typeof entry[field] !== 'string' || !entry[field].trim()) {
            console.error(`✗ official-overrides.json [${id}] 缺少字段或为空: ${field}`);
            errors++;
          }
        }
        if (entry.official === entry.polished) {
          console.error(`✗ official-overrides.json [${id}] polished 与 official 相同（无效覆盖）`);
          errors++;
        }
        const vEn = extractPlaceholders(entry.en || '');
        const vPol = extractPlaceholders(entry.polished || '');
        if (vEn.vars !== vPol.vars || vEn.icuVars !== vPol.icuVars || vEn.hasPlural !== vPol.hasPlural) {
          console.error(`✗ official-overrides.json [${id}] 占位符/ICU 语法与原文不一致: EN="${entry.en}" vs POL="${entry.polished}"`);
          errors++;
        }
      }
      if (FIX_MODE) {
        const sorted = {};
        for (const id of [...ids].sort((a, b) => a.localeCompare(b))) sorted[id] = overrides[id];
        fs.writeFileSync(overridesPath, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
      }
    } catch (e) {
      console.error(`✗ official-overrides.json JSON 语法错误: ${e.message}`);
      errors++;
    }
  }

  // 3. 编译校验主世界 fetch 拦截器、前端补漏载荷与主进程 Hook 语法
  const fetchHookCode = compileMainWorldFetchHook();
  const feCode = compileFrontendScript();
  const mainAssets = compileMainProcessAssets();

  // 4. 纯 ASCII 批处理与 VBS 模板校验
  for (const bat of ['install.bat', 'uninstall.bat']) {
    const batPath = path.join(ROOT_DIR, bat);
    const content = fs.readFileSync(batPath, 'utf8');
    if (!/^[\x00-\x7F]+$/.test(content)) {
      console.error(`✗ 批处理文件包含非 ASCII 字符（会导致中文 CMD 乱码）: ${bat}`);
      errors++;
    }
  }

  for (const [name, vbs] of [
    ['auto_heal.vbs', generateAutoHealVbs()],
    ['update_runner.vbs', generateUpdateRunnerVbs()],
  ]) {
    if (!/^[\x00-\x7F]+$/.test(vbs)) {
      console.error(`✗ 生成的 ${name} 包含非 ASCII 字符`);
      errors++;
    }
  }

  if (errors > 0) {
    console.error(`\n静态检查未通过，共发现 ${errors} 处问题。`);
    process.exit(1);
  }

  console.log(
    `✓ v5.0 差异化词库与编译静态检查全部通过！（未覆盖精确词条: ${totalExact} 条，官方漏翻/机翻精校: ${overrideCount} 条，前端编译体积: ${(feCode.length / 1024).toFixed(1)} KB，主世界拦截器: ${(fetchHookCode.length / 1024).toFixed(1)} KB，主进程静态覆盖 ${Object.keys(mainAssets.staticFileRules).length} 个模块）`
  );
}

main();
