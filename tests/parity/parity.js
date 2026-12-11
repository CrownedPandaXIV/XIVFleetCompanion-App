// The app/plugin parity check: the text a player can read in the app (renderer/*.jsx) and in the plugin
// (XIVFleetCompanion/Windows/*.cs) is collected, cut into phrases, and every phrase on one side has to be found on the
// other. What can't be the same (the medium forces it) or belongs to one side only is listed in allowlist.json, with
// why. A phrase missing from the other side and not on the list fails the check; so does a list entry that no longer
// matches anything (the difference was fixed: take it off the list).
//
//   node tests/parity/parity.js --plugin ../XIVFleetCompanion            check (exit 1 on a difference)
//   node tests/parity/parity.js --plugin ../XIVFleetCompanion --all      also print the listed differences
//   node tests/parity/parity.js --plugin ../XIVFleetCompanion --write    rewrite the list's "new" entries (see README)
//
// Plain Node, no packages: it runs in both repos' CI.
'use strict';

const fs = require('fs');
const path = require('path');

// ---- Reading the source ----

// Each string literal in a JavaScript/JSX file, with what is interpolated in it as "{}", plus the JSX text between
// tags. Comments are skipped. Literals joined by "+" are joined here too, and so is JSX text split by {' '}.
function jsStrings(src) {
  const out = [];
  let i = 0;
  const n = src.length;
  let line = 1;
  const at = () => line;
  const adv = (k = 1) => { for (let j = 0; j < k; j++) { if (src[i] === '\n') line++; i++; } };

  function readQuoted(q) { // at the opening quote
    const start = at();
    const from = i;
    adv();
    let s = '';
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') { s += unescapeJs(src[i + 1]); adv(2); continue; }
      if (src[i] === '\n') break; // not a string after all
      s += src[i]; adv();
    }
    adv();
    return { text: s, line: start, from, to: i };
  }
  function readTemplate() { // at the backtick
    const start = at();
    const from = i;
    adv();
    let s = '';
    while (i < n && src[i] !== '`') {
      if (src[i] === '\\') { s += unescapeJs(src[i + 1]); adv(2); continue; }
      if (src[i] === '$' && src[i + 1] === '{') {
        adv(2);
        skipJsExpr('}');
        adv();
        s += '{}';
        continue;
      }
      s += src[i]; adv();
    }
    adv();
    return { text: s, line: start, from, to: i };
  }
  // Inside ${...} or {...}: strings in it are collected too.
  function skipJsExpr(close) {
    let depth = 0;
    while (i < n) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') adv(); continue; }
      if (c === '/' && src[i + 1] === '*') { adv(2); while (i < n && !(src[i] === '*' && src[i + 1] === '/')) adv(); adv(2); continue; }
      if (c === "'" || c === '"') { out.push(readQuoted(c)); continue; }
      if (c === '`') { out.push(readTemplate()); continue; }
      if (c === '<' && /[A-Za-z>]/.test(src[i + 1] || '') && looksLikeJsx()) { readJsx(); continue; }
      if (c === '{' || c === '(' || c === '[') depth++;
      if (c === '}' || c === ')' || c === ']') {
        if (depth === 0 && c === close) return;
        depth--;
      }
      adv();
    }
  }
  // A "<" that opens a JSX element (after "(", "return", "=>", "?", ":", "&&", "||", ",", "=" or "{"), not a comparison.
  function looksLikeJsx() {
    let k = i - 1;
    while (k >= 0 && /\s/.test(src[k])) k--;
    const before = src.slice(Math.max(0, k - 6), k + 1);
    return /(\(|return|=>|\?|:|&&|\|\||,|=|\{|\[)$/.test(before) || k < 0;
  }
  // A JSX element: attribute strings, text between tags (as one string per run of text), and the code in braces.
  function readJsx() {
    let depth = 0;
    let text = '';
    let textLine = at();
    const flush = () => {
      const t = text.replace(/\s+/g, ' ').trim();
      if (t) out.push({ text: decodeEntities(t), line: textLine, jsx: true });
      text = '';
    };
    while (i < n) {
      if (src[i] === '<') {
        flush();
        const closing = src[i + 1] === '/';
        const fragment = src[i + 1] === '>' || (closing && src[i + 2] === '>');
        adv();
        // The tag: to its ">", collecting attribute strings and braces.
        let selfClosing = false;
        while (i < n && src[i] !== '>') {
          // Only the attributes a player reads; class names, styles, keys and the like are skipped.
          const attr = (/([\w-]+)\s*=\s*$/.exec(src.slice(Math.max(0, i - 40), i)) || [])[1];
          const shown = !attr || !(HIDDEN_ATTRS.has(attr) || attr.startsWith('data-') || attr.startsWith('aria-') && attr !== 'aria-label');
          if (src[i] === '"' || src[i] === "'") { const q = readQuoted(src[i]); if (shown) out.push(q); continue; }
          if (src[i] === '{') { const mark = out.length; adv(); skipJsExpr('}'); adv(); if (!shown) out.length = mark; continue; }
          if (src[i] === '/' && src[i + 1] === '>') selfClosing = true;
          adv();
        }
        adv();
        if (closing) depth--; else if (!selfClosing) depth++;
        void fragment;
        if (depth <= 0) return;
        textLine = at();
        continue;
      }
      if (src[i] === '{') {
        // {' '} and {" "} are a space in the text; anything else ends the run.
        const m = /^\{\s*(['"])(\s*)\1\s*\}/.exec(src.slice(i, i + 12));
        if (m) { text += ' '; adv(m[0].length); continue; }
        flush();
        adv();
        skipJsExpr('}');
        adv();
        text = '';
        textLine = at();
        continue;
      }
      if (!text) textLine = at();
      text += src[i];
      adv();
    }
    flush();
  }

  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') adv(); continue; }
    if (c === '/' && src[i + 1] === '*') { adv(2); while (i < n && !(src[i] === '*' && src[i + 1] === '/')) adv(); adv(2); continue; }
    if (c === "'" || c === '"' || c === '`') {
      const lineStart = src.lastIndexOf('\n', i) + 1;
      const hidden = NOT_SHOWN_JS.test(src.slice(lineStart, i));
      const mark = out.length;
      out.push(c === '`' ? readTemplate() : readQuoted(c));
      if (hidden) out.length = mark;
      continue;
    }
    if (c === '<' && /[A-Za-z>]/.test(src[i + 1] || '') && looksLikeJsx()) { readJsx(); continue; }
    adv();
  }
  return joinConcatenated(out, src);
}

const NOT_SHOWN_JS = /(console\.\w+|\blog\.\w+|logLine|require|querySelector\w*|closest|matches|classList\.\w+|getItem|setItem|removeItem|className\s*=|style\s*=)\(?[^'"`]*$/;

// JSX attributes whose text a player never sees (the rest can hold text, such as title, placeholder or a prop).
const HIDDEN_ATTRS = new Set(['className', 'style', 'key', 'id', 'type', 'role', 'name', 'htmlFor', 'href', 'src', 'rel',
  'target', 'ref', 'step', 'min', 'max', 'width', 'height', 'viewBox', 'd', 'fill', 'stroke', 'storageKey', 'metricKey',
  'columnKey', 'page', 'tableId', 'sortKey', 'inputMode', 'autoComplete', 'pattern']);

function unescapeJs(c) {
  return { n: '\n', t: '\t', r: '', '\\': '\\', "'": "'", '"': '"', '`': '`', $: '$' }[c] ?? c;
}

function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
}

// Each string literal in a C# file, with interpolations as "{}" (strings inside them are collected too), and the
// ImGui id after "##" cut off. Comments are skipped; literals joined by "+" are joined.
function csStrings(src) {
  const out = [];
  let i = 0;
  const n = src.length;
  let line = 1;
  const adv = (k = 1) => { for (let j = 0; j < k; j++) { if (src[i] === '\n') line++; i++; } };

  function readString() { // at $, @ or "
    const start = line;
    const from = i;
    let interp = false;
    let verbatim = false;
    while (src[i] === '$' || src[i] === '@') { if (src[i] === '$') interp = true; else verbatim = true; adv(); }
    adv(); // the quote
    let s = '';
    while (i < n) {
      const c = src[i];
      if (verbatim && c === '"' && src[i + 1] === '"') { s += '"'; adv(2); continue; }
      if (c === '"') { adv(); break; }
      if (!verbatim && c === '\\') { s += unescapeCs(src[i + 1]); adv(2); continue; }
      if (interp && c === '{' && src[i + 1] === '{') { s += '{'; adv(2); continue; }
      if (interp && c === '}' && src[i + 1] === '}') { s += '}'; adv(2); continue; }
      if (interp && c === '{') { adv(); skipCsExpr(); adv(); s += '{}'; continue; }
      if (!verbatim && c === '\n') break;
      s += c; adv();
    }
    return { text: s, line: start, from, to: i };
  }
  // Inside an interpolation hole: to its "}" (a ":format" part is skipped with it).
  function skipCsExpr() {
    let depth = 0;
    while (i < n) {
      const c = src[i];
      if (c === '"' || ((c === '$' || c === '@') && /["$@]/.test(src[i + 1] || ''))) { out.push(readString()); continue; }
      if (c === "'") { adv(); if (src[i] === '\\') adv(); adv(); adv(); continue; }
      if (c === '(' || c === '[' || c === '{') depth++;
      if (c === ')' || c === ']' || c === '}') {
        if (depth === 0 && c === '}') return;
        depth--;
      }
      adv();
    }
  }
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') adv(); continue; }
    if (c === '/' && src[i + 1] === '*') { adv(2); while (i < n && !(src[i] === '*' && src[i + 1] === '/')) adv(); adv(2); continue; }
    if (c === "'") { adv(); if (src[i] === '\\') adv(); adv(); adv(); continue; }
    if (c === '"' || ((c === '$' || c === '@') && /["$@]/.test(src[i + 1] || ''))) {
      // Not shown: the log, and text only measured for a width.
      const lineStart = src.lastIndexOf('\n', i) + 1;
      const hidden = NOT_SHOWN_CS.test(src.slice(lineStart, i));
      const mark = out.length;
      out.push(readString());
      if (hidden) out.length = mark;
      continue;
    }
    adv();
  }
  return joinConcatenated(out, src).map((s) => ({ ...s, text: s.text.replace(/##.*$/s, '') }));
}

// The log (its message can come after other arguments), and strings that are only the argument of a call that measures,
// names an id or looks up a key.
const NOT_SHOWN_CS = /\bLog\.\w+\([^"]*$|(CalcTextSize|CheckWidth|PushId|OpenPopup|BeginPopup\w*|IsPopupOpen|GetValue\w*|ContainsKey|TryGetValue|Exception)\(\s*$/;

function unescapeCs(c) {
  return { n: '\n', t: '\t', r: '', '\\': '\\', "'": "'", '"': '"', 0: '' }[c] ?? c;
}

// "a " + "b" read as one string: literals with only "+" (and spaces) between them in the source are joined.
function joinConcatenated(list, src) {
  const sorted = list.filter((s) => s.from !== undefined).sort((x, y) => x.from - y.from);
  const out = list.filter((s) => s.from === undefined);
  let last = null;
  for (const s of sorted) {
    if (last && /^\s*\+\s*$/.test(src.slice(last.to, s.from))) {
      last.text += s.text;
      last.to = s.to;
      continue;
    }
    last = { ...s };
    out.push(last);
  }
  return out;
}

// ---- Phrases ----

// The parts of a string a player reads, cut at the interpolations: each part with two words or more, or one word
// with "..."/"…" (a loading line). Code-looking strings (CSS classes, keys, SQL, paths, format strings) are left out.
const CODE = /[=;<>\\|]|=>|\w\.\w+\(|^\w+[.:/]\w|\.(jsx?|cs|json|png|svg|css|html)\b|^[a-z]+(-[a-z]+)+$|^[a-z]+([A-Z][a-z]*)+$|\bselect\b.*\bfrom\b|^SELECT|^#|^[a-z_]+$|^%|^\s*$/i;
function phrases(text) {
  const out = [];
  for (let part of text.split('{}')) {
    part = part.replace(/\s+/g, ' ').trim()
      .replace(/^[\s·•:,;—–-]+/, '').replace(/[\s·•,;:—–(-]+$/, '').trim();
    if (!part) continue;
    if (CODE.test(part) && !/^[A-Z][a-z]/.test(part)) continue;
    // Class-name lists ("income-table loot-subs").
    if (/-/.test(part) && /^[a-z0-9_-]+( [a-z0-9_-]+)*$/.test(part)) continue;
    if (/[{}]/.test(part) || /\d+px\b/.test(part) || /^(\.|var\(|input,|#)/.test(part)) continue;
    // Date and time formats ("ddd, MMM d", "MMM d HH:mm").
    if (/^(d{1,4}|M{1,4}|y{2,4}|H{1,2}|h{1,2}|m{1,2}|s{1,2}|tt|[\s,:./-])+$/.test(part)) continue;
    const words = part.match(/[A-Za-z][A-Za-z']+/g) || [];
    const loading = words.length === 1 && /(\.\.\.|…)$/.test(part);
    if (words.length < 2 && !loading) continue;
    // Mostly code: more symbols than letters.
    if ((part.match(/[A-Za-z]/g) || []).length < part.length * 0.5) continue;
    out.push(part);
  }
  return out;
}

// ---- The two sides ----

function readSide(root, files, lexer) {
  const strings = [];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const s of lexer(src)) strings.push({ ...s, file: rel });
  }
  return strings;
}

function listFiles(root, dir, ext) {
  const abs = path.join(root, dir);
  return fs.readdirSync(abs).filter((f) => f.endsWith(ext)).sort().map((f) => path.posix.join(dir, f));
}

// Everything the other side says, as one text to search: its strings (all files, so text built outside the windows
// counts), with the phrase found if it appears inside any of them.
function corpus(strings) {
  return '\u0001' + strings.map((s) => s.text.replace(/\s+/g, ' ')).join('\u0001') + '\u0001';
}

function collect(appRoot, pluginRoot, allow) {
  const skipApp = new Set(allow.appFiles.map((x) => x.file));
  const skipPlugin = new Set(allow.pluginFiles.map((x) => x.file));
  const appUi = listFiles(appRoot, 'renderer', '.jsx');
  const pluginUi = listFiles(pluginRoot, 'XIVFleetCompanion/Windows', '.cs');
  const pluginAll = [...pluginUi, ...listFiles(pluginRoot, 'XIVFleetCompanion', '.cs')];
  const appAll = [...appUi, ...['shared', 'subs', 'ipc', 'characters', 'setup', 'db'].filter((d) => fs.existsSync(path.join(appRoot, d))).flatMap((d) => listFiles(appRoot, d, '.js'))];

  const appStrings = readSide(appRoot, appAll, jsStrings);
  const pluginStrings = readSide(pluginRoot, pluginAll, csStrings);
  const appText = corpus(appStrings);
  const pluginText = corpus(pluginStrings);

  const missing = [];
  const seen = new Set();
  const capsOf = (strings) => corpus(strings.filter((s) => /[A-Z]/.test(s.text) && s.text === s.text.toUpperCase()));
  const look = (strings, uiFiles, skip, other, side) => {
    const otherCaps = capsOf(side === 'app' ? pluginStrings : appStrings);
    const ui = new Set(uiFiles.filter((f) => !skip.has(f)));
    for (const s of strings) {
      if (!ui.has(s.file)) continue;
      for (const p of phrases(s.text)) {
        if (other.includes(p)) continue;
        // Capitals: the app makes some headings capitals with CSS, the plugin writes them so.
        if (p === p.toUpperCase() ? other.toUpperCase().includes(p) : otherCaps.includes(p.toUpperCase())) continue;
        const key = `${side}\u0000${p}`;
        if (seen.has(key)) continue;
        seen.add(key);
        missing.push({ side, text: p, file: s.file, line: s.line });
      }
    }
  };
  look(appStrings, appUi, skipApp, pluginText, 'app');
  look(pluginStrings, pluginUi, skipPlugin, appText, 'plugin');
  return { missing, files: { app: appUi, plugin: pluginUi } };
}

// ---- Running it ----

function main() {
  const args = process.argv.slice(2);
  const opt = (name) => { const k = args.indexOf(name); return k >= 0 ? args[k + 1] : null; };
  const appRoot = path.resolve(opt('--app') || path.join(__dirname, '..', '..'));
  const pluginRoot = path.resolve(opt('--plugin') || path.join(appRoot, '..', 'XIVFleetCompanion'));
  const allowPath = path.join(__dirname, 'allowlist.json');
  const allow = JSON.parse(fs.readFileSync(allowPath, 'utf8'));
  for (const k of ['appFiles', 'pluginFiles', 'phrases']) allow[k] = allow[k] || [];

  const { missing, files } = collect(appRoot, pluginRoot, allow);
  const listed = new Map(allow.phrases.map((e) => [`${e.side}\u0000${e.text}`, e]));
  const fresh = missing.filter((m) => !listed.has(`${m.side}\u0000${m.text}`));
  const found = new Set(missing.map((m) => `${m.side}\u0000${m.text}`));
  const stale = allow.phrases.filter((e) => !found.has(`${e.side}\u0000${e.text}`));
  const goneFiles = [
    ...allow.appFiles.filter((x) => !files.app.includes(x.file)),
    ...allow.pluginFiles.filter((x) => !files.plugin.includes(x.file)),
  ];

  if (args.includes('--write')) {
    // New differences go on the list as "new" (to be sorted: why each may differ, or fix it); stale entries come off.
    const keep = allow.phrases.filter((e) => found.has(`${e.side}\u0000${e.text}`));
    for (const m of fresh) keep.push({ side: m.side, text: m.text, why: 'new', where: `${m.file}:${m.line}` });
    keep.sort((a, b) => (a.side + a.where).localeCompare(b.side + b.where, 'en'));
    fs.writeFileSync(allowPath, JSON.stringify({ ...allow, phrases: keep }, null, 2) + '\n');
    console.log(`allowlist.json: ${fresh.length} added as "new", ${stale.length} removed.`);
    return 0;
  }

  if (args.includes('--all')) {
    const byWhy = {};
    for (const e of allow.phrases) (byWhy[e.why] = byWhy[e.why] || []).push(e);
    for (const [why, list] of Object.entries(byWhy)) {
      console.log(`\n${why} (${list.length}):`);
      for (const e of list) console.log(`  ${e.side === 'app' ? 'app only   ' : 'plugin only'}  ${e.where}  ${JSON.stringify(e.text)}`);
    }
    console.log('');
  }

  let failed = false;
  if (fresh.length) {
    failed = true;
    console.log(`Text in one of the app and the plugin but not the other (${fresh.length}):`);
    for (const m of fresh) console.log(`  ${m.side === 'app' ? 'app only   ' : 'plugin only'}  ${m.file}:${m.line}  ${JSON.stringify(m.text)}`);
    console.log('Make the two the same, or, if the difference is forced (see tests/parity/README.md), add it to tests/parity/allowlist.json.');
  }
  if (stale.length || goneFiles.length) {
    failed = true;
    console.log(`\nOn tests/parity/allowlist.json but no longer found (${stale.length + goneFiles.length}): take them off.`);
    for (const e of stale) console.log(`  ${e.side}  ${JSON.stringify(e.text)}`);
    for (const f of goneFiles) console.log(`  file ${f.file}`);
  }
  if (!failed) console.log(`Parity check: the app and the plugin match (${allow.phrases.length} listed differences, ${allow.appFiles.length + allow.pluginFiles.length} one-sided files).`);
  return failed ? 1 : 0;
}

module.exports = { jsStrings, csStrings, phrases };
if (require.main === module) process.exit(main());
