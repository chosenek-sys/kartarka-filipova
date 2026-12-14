#!/usr/bin/env node
/**
 * Validates AI Zdenka i18n catalog, dictionaries, placeholders, button/label lengths,
 * untranslated-copy leaks, translator comments, and generated page freshness.
 *
 * Usage:
 *   node scripts/check-i18n.mjs [--complete=cs,en]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const I18N_DIR = path.join(ROOT, 'i18n');

const EXPECTED_CODES = ['cs', 'sk', 'en', 'de', 'es', 'fr', 'it', 'pl', 'pt', 'zh', 'ar', 'ja', 'ru', 'ko', 'tr'];
const CZECH_PRIVACY_LANGS = new Set(['cs', 'sk']);
const NOTO_CODES = new Set(['ar', 'zh', 'ja', 'ko']);

// Keys whose values are legitimately identical to Czech across languages (brands, proper nouns, international terms).
// Per-language cognates: words that are genuinely the same as Czech in that language
// (Slovak shares much vocabulary with Czech). Checked by a person, key by key, 2026-12-08.
const IDENTICAL_TO_CS_BY_LANG = {
  pl: new Set([
    'cards.health.35',
    'cards.magic.50',
  ]),
  sk: new Set([
    'auth.new_password_confirm_placeholder',
    'auth.new_password_placeholder',
    'auth.password_confirm_placeholder',
    'auth.password_placeholder',
    'auth.reset_modal_title',
    'btn.mode_audio',
    'cards.health.14',
    'cards.health.18',
    'cards.health.21',
    'cards.health.22',
    'cards.health.23',
    'cards.health.25',
    'cards.health.28',
    'cards.health.29',
    'cards.health.3',
    'cards.health.35',
    'cards.health.36',
    'cards.health.40',
    'cards.health.42',
    'cards.health.45',
    'cards.health.52',
    'cards.health.9',
    'cards.magic.13',
    'cards.magic.16',
    'cards.magic.20',
    'cards.magic.26',
    'cards.magic.27',
    'cards.magic.28',
    'cards.magic.29',
    'cards.magic.32',
    'cards.magic.43',
    'cards.magic.46',
    'cards.magic.50',
    'cards.magic.6',
    'cards.magic.7',
    'cards.tarot.2',
    'cards.tarot.7',
    'label.assistant_role',
    'label.credits_fallback',
    'label.language_switcher',
    'label.sub_badge_cesta',
    'label.sub_past_due',
    'label.sub_tier_cesta',
    'purchase.pkg_test_label',
    'purchase.sub_valid_until',
  ]),
};

const IDENTICAL_TO_CS_WHITELIST = new Set([
  'label.brand',
  'label.zdenka_name',
  'label.logo_alt',
  'label.avatar_alt',
  'label.deck_tarot',
  'label.spread_tarot',
  'btn.admin',
  'btn.admin_title',
  'btn.mode_text',
  'auth.email_placeholder',
  'cards.magic.49', // Amulet
]);

function parseCompleteArg() {
  const arg = process.argv.find((a) => a.startsWith('--complete='));
  if (!arg) return new Set(['cs', 'en']);
  const raw = arg.slice('--complete='.length).trim();
  if (raw === 'all') return new Set(EXPECTED_CODES);
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

function readEmbeddedJson(html, id) {
  const re = new RegExp(`<script id="${id}" type="application/json">([\\s\\S]*?)</script>`);
  const m = html.match(re);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

function validatePrivacyAnchorHtml(val, expectedHref, label, errors) {
  if (typeof val !== 'string' || !val.includes(`<a href="${expectedHref}"`) || !val.includes('</a>')) {
    errors.push(`${label}: must contain a valid <a href="${expectedHref}"...>...</a> link`);
  }
  if (typeof val === 'string' && /<(?!\/?a(?:\s|>))|on[a-z]+\s*=|javascript:/i.test(val)) {
    errors.push(`${label}: contains disallowed HTML tag or attribute`);
  }
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function extractPlaceholders(str) {
  const set = new Set();
  const re = /\{([a-zA-Z0-9_]+)\}/g;
  let m;
  while ((m = re.exec(str)) !== null) {
    set.add(m[1]);
  }
  return [...set].sort();
}

function setsEqual(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function main() {
  const completeLangs = parseCompleteArg();
  const errors = [];
  const reports = [];

  // 1. Validate languages.json
  const languagesPath = path.join(I18N_DIR, 'languages.json');
  if (!fs.existsSync(languagesPath)) {
    console.error('FAIL: i18n/languages.json is missing');
    process.exit(1);
  }
  const languages = readJson(languagesPath);
  if (!Array.isArray(languages)) {
    errors.push('languages.json must be a JSON array');
  } else {
    const seenCodes = new Set();
    const seenAliases = new Map();

    for (const entry of languages) {
      if (!entry || typeof entry !== 'object') {
        errors.push('languages.json contains a non-object entry');
        continue;
      }
      const { code, nativeName, englishName, dir, htmlLang, intlLocale, ogLocale, fontFamily, voiceEnabled, aliases } = entry;
      if (typeof code !== 'string' || !/^[a-z]{2}$/.test(code)) {
        errors.push(`Invalid language code: ${JSON.stringify(code)}`);
        continue;
      }
      if (seenCodes.has(code)) errors.push(`Duplicate language code: ${code}`);
      seenCodes.add(code);

      if (typeof nativeName !== 'string' || !nativeName.trim()) errors.push(`${code}: missing nativeName`);
      if (typeof englishName !== 'string' || !englishName.trim()) errors.push(`${code}: missing englishName`);
      if (dir !== 'ltr' && dir !== 'rtl') errors.push(`${code}: dir must be 'ltr' or 'rtl'`);
      if (code === 'ar' && dir !== 'rtl') errors.push(`ar: dir must be 'rtl'`);
      if (code !== 'ar' && dir !== 'ltr') errors.push(`${code}: dir must be 'ltr'`);
      if (typeof htmlLang !== 'string' || !htmlLang.trim()) errors.push(`${code}: missing htmlLang`);
      if (typeof intlLocale !== 'string' || !intlLocale.trim()) {
        errors.push(`${code}: missing intlLocale`);
      } else {
        try {
          new Intl.DateTimeFormat(intlLocale);
        } catch (e) {
          errors.push(`${code}: invalid intlLocale "${intlLocale}" (${e.message})`);
        }
      }
      if (typeof ogLocale !== 'string' || !/^[a-z]{2}_[A-Z]{2}$/.test(ogLocale)) {
        errors.push(`${code}: invalid ogLocale "${ogLocale}"`);
      }
      if (NOTO_CODES.has(code)) {
        if (typeof fontFamily !== 'string' || !fontFamily.startsWith('Noto ')) {
          errors.push(`${code}: fontFamily must be a Noto font family name`);
        }
      } else if (fontFamily !== null) {
        errors.push(`${code}: fontFamily must be null (got ${JSON.stringify(fontFamily)})`);
      }
      if (typeof voiceEnabled !== 'boolean') errors.push(`${code}: voiceEnabled must be boolean`);
      if (!Array.isArray(aliases) || aliases.some((a) => typeof a !== 'string' || !a.trim())) {
        errors.push(`${code}: aliases must be an array of non-empty strings`);
      } else {
        for (const a of aliases) {
          const norm = a.toLowerCase().replace(/_/g, '-');
          if (seenAliases.has(norm) && seenAliases.get(norm) !== code) {
            errors.push(`Alias collision "${a}" between ${seenAliases.get(norm)} and ${code}`);
          }
          seenAliases.set(norm, code);
        }
      }
    }

    for (const expected of EXPECTED_CODES) {
      if (!seenCodes.has(expected)) errors.push(`languages.json missing expected code "${expected}"`);
    }
    if (seenCodes.size !== EXPECTED_CODES.length) {
      errors.push(`languages.json expected ${EXPECTED_CODES.length} languages, got ${seenCodes.size}`);
    }
  }

  // 2. Load master cs.json
  const csPath = path.join(I18N_DIR, 'cs.json');
  const csDict = readJson(csPath);
  const csKeys = Object.keys(csDict);
  const csKeySet = new Set(csKeys);

  for (const key of csKeys) {
    if (key.startsWith('_')) {
      errors.push(`cs.json must not contain comment key "${key}" (use i18n/comments.json)`);
    }
    if (typeof csDict[key] !== 'string' || csDict[key].trim().length === 0) {
      errors.push(`cs.json["${key}"] must be a non-empty string`);
    }
  }

  // 3. Validate comments.json if present
  const commentsPath = path.join(I18N_DIR, 'comments.json');
  if (fs.existsSync(commentsPath)) {
    const comments = readJson(commentsPath);
    for (const key of Object.keys(comments)) {
      if (!csKeySet.has(key)) {
        errors.push(`comments.json references unknown key "${key}"`);
      }
      if (typeof comments[key] !== 'string' || !comments[key].trim()) {
        errors.push(`comments.json["${key}"] must be a non-empty string`);
      }
    }
  }

  // 4. Validate every present dictionary + report all 15 languages
  const validCodes = new Set(Array.isArray(languages) ? languages.map((l) => l.code) : EXPECTED_CODES);
  const dictFiles = fs
    .readdirSync(I18N_DIR)
    .filter((f) => f.endsWith('.json') && f !== 'languages.json' && f !== 'comments.json');

  for (const file of dictFiles) {
    const code = file.slice(0, -'.json'.length);
    if (!validCodes.has(code)) {
      errors.push(`Unexpected dictionary file i18n/${file} not in languages.json`);
    }
  }

  for (const code of EXPECTED_CODES) {
    const dictPath = path.join(I18N_DIR, `${code}.json`);
    const isComplete = completeLangs.has(code);

    if (!fs.existsSync(dictPath)) {
      if (isComplete) {
        errors.push(`${code}: marked complete, but i18n/${code}.json is missing`);
      } else {
        reports.push(`  ${code}: 0/${csKeys.length} keys (missing dictionary; falls back to en)`);
      }
      continue;
    }

    const dict = readJson(dictPath);
    const keys = Object.keys(dict);
    const keySet = new Set(keys);

    const extra = keys.filter((k) => !csKeySet.has(k));
    const missing = csKeys.filter((k) => !keySet.has(k));

    for (const k of extra) {
      errors.push(`${code}.json: extra key "${k}" not in cs.json`);
    }
    if (missing.length > 0 && isComplete) {
      errors.push(`${code}.json: missing ${missing.length} key(s): ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? '...' : ''}`);
    }

    for (const k of keys) {
      if (!csKeySet.has(k)) continue;
      const val = dict[k];
      if (k.startsWith('_')) {
        errors.push(`${code}.json: must not contain comment key "${k}"`);
        continue;
      }
      if (typeof val !== 'string' || val.trim().length === 0) {
        errors.push(`${code}.json["${k}"]: must be a non-empty string`);
        continue;
      }

      const csVal = csDict[k];

      // Placeholder parity
      const csPh = extractPlaceholders(csVal);
      const valPh = extractPlaceholders(val);
      if (!setsEqual(csPh, valPh)) {
        errors.push(`${code}.json["${k}"]: placeholder mismatch (expected {${csPh.join(', ')}}, got {${valPh.join(', ')}})`);
      }

      // Safe HTML validation for *_html keys (source dictionaries link /soukromi.html;
      // build-lang-pages maps non-cs/sk built pages to /privacy.html)
      if (k.endsWith('_html')) {
        validatePrivacyAnchorHtml(val, '/soukromi.html', `${code}.json["${k}"]`, errors);
      }

      if (code !== 'cs') {
        // Untranslated value check
        if (val === csVal && !IDENTICAL_TO_CS_WHITELIST.has(k) && !(IDENTICAL_TO_CS_BY_LANG[code] && IDENTICAL_TO_CS_BY_LANG[code].has(k))) {
          errors.push(`${code}.json["${k}"]: value identical to cs ("${val}") — translate or whitelist if brand/cognate`);
        }

        // Length guard on btn.* and label.*
        if (k.startsWith('btn.') || k.startsWith('label.')) {
          const maxLen = Math.max(Math.ceil(csVal.length * 1.6), 28);
          if (val.length > maxLen) {
            errors.push(`${code}.json["${k}"]: length ${val.length} exceeds limit ${maxLen} (cs length ${csVal.length}: "${csVal}" -> "${val}")`);
          }
        }
      }
    }

    const status = isComplete ? 'complete' : 'partial';
    reports.push(`  ${code}: ${keys.length - extra.length}/${csKeys.length} keys (${status})`);
  }

  // 5. Verify generated pages are fresh
  try {
    execFileSync(process.execPath, [path.join(__dirname, 'build-lang-pages.mjs'), '--check'], {
      cwd: ROOT,
      stdio: 'pipe',
      encoding: 'utf8',
    });
  } catch (err) {
    errors.push(`Generated pages are stale:\n${(err.stderr || err.stdout || err.message).trim()}`);
  }

  // 6. Validate mapped privacy URLs in built pages (cs, sk, root -> /soukromi.html; others -> /privacy.html)
  const builtTargets = [
    { rel: 'index.html', expectedHref: '/soukromi.html' },
    ...EXPECTED_CODES.map((code) => ({
      rel: path.join(code, 'index.html'),
      expectedHref: CZECH_PRIVACY_LANGS.has(code) ? '/soukromi.html' : '/privacy.html',
    })),
  ];

  for (const target of builtTargets) {
    const filePath = path.join(ROOT, target.rel);
    if (!fs.existsSync(filePath)) continue;
    const html = fs.readFileSync(filePath, 'utf8');
    const meta = readEmbeddedJson(html, 'i18n-meta');
    const dict = readEmbeddedJson(html, 'i18n-dict');
    const consent = readEmbeddedJson(html, 'i18n-consent');
    if (!meta || meta.privacyUrl !== target.expectedHref) {
      errors.push(`${target.rel}: #i18n-meta privacyUrl must be "${target.expectedHref}"`);
    }
    if (!dict) {
      errors.push(`${target.rel}: missing or invalid #i18n-dict JSON`);
    } else {
      for (const k of Object.keys(dict)) {
        if (k.endsWith('_html')) {
          validatePrivacyAnchorHtml(dict[k], target.expectedHref, `${target.rel}#i18n-dict["${k}"]`, errors);
        }
      }
    }
    if (!consent) {
      errors.push(`${target.rel}: missing or invalid #i18n-consent JSON`);
    } else {
      validatePrivacyAnchorHtml(consent.bannerHtml, target.expectedHref, `${target.rel}#i18n-consent.bannerHtml`, errors);
    }
  }

  const privacyPagePath = path.join(ROOT, 'privacy.html');
  if (!fs.existsSync(privacyPagePath)) {
    errors.push('privacy.html is missing');
  } else {
    const privacyHtml = fs.readFileSync(privacyPagePath, 'utf8');
    const privacyConsent = readEmbeddedJson(privacyHtml, 'i18n-consent');
    if (!privacyConsent) {
      errors.push('privacy.html: missing or invalid #i18n-consent JSON');
    } else {
      validatePrivacyAnchorHtml(privacyConsent.bannerHtml, '/privacy.html', 'privacy.html#i18n-consent.bannerHtml', errors);
    }
  }

  console.log(`check-i18n summary (${csKeys.length} source keys, complete=[${[...completeLangs].join(',')}]):`);
  for (const r of reports) console.log(r);

  if (errors.length > 0) {
    console.error(`\nFAIL (${errors.length} error(s)):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  console.log('\ncheck-i18n: ALL CHECKS PASSED');
}

main();
