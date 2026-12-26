/**
 * Antigravity 中文汉化补丁 v4.2 - 四源合一全自动英文提取与覆盖率审计器
 *
 * 同时扫描以下四大文本源（零硬编码本机路径）：
 * 1. Web 前端实时 Bundle：从运行中的 language_server HTTPS 端口执行词法级强 UI 属性 + React createElement 文本子节点 + Provider Settings 全景扫描；
 * 2. 后端内嵌 Mendel 动态配置：自动解析 resources/bin/language_server.exe 内嵌的默认特性 JSON（含界面布局、引导角色、市场货架 Shelves）；
 * 3. Electron 主进程归档：扫描 app.asar(.backup) 内全部 dist/*.js 模块，统计规则命中率并告警失配必需规则；
 * 4. 插件市场与内置技能缓存：扫描 ~/.gemini/antigravity/{builtin,cache/marketplaces} 与 ~/.gemini/config/plugins（支持 .md frontmatter 与插件元数据）。
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const { execSync } = require('child_process');
const { createNodeTranslator, compileMainProcessAssets, loadLocaleData } = require('../src/compiler.js');
const { resolveAntigravityDir } = require('../src/core/detector.js');
const { getClientPaths } = require('../src/core/config.js');
const { parseAsarBuffer } = require('../src/core/asar.js');

const i18n = createNodeTranslator();
const mainAssets = compileMainProcessAssets();
const localeData = loadLocaleData();

const UI_PROP_RE =
  /(?:label|title|placeholder|description|shortDescription|longDescription|tooltip|content|header|subtitle|emptyText|confirmText|cancelText|message|heading|subtext|caption|warning|cta|buttonText|"aria-label"|"aria-description"|"data-tooltip"|"data-title")\s*:\s*$/;
const REGEX_PREV_CH = new Set([
  '=', '(', ',', '[', '!', '&', '|', '?', ':', ';', '{', '}', '~', '^', '+', '-', '*', '%', '<', '>', '\n',
]);
const REGEX_PREV_WORDS = new Set([
  'return', 'case', 'throw', 'typeof', 'void', 'delete', 'in', 'of', 'new', 'else', 'do', 'await', 'yield', 'instanceof',
]);

function unescapeJsString(raw) {
  try {
    return raw
      .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\n(?![a-zA-Z])/g, ' ')
      .replace(/\\r(?![a-zA-Z])/g, '')
      .replace(/\\t(?![a-zA-Z])/g, ' ')
      .replace(/\\"/g, '"')
      .replace(/\\'/g, "'")
      .replace(/\\\\/g, '\\');
  } catch {
    return raw;
  }
}

function isValidUICandidate(s) {
  if (!s || s.length < 2 || s.length > 650) return false;
  if (!/[A-Za-z]{2,}/.test(s)) return false;
  if (/^(https?:|wss?:|data:|blob:|file:|mailto:|antigravity:|gemini-api:|plugin:|agy-favicon:|chrome-error:|\/|\.|#|--|_[a-z]|@keyframes|@property|@media)/i.test(s)) return false;
  if (/^[a-z0-9_\-./\\:@]+$/.test(s)) return false;
  if (/^[A-Z0-9_]+$/.test(s)) return false;
  if (/^[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]+)+$/.test(s)) return false;
  if (/^[a-z]+[A-Z][a-zA-Z0-9]*$/.test(s)) return false;
  if (/^[a-z]+(?:-[a-z0-9]+)+$/.test(s)) return false;
  if (/^M[\d.\s,LlHhVvCcSsQqTtAaZz-]+$/.test(s)) return false;
  if (/[{}<>=$]/.test(s) && !s.includes(' ')) return false;
  if (/\b(flex|items-center|justify-|bg-|text-|border-|rounded-|px-|py-|mt-|mb-|ml-|mr-|gap-|w-|h-|min-|max-|overflow-|pointer-events|transition-|duration-|opacity-|z-|grid-cols-|grid-rows-|shrink-0|truncate|select-none|font-|leading-|tracking-|shadow-|hover:|focus:|group-hover:|dark:|can-hover:|linear-gradient|radial-gradient)\b/.test(s)) return false;
  if (/\b(function|return|const|var|let|typeof|instanceof|undefined|null|prototype|__esModule|Object\.defineProperty|createElement)\b/.test(s)) return false;
  if (/^(application\/|text\/|image\/|audio\/|video\/|multipart\/)/i.test(s)) return false;
  if (/^[a-z]+_[a-z_]+(?:\s+[a-z]+_[a-z_]+|\s*\()/i.test(s)) return false;
  if (/^(?:Digit\d|Key[A-Z]|Arrow(?:Up|Down|Left|Right)|Enter|Escape|Backspace|Space|Tab|Shift|Ctrl|Alt|Meta|Home|End|PageUp|PageDown)$/.test(s)) return false;
  return true;
}

function isTranslated(s, isTpl = false) {
  const norm = s.replace(/\s+/g, ' ').trim();
  if (!norm) return true;
  const probes = isTpl
    ? [norm.replace(/\$\{X\}/g, 'FOO'), norm.replace(/\$\{X\}/g, '42')]
    : [norm];
  return probes.some((probe) => {
    const res = i18n.translateString(probe);
    return Boolean(res && res !== probe && /[\u4e00-\u9fa5]/.test(res));
  });
}

function lexJsStrings(code, start = 0, end = code.length) {
  const strings = [];
  const max = Math.min(end, code.length);
  const parenStmtStack = [];

  function scanTemplate(tStart) {
    let j = tStart + 1;
    let hasExpr = false;
    const parts = [];
    let partStart = j;
    while (j < max) {
      const c = code[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '$' && code[j + 1] === '{') {
        hasExpr = true;
        parts.push(code.slice(partStart, j));
        j = scanSegment(j + 2, true);
        parts.push('${X}');
        partStart = j;
        continue;
      }
      if (c === '`') {
        parts.push(code.slice(partStart, j));
        return { end: j, raw: parts.join(''), hasExpr };
      }
      j++;
    }
    return { end: max, raw: '', hasExpr: true };
  }

  function scanSegment(pos, stopAtClosingBrace) {
    let i = pos;
    let lastCh = ';';
    let lastWord = '';
    let braceDepth = stopAtClosingBrace ? 1 : 0;

    while (i < max) {
      const ch = code[i];
      if (ch === ' ' || ch === '\t' || ch === '\r') { i++; continue; }
      if (ch === '\n') { lastCh = '\n'; lastWord = ''; i++; continue; }
      if (ch === '/' && code[i + 1] === '/') {
        while (i < max && code[i] !== '\n') i++;
        continue;
      }
      if (ch === '/' && code[i + 1] === '*') {
        i += 2;
        while (i < max && !(code[i] === '*' && code[i + 1] === '/')) i++;
        i += 2;
        continue;
      }
      if (ch === '/' && (REGEX_PREV_CH.has(lastCh) || REGEX_PREV_WORDS.has(lastWord))) {
        i++;
        let inClass = false;
        while (i < max) {
          const rc = code[i];
          if (rc === '\\') { i += 2; continue; }
          if (rc === '[') { inClass = true; i++; continue; }
          if (rc === ']' && inClass) { inClass = false; i++; continue; }
          if (rc === '/' && !inClass) { i++; break; }
          if (rc === '\n') break;
          i++;
        }
        while (i < max && /[a-z]/i.test(code[i])) i++;
        lastCh = ')';
        lastWord = '';
        continue;
      }
      if (ch === '"' || ch === "'") {
        const q = ch;
        const s0 = i;
        i++;
        while (i < max) {
          if (code[i] === '\\') { i += 2; continue; }
          if (code[i] === q || code[i] === '\n') break;
          i++;
        }
        if (i < max && code[i] === q) {
          strings.push({ pos: s0, raw: code.slice(s0 + 1, i), isTpl: false });
          i++;
        }
        lastCh = q;
        lastWord = '';
        continue;
      }
      if (ch === '`') {
        const res = scanTemplate(i);
        if (res.raw) strings.push({ pos: i, raw: res.raw, isTpl: res.hasExpr });
        i = res.end + 1;
        lastCh = '`';
        lastWord = '';
        continue;
      }
      if (ch === '(') {
        parenStmtStack.push(lastWord === 'if' || lastWord === 'while' || lastWord === 'for' || lastWord === 'with');
        lastCh = '(';
        lastWord = '';
        i++;
        continue;
      }
      if (ch === ')') {
        const isStmtParen = parenStmtStack.pop();
        lastCh = isStmtParen ? ';' : ')';
        lastWord = '';
        i++;
        continue;
      }
      if (ch === '{') {
        if (stopAtClosingBrace) braceDepth++;
        lastCh = '{';
        lastWord = '';
        i++;
        continue;
      }
      if (ch === '}') {
        if (stopAtClosingBrace) {
          braceDepth--;
          if (braceDepth === 0) return i + 1;
        }
        lastCh = '}';
        lastWord = '';
        i++;
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        const w0 = i;
        while (i < max && /[A-Za-z0-9_$]/.test(code[i])) i++;
        lastWord = code.slice(w0, i);
        lastCh = 'w';
        continue;
      }
      if (/[0-9]/.test(ch)) {
        while (i < max && /[0-9.xXa-fA-FeE_]/.test(code[i])) i++;
        lastCh = '0';
        lastWord = '';
        continue;
      }
      lastCh = ch;
      lastWord = '';
      i++;
    }
    return i;
  }

  scanSegment(start, false);
  return strings;
}

function parseYamlDesc(content) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const lines = m[1].split(/\r?\n/);
  let inDesc = false;
  const buf = [];
  for (const line of lines) {
    const km = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (km && !line.startsWith(' ') && !line.startsWith('\t')) {
      if (inDesc) break;
      if (km[1] === 'description') {
        const val = km[2].trim();
        inDesc = true;
        if (val !== '>' && val !== '>-' && val !== '|' && val !== '|-') {
          buf.push(val.replace(/^['"]|['"]$/g, ''));
        }
      }
    } else if (inDesc) {
      buf.push(line.trim());
    }
  }
  if (inDesc && buf.length) return buf.filter(Boolean).join(' ').replace(/^['"]|['"]$/g, '');
  return null;
}

// 品牌专有名词白名单（遵循译法规范：国际通用产品名保持原名，不计为漏翻）
const BRAND_PROPER_NOUNS = new Set([
  'Gmail', 'Firebase', 'Gemini API', 'Looker', 'Stripe', 'Arize AX', 'Auth0', 'Base44', 'Better Stack',
  'Browserbase', 'Canva', 'Clerk', 'ClickUp', 'Cloudflare', 'CodeRabbit', 'Context7', 'CrowdStrike Falcon',
  'Databricks', 'Datadog', 'Descrybe Legal Engine', 'Docusign', 'Dropbox', 'Dynatrace', 'Endor Labs Agent Kit',
  'Figma', 'Grafana Cloud', 'Granola', 'Harness', 'incident.io', 'Intercom', 'invideo', 'Keenable',
  'Keenable SELECT', 'Kling AI', 'Leapwork Play', 'Levels.fyi', 'Linear', 'Midpage Legal Research',
  'Mobbin', 'monday.com', 'mumo', 'Neo4j', 'Netlify', 'Notion', 'Orca Security', 'PandaDoc', 'Parallel',
  'Passim AI', 'PingOne', 'Postman', 'Qodo', 'Railway', 'Scandit SDK', 'Scriptivox', 'Semrush',
  'SentinelOne Purple AI', 'Sentry', 'Exabeam Agentic SOC', 'Spacefast', 'Supabase', 'Superpowers',
  'Tavily', 'TestMu AI', 'Trello', 'Unity', 'Vercel', 'VirusTotal', "Why Won't AI", 'Wispr Flow',
  'Wix', 'WordPress', 'Zapier', 'Bigin', 'Zoho CRM', 'Zoho Desk', 'Zoho Projects', 'Zoho Books', 'VS Code',
  'Harvey', 'Any.do', 'CourtListener', 'Courtroom5', 'CoreWeave Forge Agent Lens', 'Lawve',
  'Legal Data Hunter', 'LegalQuants', 'Meshy', 'PolicyMate', 'Trellis Law', 'Gemini DemoLab',
  'Google Chat', 'Google Chrome', 'Google3', 'Antigravity', 'Jetski', 'Flash', 'Flash Lite', 'Pro',
  'MacOS', 'Windows', 'Linux', 'Gemini Flash Next', 'Google Docs', 'Google Sheets', 'Google Drive',
  'Google Cloud', 'Google Health', 'Blender', 'Aiven', 'Algolia DocSearch', 'Alizé', 'Bird',
  'Braintrust', 'comethru', 'Cortex AppSec', 'Designkit', 'DirectCase Legal Search', 'Expo',
  'Firecrawl', 'Framer', 'GC AI', 'Graphify', 'Ideals', 'Lawstronaut Legal Research',
  'Learnosity Build Aide', 'Matrixify', 'Mint', 'Mozark', 'Obsidian', 'Remote Desktop Commander',
  'Res Ipsa', 'Sinch', 'Smarter Drafter', 'Solve Intelligence (EU)', 'Solve Intelligence (US)',
  'Subframe', 'Syntheia', 'Tiiny Host', 'Tolstoy', 'Tripo 3D', 'Whenever', 'Wixel', 'AI Puffer',
  'Buganizer', 'Gerrit', 'Critique', 'Neon Banana', 'Nano Banana', 'X-Frame-Options',
  'Project 4K', 'Board', 'Swarm', 'Google Slides', 'Google Workspace', 'BoardWise', 'Vasara',
  'Bigdata.com', 'Bright Data', 'Datasite', 'DeepJudge', 'Clarivate IPOne', 'Laurel', 'LegalZoom',
  'Perplexity API', 'Boost', 'GitHub', 'n8n', 'cobrief', 'Lloyd by The L Suite',
]);

function scanLocalSkillsAndPlugins() {
  const home = os.homedir();
  const dirs = [
    path.join(home, '.gemini', 'antigravity', 'builtin'),
    path.join(home, '.gemini', 'antigravity', 'cache', 'marketplaces'),
    path.join(home, '.gemini', 'config', 'plugins'),
    path.join(home, '.agents', 'skills'),
  ];
  let total = 0;
  const uncovered = [];
  const seen = new Set();

  function checkField(raw) {
    if (!raw || typeof raw !== 'string') return;
    const norm = raw.replace(/\s+/g, ' ').trim();
    if (!norm || norm.length < 2 || !/[A-Za-z]{2,}/.test(norm) || seen.has(norm)) return;
    if (/^[a-z0-9_-]+$/.test(norm)) return;
    if (BRAND_PROPER_NOUNS.has(norm)) return;
    seen.add(norm);
    total++;
    if (!isTranslated(norm)) uncovered.push(norm);
  }

  function walkJson(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walkJson);
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string' && /^(?:displayName|description|shortDescription|longDescription|category)$/i.test(k)) {
        checkField(v);
      } else if (k === 'suggestedPrompts' && Array.isArray(v)) {
        v.forEach((item) => { if (typeof item === 'string') checkField(item); });
      } else if (typeof v === 'object') {
        walkJson(v);
      }
    }
  }

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== '.git' && entry.name !== 'references' && entry.name !== 'evals') walk(full);
      } else if (entry.name.endsWith('.md')) {
        const desc = parseYamlDesc(fs.readFileSync(full, 'utf8'));
        if (desc) checkField(desc);
      } else if (entry.name.endsWith('.json')) {
        if (entry.name === 'package.json' || entry.name === 'meta.json') continue;
        try {
          walkJson(JSON.parse(fs.readFileSync(full, 'utf8')));
        } catch {}
      }
    }
  }
  dirs.forEach(walk);
  return { total, uncovered };
}

/**
 * 扫描 language_server.exe 内嵌的 Mendel 默认配置 JSON（自动识别双布局、引导卡片、市场货架 Shelves）
 */
