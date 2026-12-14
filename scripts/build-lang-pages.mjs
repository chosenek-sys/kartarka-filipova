#!/usr/bin/env node
/**
 * Deterministic, idempotent generator for AI Zdenka's 15 localized pages,
 * geo-aware Czech root page (/index.html), English consent payload in /privacy.html,
 * and /sitemap.xml.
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
const CZECH_PRIVACY_LANGS = new Set(['cs', 'sk']);

function getPrivacyUrl(langCode) {
  return CZECH_PRIVACY_LANGS.has(langCode) ? '/soukromi.html' : '/privacy.html';
}

function applyPrivacyUrl(dict, privacyUrl) {
  if (privacyUrl === '/soukromi.html') return { ...dict };
  const mapped = {};
  for (const [k, v] of Object.entries(dict)) {
    mapped[k] = typeof v === 'string' && v.includes('href="/soukromi.html"')
      ? v.replaceAll('href="/soukromi.html"', `href="${privacyUrl}"`)
      : v;
  }
  return mapped;
}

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
  lines.push(`<link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/">`);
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

function buildRootGeoScript(languages) {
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

  return `<script>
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
  var search = window.location.search || '';
  var hash = window.location.hash || '';
  function doRedirect(code) {
    window.AIZ_REDIRECTING = true;
    window.location.replace('/' + code + '/' + search + hash);
    return 'redirect';
  }
  if (/[?&](?:purchase|subscription)=/.test(search)
      || hash.indexOf('access_token') !== -1
      || hash.indexOf('type=recovery') !== -1
      || /[#&]error(?:_code|_description)?=/.test(hash)) {
    window.AIZ_GEO_DECISION = Promise.resolve('stay');
    return;
  }
  var stored = null;
  try { stored = resolve(window.localStorage.getItem('aizdenka_lang')); } catch (e) {}
  if (!stored) {
    try { stored = resolve(window.sessionStorage.getItem('aizdenka_lang')); } catch (e) {}
  }
  if (stored) {
    window.AIZ_GEO_DECISION = Promise.resolve(stored === 'cs' ? 'stay' : doRedirect(stored));
    return;
  }
  var nav = (navigator.languages && navigator.languages.length)
    ? navigator.languages
    : (navigator.language ? [navigator.language] : []);
  var browserLang = null;
  for (var i = 0; i < nav.length; i++) {
    var match = resolve(nav[i]);
    if (match) { browserLang = match; break; }
  }
  if (browserLang === 'cs') {
    window.AIZ_GEO_DECISION = Promise.resolve('stay');
    return;
  }
  if (typeof window.fetch !== 'function') {
    window.AIZ_GEO_DECISION = Promise.resolve('stay');
    return;
  }
  var apiBase = (window.AIZ_CONFIG && window.AIZ_CONFIG.apiBase)
    || (['aizdenka.com', 'www.aizdenka.com'].indexOf(window.location.hostname) !== -1
      ? 'https://ai-api-amber.vercel.app'
      : window.location.origin);
  var targetLang = browserLang || 'en';
  var controller = typeof window.AbortController === 'function' ? new window.AbortController() : null;
  var fetchOpts = { method: 'GET', cache: 'no-store' };
  if (controller) fetchOpts.signal = controller.signal;
  window.AIZ_GEO_DECISION = new Promise(function (resolveDecision) {
    var settled = false;
    function finish(val) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveDecision(val);
    }
    var timer = setTimeout(function () {
      if (controller) {
        try { controller.abort(); } catch (e) {}
      }
      finish('stay');
    }, 1500);
    window.fetch(apiBase + '/api/verify?geo=1', fetchOpts)
      .then(function (res) {
        if (!res || res.status !== 200) return null;
        return res.json();
      })
      .then(function (data) {
        if (settled) return;
        var country = data && typeof data.country === 'string' ? data.country.trim().toUpperCase() : '';
        if (!country || country === 'CZ' || country === 'SK') {
          finish('stay');
          return;
        }
        finish(doRedirect(targetLang));
      })
      .catch(function () {
        finish('stay');
      });
  });
})();
</script>`;
}

function renderLangPage(template, lang, languages, dict, options = {}) {
  const isRoot = Boolean(options.isRoot);
  const privacyUrl = options.privacyUrl || getPrivacyUrl(lang.code);
  const canonicalUrl = isRoot ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}/${lang.code}/`;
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

  const rootGeoScript = isRoot ? buildRootGeoScript(languages) : '';

  const inlineScripts = [
    `<script id="i18n-meta" type="application/json">${safeJsonForScript({ lang: lang.code, privacyUrl, languages })}</script>`,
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
    .replaceAll('{{ROOT_GEO_SCRIPT}}\n', rootGeoScript ? `${rootGeoScript}\n` : '')
    .replaceAll('{{ROOT_GEO_SCRIPT}}', rootGeoScript)
    .replaceAll('{{INLINE_I18N_SCRIPTS}}', inlineScripts)
    .replaceAll('{{LANG_OPTIONS}}', buildLangOptions(languages, lang.code));

  out = applyTemplateI18n(out, dict);
  return out.replace(/\r\n/g, '\n');
}

function injectPrivacyConsent(privacyHtml, enDict) {
  const re = /<script id="i18n-consent" type="application\/json">[\s\S]*?<\/script>/;
  if (!re.test(privacyHtml)) {
    throw new Error('privacy.html is missing <script id="i18n-consent" type="application/json">...</script>');
  }
  const tag = `<script id="i18n-consent" type="application/json">${safeJsonForScript(buildConsentPayload(enDict))}</script>`;
  return privacyHtml.replace(re, () => tag).replace(/\r\n/g, '\n');
}

function renderSitemap(languages) {
  const alternates = [
    ...languages.map(
      (l) => `    <xhtml:link rel="alternate" hreflang="${escapeAttr(l.htmlLang)}" href="${SITE_ORIGIN}/${l.code}/"/>`
    ),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/"/>`,
  ].join('\n');

  const rootUrl = `  <url>
    <loc>${SITE_ORIGIN}/</loc>
${alternates}
  </url>`;

  const langUrls = languages.map(
    (l) => `  <url>
    <loc>${SITE_ORIGIN}/${l.code}/</loc>
${alternates}
  </url>`
  );

  const urls = [rootUrl, ...langUrls].join('\n');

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
  let csLang = null;
  let csMerged = null;
  let enMerged = null;

  for (const lang of languages) {
    const langDictPath = path.join(ROOT, 'i18n', `${lang.code}.json`);
    const langDict = fs.existsSync(langDictPath) ? readJson(langDictPath) : {};
    // Merge order: cs <- en <- lang (for cs itself, cs wins directly)
    const rawMerged = lang.code === 'cs'
      ? { ...csDict }
      : { ...csDict, ...enDict, ...langDict };
    const privacyUrl = getPrivacyUrl(lang.code);
    const merged = applyPrivacyUrl(rawMerged, privacyUrl);

    if (lang.code === 'cs') {
      csLang = lang;
      csMerged = merged;
    } else if (lang.code === 'en') {
      enMerged = merged;
    }

    const html = renderLangPage(template, lang, languages, merged, { isRoot: false, privacyUrl });
    outputs.set(path.join(ROOT, lang.code, 'index.html'), html);
  }

  if (!csLang || !csMerged) {
    throw new Error('languages.json must include "cs" for rendering the root index.html');
  }
  if (!enMerged) {
    throw new Error('languages.json must include "en" for rendering privacy.html consent payload');
  }

  outputs.set(
    path.join(ROOT, 'index.html'),
    renderLangPage(template, csLang, languages, csMerged, { isRoot: true, privacyUrl: '/soukromi.html' })
  );

  const privacyPath = path.join(ROOT, 'privacy.html');
  if (!fs.existsSync(privacyPath)) {
    throw new Error('privacy.html is missing');
  }
  const privacySrc = fs.readFileSync(privacyPath, 'utf8').replace(/\r\n/g, '\n');
  outputs.set(privacyPath, injectPrivacyConsent(privacySrc, enMerged));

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
