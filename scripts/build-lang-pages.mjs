#!/usr/bin/env node
/**
 * Deterministic, idempotent generator for AI Zdenka's 15 localized pages,
 * root language-detection page (/index.html), and /sitemap.xml.
 *
 * Usage:
 *   node scripts/build-lang-pages.mjs         # write all generated files
 *   node scripts/build-lang-pages.mjs --check # exit 1 if any generated file is stale or missing
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SITE_ORIGIN = 'https://aizdenka.com';

const isCheck = process.argv.includes('--check');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function setHtmlAttr(attrStr, attrName, value) {
  const escaped = escapeAttr(value);
  const re = new RegExp(`(\\s${attrName}=")[^"]*(")`);
  if (re.test(attrStr)) {
    return attrStr.replace(re, (_, p1, p2) => p1 + escaped + p2);
  }
  return `${attrStr} ${attrName}="${escaped}"`;
}

function buildHreflangLinks(languages) {
  const lines = languages.map(
    (l) => `<link rel="alternate" hreflang="${escapeAttr(l.htmlLang)}" href="${SITE_ORIGIN}/${l.code}/">`
  );
  lines.push(`<link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/en/">`);
  return lines.join('\n');
}

function buildLangOptions(languages, activeCode) {
  return languages
    .map((l) => {
      const isCurrent = l.code === activeCode;
      const label = isCurrent ? `✓ ${l.nativeName}` : l.nativeName;
      const sel = isCurrent ? ' selected' : '';
      return `<option value="${escapeAttr(l.code)}" lang="${escapeAttr(l.htmlLang)}"${sel}>${escapeHtml(label)}</option>`;
    })
    .join('');
}

function buildConsentPayload(dict) {
  return {
    bannerAriaLabel: dict['consent.banner_aria_label'],
    bannerHtml: dict['consent.banner_html'],
    rejectBtn: dict['btn.consent_reject'],
    acceptBtn: dict['btn.consent_accept'],
    settingsAriaLabel: dict['consent.settings_aria_label'],
    closeAriaLabel: dict['label.close'],
    settingsTitle: dict['consent.settings_title'],
    settingsLead: dict['consent.settings_lead'],
    settingsQuestion: dict['consent.settings_question'],
    stateYes: dict['consent.state_yes'],
    stateNo: dict['consent.state_no'],
    stateUndecided: dict['consent.state_undecided'],
    offBtn: dict['btn.consent_off'],
    onBtn: dict['btn.consent_on'],
  };
}

function applyTemplateI18n(html, dict) {
  // 1. Update attributes on opening tags that carry data-i18n-* attribute markers
  const attrMappings = [
    ['data-i18n-placeholder', 'placeholder'],
    ['data-i18n-title', 'title'],
    ['data-i18n-aria-label', 'aria-label'],
    ['data-i18n-alt', 'alt'],
    ['data-i18n-current-label', 'data-current-label'],
  ];

  html = html.replace(/<([a-zA-Z][a-zA-Z0-9-]*)(\s[^>]*?)>/g, (full, tag, attrs) => {
    let updatedAttrs = attrs;
    for (const [dataAttr, targetAttr] of attrMappings) {
      const re = new RegExp(`\\b${dataAttr}="([^"]+)"`);
      const m = updatedAttrs.match(re);
      if (m) {
        const key = m[1];
        if (!(key in dict)) {
          throw new Error(`Missing dictionary key "${key}" referenced by ${dataAttr}`);
        }
        updatedAttrs = setHtmlAttr(updatedAttrs, targetAttr, dict[key]);
      }
    }
    return `<${tag}${updatedAttrs}>`;
  });

  // 2. Pre-render textContent for data-i18n="key" (leaf elements)
  html = html.replace(
    /<([a-zA-Z][a-zA-Z0-9-]*)([^>]*\bdata-i18n="([^"]+)"[^>]*)>([^<]*)<\/\1>/g,
    (full, tag, attrs, key) => {
      if (!(key in dict)) {
        throw new Error(`Missing dictionary key "${key}" referenced by data-i18n`);
      }
      return `<${tag}${attrs}>${escapeHtml(dict[key])}</${tag}>`;
    }
  );

  // 3. Pre-render innerHTML for data-i18n-html="key"
  html = html.replace(
    /<([a-zA-Z][a-zA-Z0-9-]*)([^>]*\bdata-i18n-html="([^"]+)"[^>]*)>([\s\S]*?)<\/\1>/g,
    (full, tag, attrs, key) => {
      if (!(key in dict)) {
        throw new Error(`Missing dictionary key "${key}" referenced by data-i18n-html`);
      }
      return `<${tag}${attrs}>${dict[key]}</${tag}>`;
    }
  );

  return html;
}

function renderLangPage(template, lang, languages, dict) {
  const canonicalUrl = `${SITE_ORIGIN}/${lang.code}/`;
  const hreflangs = buildHreflangLinks(languages);
  const headTags = [
    `<link rel="canonical" href="${canonicalUrl}">`,
    hreflangs,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escapeAttr(dict['meta.og_title'])}">`,
    `<meta property="og:description" content="${escapeAttr(dict['meta.og_description'])}">`,
    `<meta property="og:locale" content="${escapeAttr(lang.ogLocale)}">`,
    `<meta property="og:url" content="${canonicalUrl}">`,
    `<meta property="og:image" content="${SITE_ORIGIN}/images/logo.jpg">`,
  ].join('\n');

  const localeFontLink = lang.fontFamily
    ? `<link href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(lang.fontFamily).replace(/%20/g, '+')}:wght@300;400;500;600;700&display=swap" rel="stylesheet">`
    : '';

  const inlineScripts = [
    `<script id="i18n-meta" type="application/json">${safeJsonForScript({ lang: lang.code, languages })}</script>`,
    `<script id="i18n-dict" type="application/json">${safeJsonForScript(dict)}</script>`,
    `<script id="i18n-consent" type="application/json">${safeJsonForScript(buildConsentPayload(dict))}</script>`,
  ].join('\n');

  let out = template
    .replaceAll('{{HTML_LANG}}', escapeAttr(lang.htmlLang))
    .replaceAll('{{DIR}}', escapeAttr(lang.dir))
    .replaceAll('{{LANG_CODE}}', escapeAttr(lang.code))
    .replaceAll('{{META_TITLE}}', escapeHtml(dict['meta.title']))
    .replaceAll('{{META_DESCRIPTION}}', escapeAttr(dict['meta.description']))
    .replaceAll('{{HEAD_I18N_TAGS}}', headTags)
    .replaceAll('{{LOCALE_FONT_LINK}}\n', localeFontLink ? `${localeFontLink}\n` : '')
    .replaceAll('{{LOCALE_FONT_LINK}}', localeFontLink)
    .replaceAll('{{INLINE_I18N_SCRIPTS}}', inlineScripts)
    .replaceAll('{{LANG_OPTIONS}}', buildLangOptions(languages, lang.code));

  out = applyTemplateI18n(out, dict);
  return out.replace(/\r\n/g, '\n');
}

function renderRootIndex(languages) {
  const supported = languages.map((l) => l.code);
  const aliasMap = {};
  for (const l of languages) {
    aliasMap[l.code.toLowerCase()] = l.code;
    if (l.htmlLang) {
      aliasMap[l.htmlLang.toLowerCase().replace(/_/g, '-')] = l.code;
    }
    for (const a of l.aliases || []) {
      aliasMap[a.toLowerCase().replace(/_/g, '-')] = l.code;
    }
  }

  const hreflangs = buildHreflangLinks(languages);
  const noscriptLinks = languages
    .map(
      (l) =>
        `      <li><a href="/${l.code}/" hreflang="${escapeAttr(l.htmlLang)}" lang="${escapeAttr(l.htmlLang)}" dir="${escapeAttr(l.dir)}">${escapeHtml(l.nativeName)}</a></li>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>AI Zdenka</title>
<meta name="description" content="AI Zdenka – Personal Guidance &amp; Support">
${hreflangs}
<script>
(function () {
  var SUPPORTED = ${safeJsonForScript(supported)};
  var ALIASES = ${safeJsonForScript(aliasMap)};
  function resolve(tag) {
    if (!tag || typeof tag !== 'string') return null;
    var norm = tag.trim().toLowerCase().replace(/_/g, '-');
    if (!norm) return null;
    if (Object.prototype.hasOwnProperty.call(ALIASES, norm)) return ALIASES[norm];
    var primary = norm.split('-')[0];
    if (SUPPORTED.indexOf(primary) !== -1) return primary;
    return null;
  }
  var chosen = null;
  try {
    chosen = resolve(window.localStorage.getItem('aizdenka_lang'));
  } catch (e) {}
  if (!chosen) {
    try {
      chosen = resolve(window.sessionStorage.getItem('aizdenka_lang'));
    } catch (e) {}
  }
  if (!chosen) {
    var nav = (navigator.languages && navigator.languages.length)
      ? navigator.languages
      : (navigator.language ? [navigator.language] : []);
    for (var i = 0; i < nav.length; i++) {
      var match = resolve(nav[i]);
      if (match) { chosen = match; break; }
    }
  }
  var code = chosen || 'en';
  window.location.replace('/' + code + '/' + window.location.search + window.location.hash);
})();
</script>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;background:#F5F0EB;color:#3D2B1F;margin:0;padding:2rem;display:flex;justify-content:center}
  main{max-width:480px;width:100%;text-align:center}
  h1{color:#6B3A2A;margin-bottom:1rem}
  ul{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:.6rem}
  a{display:block;padding:.65rem .8rem;background:#fff;border:1px solid rgba(107,58,42,.18);border-radius:10px;color:#6B3A2A;text-decoration:none;font-weight:500}
  a:hover{border-color:#6B3A2A;background:#FDF8F3}
</style>
</head>
<body>
<noscript>
  <main>
    <h1>AI Zdenka</h1>
    <ul>
${noscriptLinks}
    </ul>
  </main>
</noscript>
</body>
</html>
`;
}

function renderSitemap(languages) {
  const alternates = [
    ...languages.map(
      (l) => `    <xhtml:link rel="alternate" hreflang="${escapeAttr(l.htmlLang)}" href="${SITE_ORIGIN}/${l.code}/"/>`
    ),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/en/"/>`,
  ].join('\n');

  const urls = languages
    .map(
      (l) => `  <url>
    <loc>${SITE_ORIGIN}/${l.code}/</loc>
${alternates}
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}

function main() {
  const languages = readJson(path.join(ROOT, 'i18n', 'languages.json'));
  const csDict = readJson(path.join(ROOT, 'i18n', 'cs.json'));
  const enDict = readJson(path.join(ROOT, 'i18n', 'en.json'));
  const template = fs.readFileSync(path.join(ROOT, 'app.template.html'), 'utf8').replace(/\r\n/g, '\n');

  const outputs = new Map();

  for (const lang of languages) {
    const langDictPath = path.join(ROOT, 'i18n', `${lang.code}.json`);
    const langDict = fs.existsSync(langDictPath) ? readJson(langDictPath) : {};
    // Merge order: cs <- en <- lang (for cs itself, cs wins directly)
    const merged = lang.code === 'cs'
      ? { ...csDict }
      : { ...csDict, ...enDict, ...langDict };

    const html = renderLangPage(template, lang, languages, merged);
    outputs.set(path.join(ROOT, lang.code, 'index.html'), html);
  }

  outputs.set(path.join(ROOT, 'index.html'), renderRootIndex(languages));
  outputs.set(path.join(ROOT, 'sitemap.xml'), renderSitemap(languages));

  if (isCheck) {
    const stale = [];
    for (const [filePath, expected] of outputs) {
      if (!fs.existsSync(filePath)) {
        stale.push(`${path.relative(ROOT, filePath)} (missing)`);
        continue;
      }
      const actual = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
      if (actual !== expected) {
        stale.push(`${path.relative(ROOT, filePath)} (stale)`);
      }
    }
    if (stale.length > 0) {
      console.error('Generated i18n files are out of date:');
      for (const s of stale) console.error(`  - ${s}`);
      console.error('Run: node scripts/build-lang-pages.mjs');
      process.exit(1);
    }
    console.log(`build-lang-pages --check: OK (${outputs.size} files up to date)`);
    return;
  }

  let written = 0;
  for (const [filePath, content] of outputs) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const existing = fs.existsSync(filePath)
      ? fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n')
      : null;
    if (existing !== content) {
      fs.writeFileSync(filePath, content, 'utf8');
      written++;
    }
  }
  console.log(`build-lang-pages: generated ${outputs.size} files (${written} updated)`);
}

main();