function scanLanguageServerMendel(lsPath) {
  if (!lsPath || !fs.existsSync(lsPath)) return null;
  try {
    const buf = fs.readFileSync(lsPath);
    const anchor = buf.indexOf(Buffer.from('project-4k-mode-copy', 'utf8'));
    if (anchor === -1) return null;

    let s = anchor;
    while (s > Math.max(0, anchor - 250000) && buf[s] !== 0) s--;
    let e = anchor;
    while (e < Math.min(buf.length, anchor + 250000) && buf[e] !== 0) e++;
    const block = buf.subarray(s, e).toString('utf8');
    const startIdx = block.indexOf('{\n  "');
    if (startIdx === -1) return null;

    let depth = 0, inStr = false, esc = false, endIdx = -1;
    for (let i = startIdx; i < block.length; i++) {
      const c = block[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === '\\') esc = true;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) { endIdx = i; break; }
      }
    }
    if (endIdx === -1) return null;

    const mendel = JSON.parse(block.slice(startIdx, endIdx + 1));
    let total = 0;
    const uncovered = [];
    const seen = new Set();

    function walkBase(val) {
      if (typeof val === 'string') {
        const t = val.trim();
        if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
          try { walkBase(JSON.parse(t)); return; } catch {}
        }
        const norm = t.replace(/\s+/g, ' ');
        if (
          norm.length >= 2 &&
          /[A-Za-z]{2,}/.test(norm) &&
          !/^[a-z0-9_.\-/\\:@=]+$/i.test(norm) &&
          !BRAND_PROPER_NOUNS.has(norm) &&
          !seen.has(norm)
        ) {
          seen.add(norm);
          total++;
          if (!isTranslated(norm)) uncovered.push(norm);
        }
      } else if (Array.isArray(val)) {
        val.forEach(walkBase);
      } else if (val && typeof val === 'object') {
        for (const [k, v] of Object.entries(val)) {
          if (k === 'model_profiles' || k === 'promptSections' || k === 'systemPrompt') continue;
          walkBase(v);
        }
      }
    }
    walkBase(mendel.base || mendel);
    return { total, uncovered };
  } catch {
    return null;
  }
}

