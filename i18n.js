/**
 * Runtime i18n helper for AI Zdenka.
 * Loaded after config.js and before consent-v2.js and app-v2.js.
 *
 * Reads the inlined per-page dictionary (#i18n-dict) and catalog metadata (#i18n-meta),
 * exposes window.AIZ_I18N, and runs one applyI18n() pass on DOM ready.
 * Switching language navigates to /<code>/ (no live re-render).
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'aizdenka_lang';

  function readJsonScript(id) {
    var el = document.getElementById(id);
    if (!el || !el.textContent) return null;
    try {
      return JSON.parse(el.textContent);
    } catch (e) {
      return null;
    }
  }

  var dict = readJsonScript('i18n-dict') || {};
  var meta = readJsonScript('i18n-meta') || {};
  var languages = Array.isArray(meta.languages) ? meta.languages : [];

  // Build normalized lookup maps for exact codes, htmlLang values, and aliases
  var byCode = {};
  var aliasMap = {};
  for (var i = 0; i < languages.length; i++) {
    var entry = languages[i];
    if (!entry || !entry.code) continue;
    var codeLower = String(entry.code).toLowerCase();
    byCode[codeLower] = entry;
    aliasMap[codeLower] = entry.code;
    if (entry.htmlLang) {
      aliasMap[String(entry.htmlLang).toLowerCase().replace(/_/g, '-')] = entry.code;
    }
    if (Array.isArray(entry.aliases)) {
      for (var j = 0; j < entry.aliases.length; j++) {
        aliasMap[String(entry.aliases[j]).toLowerCase().replace(/_/g, '-')] = entry.code;
      }
    }
  }

  function resolveLanguage(tag) {
    if (!tag || typeof tag !== 'string') return null;
    var norm = tag.trim().toLowerCase().replace(/_/g, '-');
    if (!norm) return null;
    if (Object.prototype.hasOwnProperty.call(aliasMap, norm)) return aliasMap[norm];
    var primary = norm.split('-')[0];
    if (Object.prototype.hasOwnProperty.call(byCode, primary)) return byCode[primary].code;
    return null;
  }

  var docEl = document.documentElement;
  var rawLang = (meta && meta.lang)
    || (docEl && docEl.dataset && docEl.dataset.lang)
    || (docEl && docEl.lang)
    || 'cs';
  var lang = resolveLanguage(rawLang) || 'cs';
  var language = byCode[lang] || {
    code: lang,
    nativeName: lang,
    englishName: lang,
    dir: (docEl && docEl.dir === 'rtl') ? 'rtl' : 'ltr',
    htmlLang: (docEl && docEl.lang) || lang,
    intlLocale: lang === 'cs' ? 'cs-CZ' : 'en-US',
    ogLocale: lang === 'cs' ? 'cs_CZ' : 'en_US',
    fontFamily: null,
    voiceEnabled: true,
    aliases: [],
  };
  var dir = language.dir || (docEl && docEl.dir) || 'ltr';
  var privacyUrl = (meta && typeof meta.privacyUrl === 'string' && meta.privacyUrl)
    ? meta.privacyUrl
    : '/soukromi.html';

  function has(key) {
    return Object.prototype.hasOwnProperty.call(dict, key);
  }

  function t(key, params) {
    var template = has(key) ? dict[key] : key;
    if (!params || typeof template !== 'string') return template;
    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, function (match, name) {
      return Object.prototype.hasOwnProperty.call(params, name) && params[name] !== undefined && params[name] !== null
        ? String(params[name])
        : match;
    });
  }

  function formatDate(date, options) {
    if (date === null || date === undefined || date === '') return '';
    var d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat(language.intlLocale || lang, options).format(d);
    } catch (e) {
      try {
        return d.toLocaleDateString();
      } catch (e2) {
        return '';
      }
    }
  }

  function formatNumber(value, options) {
    var num = Number(value);
    if (isNaN(num)) return String(value);
    try {
      return new Intl.NumberFormat(language.intlLocale || lang, options).format(num);
    } catch (e) {
      return String(num);
    }
  }

  // An explicit choice lives in localStorage; sessionStorage is a fallback for browsers that block
  // localStorage, so an explicit switch is never undone by the account language in the same session.
  function getStoredLanguage() {
    var stores = ['localStorage', 'sessionStorage'];
    for (var i = 0; i < stores.length; i++) {
      try {
        var found = resolveLanguage(window[stores[i]].getItem(STORAGE_KEY));
        if (found) return found;
      } catch (e) { /* storage disabled / private mode */ }
    }
    return null;
  }

  function setStoredLanguage(code) {
    var resolved = resolveLanguage(code);
    if (!resolved) return;
    try { window.localStorage.setItem(STORAGE_KEY, resolved); } catch (e) { /* blocked */ }
    try { window.sessionStorage.setItem(STORAGE_KEY, resolved); } catch (e) { /* blocked */ }
  }

  function applyElement(el) {
    if (!el || el.nodeType !== 1) return;
    var key;
    if ((key = el.getAttribute('data-i18n')) && has(key)) {
      el.textContent = t(key);
    }
    if ((key = el.getAttribute('data-i18n-html')) && has(key)) {
      el.innerHTML = t(key);
    }
    if ((key = el.getAttribute('data-i18n-placeholder')) && has(key)) {
      el.setAttribute('placeholder', t(key));
    }
    if ((key = el.getAttribute('data-i18n-title')) && has(key)) {
      el.setAttribute('title', t(key));
    }
    if ((key = el.getAttribute('data-i18n-aria-label')) && has(key)) {
      el.setAttribute('aria-label', t(key));
    }
    if ((key = el.getAttribute('data-i18n-alt')) && has(key)) {
      el.setAttribute('alt', t(key));
    }
    if ((key = el.getAttribute('data-i18n-current-label')) && has(key)) {
      el.setAttribute('data-current-label', t(key));
    }
  }

  function applyI18n(root) {
    var scope = root || document;
    if (!scope || !scope.querySelectorAll) return;
    if (scope.nodeType === 1) applyElement(scope);
    var nodes = scope.querySelectorAll(
      '[data-i18n],[data-i18n-html],[data-i18n-placeholder],[data-i18n-title],[data-i18n-aria-label],[data-i18n-alt],[data-i18n-current-label]'
    );
    for (var k = 0; k < nodes.length; k++) {
      applyElement(nodes[k]);
    }
  }

  window.AIZ_I18N = Object.freeze({
    lang: lang,
    dir: dir,
    privacyUrl: privacyUrl,
    language: Object.freeze(Object.assign({}, language)),
    languages: languages,
    t: t,
    has: has,
    formatDate: formatDate,
    formatNumber: formatNumber,
    resolveLanguage: resolveLanguage,
    getStoredLanguage: getStoredLanguage,
    setStoredLanguage: setStoredLanguage,
    applyI18n: applyI18n,
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { applyI18n(document); });
  } else {
    applyI18n(document);
  }
})();