function scanFrontendStrongUi(jsContent) {
  const candidates = new Map();
  const tokens = lexJsStrings(jsContent);
  for (const t of tokens) {
    const s = unescapeJsString(t.raw).replace(/\s+/g, ' ').trim();
    const prev = jsContent.slice(Math.max(0, t.pos - 60), t.pos).replace(/\n/g, ' ');
    if (prev.includes('.describe(') || BRAND_PROPER_NOUNS.has(s)) continue;
    if (!isValidUICandidate(s)) continue;
    if (UI_PROP_RE.test(prev)) {
      if (!candidates.has(s)) candidates.set(s, t.isTpl);
    }
  }
  let covered = 0;
  const uncovered = [];
  for (const [text, isTpl] of candidates.entries()) {
    if (isTranslated(text, isTpl)) covered++;
    else uncovered.push(isTpl ? `[TPL] ${text}` : text);
  }
  return { total: candidates.size, covered, uncovered };
}

/**
 * 扫描 React F.createElement(...) 直接渲染的文本子节点与 Provider Settings 定义
 */
function scanFrontendReactElements(jsContent) {
  const childCandidates = new Map();
  const ceRegex = /\b([A-Za-z0-9_$]+)\.createElement\(/g;
  let m;
  while ((m = ceRegex.exec(jsContent)) !== null) {
    if (m[1] === 'document' || m[1] === 'doc') continue;
    let i = m.index + m[0].length;
    const max = Math.min(jsContent.length, i + 10000);
    let parenDepth = 1;
    let braceDepth = 0;
    let bracketDepth = 0;
    let argIndex = 0;

    const readStr = (p) => {
      const q = jsContent[p];
      let j = p + 1;
      while (j < max) {
        if (jsContent[j] === '\\') { j += 2; continue; }
        if (jsContent[j] === q || jsContent[j] === '\n') break;
        j++;
      }
      return { raw: jsContent.slice(p + 1, j), end: j + 1 };
    };

    const readTpl = (p) => {
      let j = p + 1;
      let hasExpr = false;
      const parts = [];
      let p0 = j;
      while (j < max) {
        const c = jsContent[j];
        if (c === '\\') { j += 2; continue; }
        if (c === '$' && jsContent[j + 1] === '{') {
          hasExpr = true;
          parts.push(jsContent.slice(p0, j));
          j += 2;
          let d = 1;
          while (j < max && d > 0) {
            if (jsContent[j] === '\\') { j += 2; continue; }
            if (jsContent[j] === '"' || jsContent[j] === "'") { j = readStr(j).end; continue; }
            if (jsContent[j] === '{') d++;
            else if (jsContent[j] === '}') d--;
            j++;
          }
          parts.push('${X}');
          p0 = j;
          continue;
        }
        if (c === '`') {
          parts.push(jsContent.slice(p0, j));
          return { raw: parts.join(''), hasExpr, end: j + 1 };
        }
        j++;
      }
      return { raw: '', hasExpr: true, end: j };
    };

    while (i < max && parenDepth > 0) {
      const ch = jsContent[i];
      if (ch === '"' || ch === "'") {
        const prev = jsContent.slice(Math.max(0, i - 50), i).replace(/\s+/g, ' ');
        const { raw, end } = readStr(i);
        if (parenDepth === 1 && braceDepth === 0 && argIndex >= 2 && !/(?:===|!==|==|!=|\.includes\(|\.startsWith\(|\.endsWith\(|case\s+|typeof\s+)\s*$/.test(prev)) {
          const s = unescapeJsString(raw).replace(/\s+/g, ' ').trim();
          if (isValidUICandidate(s) && !BRAND_PROPER_NOUNS.has(s) && !childCandidates.has(s)) {
            childCandidates.set(s, false);
          }
        }
        i = end;
        continue;
      }
      if (ch === '`') {
        const prev = jsContent.slice(Math.max(0, i - 50), i).replace(/\s+/g, ' ');
        const { raw, hasExpr, end } = readTpl(i);
        if (raw && parenDepth === 1 && braceDepth === 0 && argIndex >= 2 && !/(?:===|!==|==|!=)\s*$/.test(prev)) {
          const s = unescapeJsString(raw).replace(/\s+/g, ' ').trim();
          if (isValidUICandidate(s) && !BRAND_PROPER_NOUNS.has(s) && !childCandidates.has(s)) {
            childCandidates.set(s, hasExpr);
          }
        }
        i = end;
        continue;
      }
      if (ch === '(') parenDepth++;
      else if (ch === ')') parenDepth--;
      else if (ch === '{') braceDepth++;
      else if (ch === '}') braceDepth--;
      else if (ch === '[') bracketDepth++;
      else if (ch === ']') bracketDepth--;
      else if (ch === ',' && parenDepth === 1 && braceDepth === 0 && bracketDepth === 0) argIndex++;
      i++;
    }
  }

  let covered = 0;
  const uncovered = [];
  for (const [text, isTpl] of childCandidates.entries()) {
    if (isTranslated(text, isTpl)) covered++;
    else uncovered.push(isTpl ? `[TPL] ${text}` : text);
  }

  // 同时审计所有 isProviderSetting 注册设置项的 label 与 description
  let settingsTotal = 0;
  const settingsUncovered = [];
  const settingRe = /\["([^"]+)",\{isProviderSetting:[^}]+\}\]/g;
  let sm;
  while ((sm = settingRe.exec(jsContent)) !== null) {
    settingsTotal++;
    const lbl = sm[0].match(/label:"([^"]+)"/)?.[1];
    const desc = sm[0].match(/description:"([^"]+)"/)?.[1];
    if ((lbl && !isTranslated(unescapeJsString(lbl))) || (desc && !isTranslated(unescapeJsString(desc)))) {
      settingsUncovered.push(sm[1]);
    }
  }

  return { total: childCandidates.size, covered, uncovered, settingsTotal, settingsUncovered };
}

function scanMainProcessAsar(asarPath) {
  if (!asarPath || !fs.existsSync(asarPath)) return null;
  const buf = fs.readFileSync(asarPath);
  const { header, dataOffset } = parseAsarBuffer(buf, asarPath);
  const files = new Map();

  function walkTree(node, prefix = '') {
    for (const [name, child] of Object.entries(node.files || {})) {
      const rel = prefix ? `${prefix}/${name}` : name;
      if (child.files) walkTree(child, rel);
      else if (rel.startsWith('dist/') && rel.endsWith('.js') && !rel.includes('__mocks__') && !child.unpacked) {
        const off = dataOffset + Number(child.offset || 0);
        files.set(rel.replace(/^dist\//, ''), buf.subarray(off, off + child.size).toString('utf8'));
      }
    }
  }
  walkTree(header);

  let appliedTotal = 0;
  const brokenRequired = [];
  for (const [key, rules] of Object.entries(mainAssets.staticFileRules)) {
    const raw = files.get(key);
    if (!raw) continue;
    let patched = raw;
    for (const r of rules) {
      if (r && r.original && patched.includes(r.original)) {
        patched = patched.split(r.original).join(r.translated);
        appliedTotal++;
      } else if (r && !r.optional) {
        brokenRequired.push(`${key}: ${String(r.original).slice(0, 60)}`);
      }
    }
  }
  return { moduleCount: files.size, appliedTotal, brokenRequired };
}

function fetchLocalEndpoint(port, urlPath) {
  const tryProto = (proto) =>
    new Promise((resolve) => {
      const mod = proto === 'https' ? https : http;
      const req = mod.get(`${proto}://127.0.0.1:${port}${urlPath}`, { rejectUnauthorized: false, timeout: 2000 }, (res) => {
        if (res.statusCode !== 200) return resolve(null);
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      });
      req.on('error', () => resolve(null));
      req.on('timeout', () => { req.destroy(); resolve(null); });
    });
  return tryProto('http').then((r) => r || tryProto('https'));
}

function discoverLiveLsPorts() {
  const ports = [];
  const pushPort = (p) => { if (p && !ports.includes(String(p))) ports.push(String(p)); };
  if (process.platform === 'win32') {
    try {
      const out = execSync(
        'powershell.exe -NoProfile -NonInteractive -Command "$pids=(Get-Process -Name language_server -ErrorAction SilentlyContinue).Id; if($pids){Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $pids -contains $_.OwningProcess } | Select-Object -ExpandProperty LocalPort}"',
        { encoding: 'utf8', windowsHide: true, timeout: 4000 }
      );
      for (const line of out.split(/\r?\n/)) {
        const m = line.trim().match(/^\d+$/);
        if (m) pushPort(m[0]);
      }
    } catch {}
  }
  const logsDir = path.join(process.env.APPDATA || '', 'Antigravity', 'logs');
  for (const lf of ['language_server.log', 'main.log']) {
    const p = path.join(logsDir, lf);
    if (!fs.existsSync(p)) continue;
    const txt = fs.readFileSync(p, 'utf8');
    const ms = [...txt.matchAll(/(?:listening on random port at |https?:\/\/127\.0\.0\.1:)(\d+)/gi)];
    for (let i = ms.length - 1; i >= 0; i--) pushPort(ms[i][1]);
  }
  return ports;
}

async function fetchActiveFrontendAssets() {
  const ports = discoverLiveLsPorts();
  for (const port of ports.slice(0, 8)) {
    const mainJs = await fetchLocalEndpoint(port, '/main.js');
    if (mainJs && mainJs.length > 100000) {
      const enRaw = await fetchLocalEndpoint(port, '/i18n/en.json');
      const zhRaw = await fetchLocalEndpoint(port, '/i18n/zh-CN.json');
      return {
        port,
        mainJs,
        officialEn: enRaw ? JSON.parse(enRaw) : null,
        officialZh: zhRaw ? JSON.parse(zhRaw) : null,
      };
    }
  }
  return null;
}

function fetchHttpsJson(url) {
  return new Promise((resolve) => {
    const req = https.get(url, { timeout: 10000 }, (res) => {
      if (res.statusCode !== 200) return resolve(null);
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { resolve(null); }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

async function scanLiveMarketplaceCatalogs() {
  const urls = [
    'https://www.gstatic.com/antigravity/plugins/marketplace.json',
    'https://www.gstatic.com/antigravity/plugins-partners/marketplace.json',
  ];
  let pluginCount = 0;
  let total = 0;
  const uncovered = [];
  const seen = new Set();

  function checkField(raw) {
    if (!raw || typeof raw !== 'string') return;
    const norm = raw.replace(/\s+/g, ' ').trim();
    if (!norm || norm.length < 2 || !/[A-Za-z]{2,}/.test(norm) || seen.has(norm)) return;
    if (/^[a-z0-9_-]+$/.test(norm) || BRAND_PROPER_NOUNS.has(norm)) return;
    seen.add(norm);
    total++;
    if (!isTranslated(norm)) uncovered.push(norm);
  }

  for (const url of urls) {
    const cat = await fetchHttpsJson(url);
    if (!cat || !Array.isArray(cat.plugins)) continue;
    pluginCount += cat.plugins.length;
    if (cat.description) checkField(cat.description);
    for (const p of cat.plugins) {
      if (p.displayName) checkField(p.displayName);
      if (p.description) checkField(p.description);
      if (Array.isArray(p.category)) p.category.forEach(checkField);
      else if (p.category) checkField(p.category);
      if (Array.isArray(p.suggestedPrompts)) p.suggestedPrompts.forEach(checkField);
    }
  }
  return { pluginCount, total, uncovered };
}

async function main() {
  const verbose = process.argv.includes('--verbose');
  const checkLiveMkt = process.argv.includes('--live');
  const agDir = resolveAntigravityDir({ allowInteractivePrompt: false, persist: false });
  const paths = getClientPaths(agDir);

  console.log('='.repeat(74));
  console.log('  Antigravity v5.0 官方中文伴生差异与五源合一全量覆盖率审计报告');
  console.log('='.repeat(74));

  const live = await fetchActiveFrontendAssets();
  const officialCoveredEn = new Set();
  if (live && live.officialEn && live.officialZh) {
    const enKeys = Object.keys(live.officialEn);
    let officialTranslated = 0;
    let officialUntranslated = 0;
    for (const id of enKeys) {
      const enMsg = (live.officialEn[id]?.message || '').replace(/\s+/g, ' ').trim();
      const zhMsg = (live.officialZh[id]?.message || '').replace(/\s+/g, ' ').trim();
      if (/[\u4e00-\u9fa5]/.test(zhMsg)) {
        officialTranslated++;
        officialCoveredEn.add(enMsg.toLowerCase());
      } else if (zhMsg === enMsg && /[A-Za-z]{2,}/.test(enMsg)) {
        officialUntranslated++;
      }
    }
    const overrideCount = Object.keys(localeData.officialOverrides || {}).length;
    console.log(
      `[1/5 官方 /i18n/zh-CN.json] 端口 ${live.port}：共 ${enKeys.length} 条（官方含中文 ${officialTranslated}，英文漏翻 ${officialUntranslated}，本项目源头精校覆盖 ${overrideCount} 条）`
    );
  } else {
    console.log('[1/5 官方 /i18n/zh-CN.json] 客户端未运行，跳过实时语言包拉取');
  }

  const skillStats = scanLocalSkillsAndPlugins();
  console.log(
    `[2/5 插件市场 & 技能元数据] 扫描 ${skillStats.total} 项，已覆盖 ${skillStats.total - skillStats.uncovered.length} 项 (未覆盖: ${skillStats.uncovered.length})`
  );
  if (verbose && skillStats.uncovered.length) {
    console.log('     未覆盖样本:', skillStats.uncovered.slice(0, 15));
  }
  if (checkLiveMkt) {
    const liveMkt = await scanLiveMarketplaceCatalogs();
    console.log(
      `     线上 gstatic 目录 (${liveMkt.pluginCount} 款插件): 扫描 ${liveMkt.total} 项，已覆盖 ${liveMkt.total - liveMkt.uncovered.length} 项 (未覆盖: ${liveMkt.uncovered.length})`
    );
    if (verbose && liveMkt.uncovered.length) {
      console.log('     线上未覆盖样本:', liveMkt.uncovered.slice(0, 15));
    }
  }

  const mendelStats = scanLanguageServerMendel(paths.lsExeV2);
  if (mendelStats) {
    const mendelRealUncovered = mendelStats.uncovered.filter((s) => !officialCoveredEn.has(s.toLowerCase()));
    console.log(
      `[3/5 后端 Mendel 动态配置]  扫描 ${mendelStats.total} 项，官方+补丁联合覆盖 ${mendelStats.total - mendelRealUncovered.length} 项 (未覆盖: ${mendelRealUncovered.length})`
    );
    if (verbose && mendelRealUncovered.length) {
      console.log('     Mendel 未覆盖样本:', mendelRealUncovered.slice(0, 10));
    }
  }

  if (live && live.mainJs) {
    const feStats = scanFrontendStrongUi(live.mainJs);
    const feUncovered = feStats.uncovered.filter((s) => !officialCoveredEn.has(s.replace(/^\[TPL\] /, '').toLowerCase()));
    const feCov = feStats.total - feUncovered.length;
    const pct = feStats.total ? ((feCov / feStats.total) * 100).toFixed(1) : '100.0';
    console.log(
      `[4/5 前端未国际化硬编码 UI] 强 UI 属性 ${feStats.total} 项，联合覆盖 ${feCov} 项 (${pct}%)`
    );
    const ceStats = scanFrontendReactElements(live.mainJs);
    const ceUncovered = ceStats.uncovered.filter((s) => !officialCoveredEn.has(s.replace(/^\[TPL\] /, '').toLowerCase()));
    const ceCov = ceStats.total - ceUncovered.length;
    const cePct = ceStats.total ? ((ceCov / ceStats.total) * 100).toFixed(1) : '100.0';
    console.log(
      `     React createElement节点 扫描 ${ceStats.total} 项，联合覆盖 ${ceCov} 项 (${cePct}%)`
    );
    if (verbose && feUncovered.length) {
      console.log('     强 UI 未覆盖样本:', feUncovered.slice(0, 15));
    }
    if (verbose && ceUncovered.length) {
      console.log('     React 未覆盖样本:', ceUncovered.slice(0, 15));
    }
  } else {
    console.log('[4/5 前端未国际化硬编码 UI] 客户端未运行，跳过实时 main.js 拉取');
  }

  const asarTarget = fs.existsSync(paths.asarBackupPath) ? paths.asarBackupPath : paths.asarPath;
  const asarStats = scanMainProcessAsar(asarTarget);
  if (asarStats) {
    console.log(
      `[5/5 Electron 主进程 ASAR]  扫描 ${asarStats.moduleCount} 个 dist/*.js 模块，命中 ${asarStats.appliedTotal} 条静态翻译 (失配必需规则: ${asarStats.brokenRequired.length})`
    );
    if (asarStats.brokenRequired.length) {
      console.log('     ⚠ 失配必需规则:', asarStats.brokenRequired);
    }
  }
  console.log('='.repeat(74));
}

if (require.main === module) {
  main();
}

module.exports = {
  lexJsStrings,
  unescapeJsString,
  isValidUICandidate,
  isTranslated,
  scanLocalSkillsAndPlugins,
  scanLanguageServerMendel,
  scanFrontendStrongUi,
  scanFrontendReactElements,
  scanMainProcessAsar,
};
