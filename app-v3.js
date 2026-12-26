'use strict';

// ============ CONFIG ============
// Per host: production on aizdenka.com, staging elsewhere (config.js).
const API_BASE = window.AIZ_CONFIG.apiBase;
const SUPABASE_URL = window.AIZ_CONFIG.supabaseUrl;
const SUPABASE_ANON_KEY = window.AIZ_CONFIG.supabaseAnonKey;

let supabaseClient = null;

// ============ I18N HELPERS ============
const I18N = window.AIZ_I18N;
function t(key, params) {
  return I18N ? I18N.t(key, params) : key;
}
function currentLang() {
  return I18N ? I18N.lang : 'cs';
}
function resolveServerError(body, fallbackKey) {
  if (body && typeof body.code === 'string' && body.code) {
    const codeKey = 'errors.' + body.code;
    if (I18N && I18N.has(codeKey)) return t(codeKey);
  }
  // Server texts are Czech: show them only on the Czech page, otherwise the localized fallback.
  const czechPage = !I18N || I18N.lang === 'cs';
  if (czechPage && body && typeof body.error === 'string' && body.error) return body.error;
  if (czechPage && body && typeof body.message === 'string' && body.message) return body.message;
  return t(fallbackKey);
}

let responseMode = 'text';
let modeLockedForConversation = false;
let conversationHistory = [];
let isGenerating = false;
let currentConversationId = null;
let isAdmin = false;

// ============ HEALTH CARD DATA ============
// Card names come from the i18n dictionary (cards.health.<id>); only images stay here.
const CARD_IMAGE_BASE = '/images/karty_zdravi/';
const CARD_DATA = {
  1: { image: CARD_IMAGE_BASE + '0.webp' },
  2: { image: CARD_IMAGE_BASE + '1.webp' },
  3: { image: CARD_IMAGE_BASE + '2.webp' },
  4: { image: CARD_IMAGE_BASE + '3.webp' },
  5: { image: CARD_IMAGE_BASE + '4.webp' },
  6: { image: CARD_IMAGE_BASE + '5.webp' },
  7: { image: CARD_IMAGE_BASE + '6.webp' },
  8: { image: CARD_IMAGE_BASE + '7.webp' },
  9: { image: CARD_IMAGE_BASE + '8.webp' },
  10: { image: CARD_IMAGE_BASE + '9.webp' },
  11: { image: CARD_IMAGE_BASE + '10.webp' },
  12: { image: CARD_IMAGE_BASE + '11.webp' },
  13: { image: CARD_IMAGE_BASE + '12.webp' },
  14: { image: CARD_IMAGE_BASE + '13.webp' },
  15: { image: CARD_IMAGE_BASE + '14.webp' },
  16: { image: CARD_IMAGE_BASE + '15.webp' },
  17: { image: CARD_IMAGE_BASE + '16.webp' },
  18: { image: CARD_IMAGE_BASE + '17.webp' },
  19: { image: CARD_IMAGE_BASE + '18.webp' },
  20: { image: CARD_IMAGE_BASE + '19.webp' },
  21: { image: CARD_IMAGE_BASE + '20.webp' },
  22: { image: CARD_IMAGE_BASE + '21.webp' },
  23: { image: CARD_IMAGE_BASE + '22.webp' },
  24: { image: CARD_IMAGE_BASE + '23.webp' },
  25: { image: CARD_IMAGE_BASE + '24.webp' },
  26: { image: CARD_IMAGE_BASE + '25.webp' },
  27: { image: CARD_IMAGE_BASE + '26.webp' },
  28: { image: CARD_IMAGE_BASE + '27.webp' },
  29: { image: CARD_IMAGE_BASE + '28.webp' },
  30: { image: CARD_IMAGE_BASE + '29.webp' },
  31: { image: CARD_IMAGE_BASE + '30.webp' },
  32: { image: CARD_IMAGE_BASE + '31.webp' },
  33: { image: CARD_IMAGE_BASE + '32.webp' },
  34: { image: CARD_IMAGE_BASE + '33.webp' },
  35: { image: CARD_IMAGE_BASE + '34.webp' },
  36: { image: CARD_IMAGE_BASE + '35.webp' },
  37: { image: CARD_IMAGE_BASE + '36.webp' },
  38: { image: CARD_IMAGE_BASE + '37.webp' },
  39: { image: CARD_IMAGE_BASE + '38.webp' },
  40: { image: CARD_IMAGE_BASE + '39.webp' },
  41: { image: CARD_IMAGE_BASE + '40.webp' },
  42: { image: CARD_IMAGE_BASE + '41.webp' },
  43: { image: CARD_IMAGE_BASE + '42.webp' },
  44: { image: CARD_IMAGE_BASE + '43.webp' },
  45: { image: CARD_IMAGE_BASE + '44.webp' },
  46: { image: CARD_IMAGE_BASE + '45.webp' },
  47: { image: CARD_IMAGE_BASE + '46.webp' },
  48: { image: CARD_IMAGE_BASE + '47.webp' },
  49: { image: CARD_IMAGE_BASE + '48.webp' },
  50: { image: CARD_IMAGE_BASE + '49.webp' },
  51: { image: CARD_IMAGE_BASE + '52.webp' },
  52: { image: CARD_IMAGE_BASE + '53.webp' },
  53: { image: CARD_IMAGE_BASE + '57.webp' },
  54: { image: CARD_IMAGE_BASE + '55.webp' },
  55: { image: CARD_IMAGE_BASE + '56.webp' },
  56: { image: CARD_IMAGE_BASE + 'zlazy.webp' },
  57: { image: CARD_IMAGE_BASE + 'zlucnik.webp' },
};

// ============ SIMPLE MARKDOWN RENDERER ============
// Converts **bold** and *italic* to HTML while escaping everything else (XSS-safe)
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function renderSimpleMarkdown(text) {
  let html = escapeHtml(text);
  // **bold** → <strong>bold</strong>
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // *italic* → <em>italic</em> (but not inside <strong> tags already)
  html = html.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<em>$1</em>');
  return html;
}

const CARD_POSITION_KEYS = ['label.pos_past', 'label.pos_present', 'label.pos_future'];
// Supports both old format [CARD:N:name] and new [CARD:deck:N:name] (exactly 3 capture groups)
const CARD_MARKER_REGEX = /\[CARD:(?:(health|magic|tarot):)?(\d+):([^\]]+)\]/g;
// Deck offer written by the assistant: [DECK_OFFER:magic,tarot] or [DECK_OFFER:magic,tarot,health]
const DECK_OFFER_REGEX = /\[DECK_OFFER:([a-z,\s]+)\]\n?/gi;
// Written by the assistant when it needs one more detail (e.g. the date of birth) before a reading;
// the server reads it from the history, the visitor never sees it.
const AWAIT_DRAW_REGEX = /\[AWAIT_DRAW:\s*[a-z]+\s*\]\n?/gi;

// Magic map card images — hosted on GitHub Pages alongside health cards
const MAGIC_MAP_IMAGE_BASE = '/images/karty_mapy/';
const MAGIC_MAP_DATA = {
  1: { image: MAGIC_MAP_IMAGE_BASE + '1.jpg' },
  2: { image: MAGIC_MAP_IMAGE_BASE + '2.jpg' },
  3: { image: MAGIC_MAP_IMAGE_BASE + '3.jpg' },
  4: { image: MAGIC_MAP_IMAGE_BASE + '4.jpg' },
  5: { image: MAGIC_MAP_IMAGE_BASE + '5.jpg' },
  6: { image: MAGIC_MAP_IMAGE_BASE + '6.jpg' },
  7: { image: MAGIC_MAP_IMAGE_BASE + '7.jpg' },
  8: { image: MAGIC_MAP_IMAGE_BASE + '8.jpg' },
  9: { image: MAGIC_MAP_IMAGE_BASE + '9.jpg' },
  10: { image: MAGIC_MAP_IMAGE_BASE + '10.jpg' },
  11: { image: MAGIC_MAP_IMAGE_BASE + '11.jpg' },
  12: { image: MAGIC_MAP_IMAGE_BASE + '12.jpg' },
  13: { image: MAGIC_MAP_IMAGE_BASE + '13.jpg' },
  14: { image: MAGIC_MAP_IMAGE_BASE + '14.jpg' },
  15: { image: MAGIC_MAP_IMAGE_BASE + '15.jpg' },
  16: { image: MAGIC_MAP_IMAGE_BASE + '16.jpg' },
  17: { image: MAGIC_MAP_IMAGE_BASE + '17.jpg' },
  18: { image: MAGIC_MAP_IMAGE_BASE + '18.jpg' },
  19: { image: MAGIC_MAP_IMAGE_BASE + '19.jpg' },
  20: { image: MAGIC_MAP_IMAGE_BASE + '20.jpg' },
  21: { image: MAGIC_MAP_IMAGE_BASE + '21.jpg' },
  22: { image: MAGIC_MAP_IMAGE_BASE + '22.jpg' },
  23: { image: MAGIC_MAP_IMAGE_BASE + '23.jpg' },
  24: { image: MAGIC_MAP_IMAGE_BASE + '24.jpg' },
  25: { image: MAGIC_MAP_IMAGE_BASE + '25.jpg' },
  26: { image: MAGIC_MAP_IMAGE_BASE + '26.jpg' },
  27: { image: MAGIC_MAP_IMAGE_BASE + '27.jpg' },
  28: { image: MAGIC_MAP_IMAGE_BASE + '28.jpg' },
  29: { image: MAGIC_MAP_IMAGE_BASE + '29.jpg' },
  30: { image: MAGIC_MAP_IMAGE_BASE + '30.jpg' },
  31: { image: MAGIC_MAP_IMAGE_BASE + '31.jpg' },
  32: { image: MAGIC_MAP_IMAGE_BASE + '32.jpg' },
  33: { image: MAGIC_MAP_IMAGE_BASE + '33.jpg' },
  34: { image: MAGIC_MAP_IMAGE_BASE + '34.jpg' },
  35: { image: MAGIC_MAP_IMAGE_BASE + '35.jpg' },
  36: { image: MAGIC_MAP_IMAGE_BASE + '36.jpg' },
  37: { image: MAGIC_MAP_IMAGE_BASE + '37.jpg' },
  38: { image: MAGIC_MAP_IMAGE_BASE + '38.jpg' },
  39: { image: MAGIC_MAP_IMAGE_BASE + '39.jpg' },
  40: { image: MAGIC_MAP_IMAGE_BASE + '40.jpg' },
  41: { image: MAGIC_MAP_IMAGE_BASE + '41.jpg' },
  42: { image: MAGIC_MAP_IMAGE_BASE + '42.jpg' },
  43: { image: MAGIC_MAP_IMAGE_BASE + '43.jpg' },
  44: { image: MAGIC_MAP_IMAGE_BASE + '44.jpg' },
  45: { image: MAGIC_MAP_IMAGE_BASE + '45.jpg' },
  46: { image: MAGIC_MAP_IMAGE_BASE + '46.jpg' },
  47: { image: MAGIC_MAP_IMAGE_BASE + '47.jpg' },
  48: { image: MAGIC_MAP_IMAGE_BASE + '48.jpg' },
  49: { image: MAGIC_MAP_IMAGE_BASE + '49.jpg' },
  50: { image: MAGIC_MAP_IMAGE_BASE + '50.jpg' },
  51: { image: MAGIC_MAP_IMAGE_BASE + '51.jpg' },
  52: { image: MAGIC_MAP_IMAGE_BASE + '52.jpg' },
  53: { image: MAGIC_MAP_IMAGE_BASE + '53.jpg' },
  54: { image: MAGIC_MAP_IMAGE_BASE + '54.jpg' },
};

// Tarot (third deck). Card names come from i18n (cards.tarot.<id>); images live under
// /images/karty_tarot/ (if any image fails to load, the named fallback face is shown instead).
const TAROT_IMAGE_BASE = '/images/karty_tarot/';
const TAROT_DATA = {
  1: { image: TAROT_IMAGE_BASE + '1.webp' },
  2: { image: TAROT_IMAGE_BASE + '2.webp' },
  3: { image: TAROT_IMAGE_BASE + '3.webp' },
  4: { image: TAROT_IMAGE_BASE + '4.webp' },
  5: { image: TAROT_IMAGE_BASE + '5.webp' },
  6: { image: TAROT_IMAGE_BASE + '6.webp' },
  7: { image: TAROT_IMAGE_BASE + '7.webp' },
  8: { image: TAROT_IMAGE_BASE + '8.webp' },
  9: { image: TAROT_IMAGE_BASE + '9.webp' },
  10: { image: TAROT_IMAGE_BASE + '10.webp' },
  11: { image: TAROT_IMAGE_BASE + '11.webp' },
  12: { image: TAROT_IMAGE_BASE + '12.webp' },
  13: { image: TAROT_IMAGE_BASE + '13.webp' },
  14: { image: TAROT_IMAGE_BASE + '14.webp' },
  15: { image: TAROT_IMAGE_BASE + '15.webp' },
  16: { image: TAROT_IMAGE_BASE + '16.webp' },
  17: { image: TAROT_IMAGE_BASE + '17.webp' },
  18: { image: TAROT_IMAGE_BASE + '18.webp' },
  19: { image: TAROT_IMAGE_BASE + '19.webp' },
  20: { image: TAROT_IMAGE_BASE + '20.webp' },
  21: { image: TAROT_IMAGE_BASE + '21.webp' },
  22: { image: TAROT_IMAGE_BASE + '22.webp' },
  23: { image: TAROT_IMAGE_BASE + '23.webp' },
  24: { image: TAROT_IMAGE_BASE + '24.webp' },
  25: { image: TAROT_IMAGE_BASE + '25.webp' },
  26: { image: TAROT_IMAGE_BASE + '26.webp' },
  27: { image: TAROT_IMAGE_BASE + '27.webp' },
  28: { image: TAROT_IMAGE_BASE + '28.webp' },
  29: { image: TAROT_IMAGE_BASE + '29.webp' },
  30: { image: TAROT_IMAGE_BASE + '30.webp' },
  31: { image: TAROT_IMAGE_BASE + '31.webp' },
  32: { image: TAROT_IMAGE_BASE + '32.webp' },
  33: { image: TAROT_IMAGE_BASE + '33.webp' },
  34: { image: TAROT_IMAGE_BASE + '34.webp' },
  35: { image: TAROT_IMAGE_BASE + '35.webp' },
  36: { image: TAROT_IMAGE_BASE + '36.webp' },
  37: { image: TAROT_IMAGE_BASE + '37.webp' },
  38: { image: TAROT_IMAGE_BASE + '38.webp' },
  39: { image: TAROT_IMAGE_BASE + '39.webp' },
  40: { image: TAROT_IMAGE_BASE + '40.webp' },
  41: { image: TAROT_IMAGE_BASE + '41.webp' },
  42: { image: TAROT_IMAGE_BASE + '42.webp' },
  43: { image: TAROT_IMAGE_BASE + '43.webp' },
  44: { image: TAROT_IMAGE_BASE + '44.webp' },
  45: { image: TAROT_IMAGE_BASE + '45.webp' },
  46: { image: TAROT_IMAGE_BASE + '46.webp' },
  47: { image: TAROT_IMAGE_BASE + '47.webp' },
  48: { image: TAROT_IMAGE_BASE + '48.webp' },
  49: { image: TAROT_IMAGE_BASE + '49.webp' },
  50: { image: TAROT_IMAGE_BASE + '50.webp' },
  51: { image: TAROT_IMAGE_BASE + '51.webp' },
  52: { image: TAROT_IMAGE_BASE + '52.webp' },
  53: { image: TAROT_IMAGE_BASE + '53.webp' },
  54: { image: TAROT_IMAGE_BASE + '54.webp' },
  55: { image: TAROT_IMAGE_BASE + '55.webp' },
  56: { image: TAROT_IMAGE_BASE + '56.webp' },
  57: { image: TAROT_IMAGE_BASE + '57.webp' },
  58: { image: TAROT_IMAGE_BASE + '58.webp' },
  59: { image: TAROT_IMAGE_BASE + '59.webp' },
  60: { image: TAROT_IMAGE_BASE + '60.webp' },
  61: { image: TAROT_IMAGE_BASE + '61.webp' },
  62: { image: TAROT_IMAGE_BASE + '62.webp' },
  63: { image: TAROT_IMAGE_BASE + '63.webp' },
  64: { image: TAROT_IMAGE_BASE + '64.webp' },
  65: { image: TAROT_IMAGE_BASE + '65.webp' },
  66: { image: TAROT_IMAGE_BASE + '66.webp' },
  67: { image: TAROT_IMAGE_BASE + '67.webp' },
  68: { image: TAROT_IMAGE_BASE + '68.webp' },
  69: { image: TAROT_IMAGE_BASE + '69.webp' },
  70: { image: TAROT_IMAGE_BASE + '70.webp' },
  71: { image: TAROT_IMAGE_BASE + '71.webp' },
  72: { image: TAROT_IMAGE_BASE + '72.webp' },
  73: { image: TAROT_IMAGE_BASE + '73.webp' },
  74: { image: TAROT_IMAGE_BASE + '74.webp' },
  75: { image: TAROT_IMAGE_BASE + '75.webp' },
  76: { image: TAROT_IMAGE_BASE + '76.webp' },
  77: { image: TAROT_IMAGE_BASE + '77.webp' },
  78: { image: TAROT_IMAGE_BASE + '78.webp' },
};

// One registry for everything that differs per deck.
const DECKS = {
  health: { nameKey: 'label.deck_health', spreadLabelKey: 'label.spread_health', chipIcon: '💊', fallbackIcon: '🃏', cardClass: null, backClass: null, data: CARD_DATA },
  magic: { nameKey: 'label.deck_magic', spreadLabelKey: 'label.spread_magic', chipIcon: '🗺️', fallbackIcon: '🗺️', cardClass: 'magic-card', backClass: 'magic-back', data: MAGIC_MAP_DATA },
  tarot: { nameKey: 'label.deck_tarot', spreadLabelKey: 'label.spread_tarot', chipIcon: '🔮', fallbackIcon: '🔮', cardClass: 'tarot-card', backClass: 'tarot-back', data: TAROT_DATA },
};

/** Deck settings for a marker's deck; old markers without a deck are health cards. */
function deckOf(deckType) {
  return DECKS[deckType] || DECKS.health;
}

function getCardName(deckType, cardId, fallbackName) {
  const normalizedDeck = DECKS[deckType] ? deckType : 'health';
  const key = `cards.${normalizedDeck}.${cardId}`;
  if (I18N && I18N.has(key)) return t(key);
  return fallbackName || '';
}

/** Decks offered by a [DECK_OFFER:...] marker in an assistant message, or null. */
function parseDeckOffer(text) {
  DECK_OFFER_REGEX.lastIndex = 0;
  const match = DECK_OFFER_REGEX.exec(text || '');
  DECK_OFFER_REGEX.lastIndex = 0;
  if (!match) return null;
  const decks = [...new Set(match[1].split(',').map(d => d.trim().toLowerCase()).filter(d => Object.prototype.hasOwnProperty.call(DECKS, d)))];
  return decks.length ? decks : null;
}

/** Clickable deck chips under an offer; a chip sends the deck name with a structured deck. */
function buildDeckChips(decks) {
  const wrap = document.createElement('div');
  wrap.className = 'suggestions card-suggestions deck-chips';
  for (const key of decks) {
    const chip = document.createElement('div');
    chip.className = 'suggestion suggestion-card deck-chip';
    chip.dataset.deck = key;
    chip.textContent = `${DECKS[key].chipIcon} ${t(DECKS[key].nameKey)}`;
    chip.addEventListener('click', () => sendSuggestion(chip));
    wrap.appendChild(chip);
  }
  return wrap;
}

// ============ UUID GENERATION ============
function generateUUID() {
  return crypto.randomUUID();
}

// ============ AUTH ============
async function getAccessToken() {
  if (!supabaseClient) return null;
  let { data: { session } } = await supabaseClient.auth.getSession();
  if (session?.access_token) return session.access_token;
  const { data: refreshed } = await supabaseClient.auth.refreshSession();
  return refreshed?.session?.access_token || null;
}

let chatInitialized = false;
let isPasswordRecovery = window.location.hash.includes('type=recovery');

function maybeRedirectToAccountLanguage(user) {
  if (isPasswordRecovery || document.getElementById('passwordResetModal')) return false;
  if (!I18N || I18N.getStoredLanguage()) return false;
  const accountLang = I18N.resolveLanguage(user?.user_metadata?.language);
  if (accountLang && accountLang !== I18N.lang) {
    window.location.replace('/' + accountLang + '/' + window.location.search + window.location.hash);
    return true;
  }
  return false;
}

async function initAuth() {
  // Check URL hash for Supabase auth errors (expired links, invalid OTP, etc.)
  checkUrlHashErrors();

  // Register listener before getSession() so PASSWORD_RECOVERY / SIGNED_IN events
  // emitted during Supabase's initial URL-token exchange are never missed.
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && session) {
      isPasswordRecovery = true;
      // User clicked the password reset link in their email
      showPasswordResetModal();
      return;
    }
    if (event === 'SIGNED_IN' && session) {
      // During password recovery the reset dialog owns the screen: no chat, no language redirect.
      if (isPasswordRecovery) return;
      if (maybeRedirectToAccountLanguage(session.user)) return;
      if (!chatInitialized) {
        showChat(session.user);
        chatInitialized = true;
      }
    } else if (event === 'SIGNED_OUT') {
      chatInitialized = false;
      isPasswordRecovery = false;
      showAuthScreen();
    }
    // TOKEN_REFRESHED and repeat SIGNED_IN events are ignored
  });

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session && !chatInitialized) {
    if (maybeRedirectToAccountLanguage(session.user)) return;
    if (!isPasswordRecovery) {
      showChat(session.user);
      chatInitialized = true;
    }
  } else if (!session) {
    showAuthScreen();
  }
}
/**
 * Parse Supabase error params from URL hash and display a localized message.
 * Supabase redirects with hash fragments like:
 *   #error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired
 */
function checkUrlHashErrors() {
  const hash = window.location.hash;
  if (!hash || !hash.includes('error=')) return;

  const params = new URLSearchParams(hash.substring(1));
  const errorCode = params.get('error_code') || params.get('error') || '';

  const ERROR_KEYS = {
    'otp_expired': 'auth.err_otp_expired',
    'access_denied': 'auth.err_access_denied',
    'otp_disabled': 'auth.err_otp_invalid',
    'validation_failed': 'auth.err_otp_invalid',
  };

  const message = t(ERROR_KEYS[errorCode] || 'auth.err_link_invalid');

  // Show error on auth screen after a brief delay (DOM may not be ready yet)
  setTimeout(() => {
    const errorEl = document.getElementById('authError');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.style.color = '';
    }
  }, 100);

  // Clean URL hash so refreshing doesn't re-show the error
  history.replaceState(null, '', window.location.pathname + window.location.search);
}

function parseDob(raw) {
  const m = raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const year = parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

async function handleLogin() {
  // On the root page the app starts only after the country check (up to 1.5 s); ignore early clicks.
  if (!supabaseClient) return;
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const errorEl = document.getElementById('authError');
  errorEl.textContent = '';

  if (!email || !password) {
    errorEl.textContent = t('auth.err_missing_credentials');
    return;
  }

  setAuthLoading(true);
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  setAuthLoading(false);

  if (error) {
    errorEl.textContent = t('auth.err_invalid_credentials');
  }
}

async function handleRegister() {
  // On the root page the app starts only after the country check (up to 1.5 s); ignore early clicks.
  if (!supabaseClient) return;
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const passwordConfirm = document.getElementById('authPasswordConfirm').value;
  const firstName = document.getElementById('authFirstName').value.trim();
  const lastName = document.getElementById('authLastName')?.value.trim() || '';
  const dobRaw = document.getElementById('authDob')?.value.trim() || '';
  const gdprConsent = document.getElementById('authGdpr')?.checked || false;
  const errorEl = document.getElementById('authError');
  errorEl.textContent = '';
  errorEl.style.color = '';

  if (!firstName) {
    errorEl.textContent = t('auth.err_missing_first_name');
    return;
  }
  if (!email || !password) {
    errorEl.textContent = t('auth.err_missing_credentials');
    return;
  }
  if (password.length < 6) {
    errorEl.textContent = t('auth.err_password_short');
    return;
  }
  if (password !== passwordConfirm) {
    errorEl.textContent = t('auth.err_password_mismatch');
    return;
  }
  if (!dobRaw) {
    errorEl.textContent = t('auth.err_missing_dob');
    return;
  }
  const dob = parseDob(dobRaw);
  if (!dob) {
    errorEl.textContent = t('auth.err_dob_format');
    return;
  }
  if (!gdprConsent) {
    errorEl.textContent = t('auth.err_gdpr_required');
    return;
  }

  setAuthLoading(true);
  const lang = currentLang();
  const displayName = lastName ? `${firstName} ${lastName}` : firstName;
  const { data, error } = await supabaseClient.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: window.location.origin + '/' + lang + '/',
      data: {
        display_name: displayName,
        first_name: firstName,
        last_name: lastName || null,
        date_of_birth: dob || null,
        language: lang,
      },
    },
  });
  setAuthLoading(false);

  console.log('SignUp result:', { data, error });

  if (error) {
    console.error('Registration error:', error.message, error.status, error);
    if (error.message?.includes('already registered') || error.message?.includes('already been registered')) {
      errorEl.textContent = t('auth.err_already_registered');
    } else if (error.message?.includes('rate limit') || error.status === 429) {
      errorEl.textContent = t('auth.err_rate_limit');
    } else if (error.message?.includes('email') && error.message?.includes('not authorized')) {
      errorEl.textContent = t('auth.err_email_not_authorized');
    } else {
      errorEl.textContent = t('auth.err_register_failed', { reason: error.message || t('auth.err_unknown') });
    }
  } else if (data?.user?.identities?.length === 0) {
    errorEl.textContent = t('auth.err_already_registered');
  } else {
    errorEl.style.color = '#22c55e';
    errorEl.textContent = t('auth.register_success');

    // Micro-conversion — shows where people drop out between landing and first purchase.
    if (window.aizTrack) {
      window.aizTrack.ga('sign_up', { method: 'email' });
      window.aizTrack.meta('CompleteRegistration', { content_category: 'aizdenka' });
    }

    // Disable form to prevent re-submission
    document.getElementById('authFirstName').disabled = true;
    const lastNameEl = document.getElementById('authLastName');
    if (lastNameEl) lastNameEl.disabled = true;
    const dobEl = document.getElementById('authDob');
    if (dobEl) dobEl.disabled = true;
    document.getElementById('authEmail').disabled = true;
    document.getElementById('authPassword').disabled = true;
    document.getElementById('authPasswordConfirm').disabled = true;
    document.getElementById('registerBtn').disabled = true;
    document.getElementById('registerBtn').textContent = t('btn.registered');
  }
}

async function handleLogout() {
  await supabaseClient.auth.signOut();
}

async function handleForgotPassword() {
  // On the root page the app starts only after the country check (up to 1.5 s); ignore early clicks.
  if (!supabaseClient) return;
  const email = document.getElementById('authEmail').value.trim();
  const errorEl = document.getElementById('authError');
  const forgotBtn = document.getElementById('forgotPasswordBtn') || document.querySelector('[onclick="handleForgotPassword()"]');
  if (!email) {
    errorEl.textContent = t('auth.err_forgot_no_email');
    return;
  }
  // Disable button immediately to prevent multiple clicks
  if (forgotBtn) {
    forgotBtn.disabled = true;
    forgotBtn.textContent = t('btn.sending');
  }
  errorEl.textContent = '';
  errorEl.style.color = '';
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + '/' + currentLang() + '/',
  });
  if (!error) {
    errorEl.style.color = '#22c55e';
    errorEl.textContent = t('auth.forgot_sent');
    // Keep button disabled for 30s to prevent spam
    setTimeout(() => {
      if (forgotBtn) {
        forgotBtn.disabled = false;
        forgotBtn.textContent = t('btn.forgot_password');
      }
    }, 30000);
  } else {
    errorEl.textContent = t('auth.err_forgot_failed');
    if (forgotBtn) {
      forgotBtn.disabled = false;
      forgotBtn.textContent = t('btn.forgot_password');
    }
  }
}

function showPasswordResetModal() {
  const existing = document.getElementById('passwordResetModal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'passwordResetModal';
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-card" style="max-width:420px">
      <h3 style="margin-bottom:1rem;text-align:center">${escapeHtml(t('auth.reset_modal_title'))}</h3>
      <input type="password" class="auth-input" id="newPassword" placeholder="${escapeHtml(t('auth.new_password_placeholder'))}" autocomplete="new-password" style="margin-bottom:.6rem">
      <input type="password" class="auth-input" id="newPasswordConfirm" placeholder="${escapeHtml(t('auth.new_password_confirm_placeholder'))}" autocomplete="new-password" style="margin-bottom:.8rem">
      <button type="button" class="btn-enter" onclick="submitNewPassword()" id="resetSubmitBtn">${escapeHtml(t('btn.reset_password_submit'))}</button>
      <div class="auth-error" id="resetError" style="margin-top:.5rem"></div>
    </div>
  `;
  document.body.appendChild(modal);
}

async function submitNewPassword() {
  const password = document.getElementById('newPassword').value;
  const confirm = document.getElementById('newPasswordConfirm').value;
  const errorEl = document.getElementById('resetError');
  const btn = document.getElementById('resetSubmitBtn');
  errorEl.textContent = '';
  errorEl.style.color = '';

  if (!password || password.length < 6) {
    errorEl.textContent = t('auth.err_password_short');
    return;
  }
  if (password !== confirm) {
    errorEl.textContent = t('auth.err_password_mismatch');
    return;
  }

  btn.disabled = true;
  const { error } = await supabaseClient.auth.updateUser({ password });
  btn.disabled = false;

  if (!error) {
    errorEl.style.color = '#22c55e';
    errorEl.textContent = t('auth.password_changed');
    isPasswordRecovery = false;
    setTimeout(() => {
      const modal = document.getElementById('passwordResetModal');
      if (modal) modal.remove();
      if (window.location.hash) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }, 1500);
  } else {
    errorEl.textContent = t('auth.err_password_change_failed', { reason: error.message || t('auth.err_unknown') });
  }
}

function setAuthLoading(loading) {
  const btns = document.querySelectorAll('.auth-screen .btn-enter');
  btns.forEach(btn => { btn.disabled = loading; });
}

function toggleAuthMode() {
  const registerFields = document.getElementById('registerFields');
  const loginBtn = document.getElementById('loginBtn');
  const registerBtn = document.getElementById('registerBtn');
  const toggleLink = document.getElementById('authToggle');
  const confirmField = document.getElementById('authPasswordConfirm');
  const errorEl = document.getElementById('authError');

  // Re-enable all fields (may have been disabled after successful registration)
  document.getElementById('authFirstName').disabled = false;
  const lastNameEl = document.getElementById('authLastName');
  if (lastNameEl) lastNameEl.disabled = false;
  const dobEl = document.getElementById('authDob');
  if (dobEl) dobEl.disabled = false;
  document.getElementById('authEmail').disabled = false;
  document.getElementById('authPassword').disabled = false;
  confirmField.disabled = false;
  registerBtn.disabled = false;
  registerBtn.textContent = t('btn.register');
  errorEl.textContent = '';
  errorEl.style.color = '';

  const isRegister = registerFields.classList.toggle('hidden');

  if (!isRegister) {
    loginBtn.classList.add('hidden');
    registerBtn.classList.remove('hidden');
    confirmField.classList.remove('hidden');
    toggleLink.textContent = t('auth.toggle_to_login');
  } else {
    loginBtn.classList.remove('hidden');
    registerBtn.classList.add('hidden');
    confirmField.classList.add('hidden');
    confirmField.value = '';
    toggleLink.textContent = t('auth.toggle_to_register');
  }
}

// ============ MOBILE SIDEBAR ============
function toggleSidebar() {
  const sidebar = document.querySelector('.chat-sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (!sidebar || !overlay) return;
  const isOpen = sidebar.classList.toggle('open');
  if (isOpen) {
    overlay.classList.add('active');
  } else {
    overlay.classList.remove('active');
  }
}

function closeSidebarIfMobile() {
  if (window.innerWidth <= 768) {
    const sidebar = document.querySelector('.chat-sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('active');
  }
}

// ============ UI TRANSITIONS ============
function showAuthScreen() {
  document.getElementById('authScreen').classList.remove('hidden');
  document.getElementById('chatApp').classList.add('hidden');

  // Clear all user state to prevent data leak between sessions
  currentConversationId = null;
  conversationHistory = [];
  isGenerating = false;
  typewriterReset();
  // The next account must not see tier prices in this one's currency.
  cachedSubscription = null;
  heldTierCurrency = null;
  renderPrices();

  // Clear DOM
  document.getElementById('chatMessages').innerHTML = '';
  const listEl = document.getElementById('conversationList');
  if (listEl) listEl.innerHTML = '';

  // Reset session stats
  sessionStats.totalInputTokens = 0;
  sessionStats.totalOutputTokens = 0;
  sessionStats.totalTtsChars = 0;
  sessionStats.messageCount = 0;
  sessionStats.creditBalance = null;

  // Reset auth form
  document.getElementById('authError').textContent = '';
  document.getElementById('authError').style.color = '';
}

function showChat(user) {
  document.getElementById('authScreen').classList.add('hidden');
  document.getElementById('chatApp').classList.remove('hidden');

  const userNameEl = document.getElementById('userName');
  if (userNameEl) {
    userNameEl.textContent = user.email;
    // The visible text is the address, so on its own a screen reader announces only
    // "user@example.com, button" with no hint that it opens privacy settings. title is
    // not a dependable label, so name the control explicitly.
    userNameEl.setAttribute('aria-label', t('chat.privacy_aria_label', { email: user.email }));
  }

  // Admin detection
  isAdmin = user.app_metadata?.role === 'admin';
  const adminLink = document.getElementById('adminLink');
  if (adminLink) {
    adminLink.classList.toggle('hidden', !isAdmin);
  }

  // A visitor usually decides on cookies before logging in, so the decision was made
  // while there was no account to attach it to. Push it now. Undecided is deliberately
  // not synced — that is not the same as a refusal.
  // Safe to replay on every login: the server keeps whichever decision is newer, so a
  // second device holding a stale "granted" cannot undo a withdrawal made elsewhere.
  if (window.aizConsent && window.aizConsent.decided()) {
    syncConsentToServer(window.aizConsent.granted(), window.aizConsent.decidedAt());
  }

  // Start fresh with welcome screen
  startNewConversation();

  fetchCredits();
  loadSubscription();
  loadConversationList();

  // Check if returning from Stripe checkout
  handlePurchaseReturn();
  handleSubscriptionReturn();

  document.getElementById('chatInput').focus();
}

// ============ CONVERSATIONS ============
async function loadConversationList() {
  const token = await getAccessToken();
  if (!token) return;

  try {
    const res = await fetch(`${API_BASE}/api/conversations`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = await res.json();
    renderConversationList(data.conversations || []);
  } catch (err) {
    console.error('Failed to load conversations:', err);
  }
}

function renderConversationList(conversations) {
  const listEl = document.getElementById('conversationList');
  if (!listEl) return;

  listEl.innerHTML = '';
  for (const conv of conversations) {
    const item = document.createElement('div');
    item.className = 'conv-item';
    if (conv.id === currentConversationId) item.classList.add('active');
    item.dataset.id = conv.id;

    const titleSpan = document.createElement('span');
    titleSpan.className = 'conv-title';
    titleSpan.textContent = conv.title || t('label.new_consultation');

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'conv-delete';
    deleteBtn.textContent = '✕';
    deleteBtn.onclick = (e) => { e.stopPropagation(); deleteConversation(conv.id); };

    item.appendChild(titleSpan);
    item.appendChild(deleteBtn);
    item.onclick = () => loadConversation(conv.id);
    listEl.appendChild(item);
  }
}

async function loadConversation(conversationId) {
  closeSidebarIfMobile();
  const token = await getAccessToken();
  if (!token) return;

  try {
    const res = await fetch(`${API_BASE}/api/conversations?id=${conversationId}`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = await res.json();

    currentConversationId = conversationId;
    conversationHistory = (data.messages || []).map(m => ({ role: m.role, content: m.content }));

    // Update title bar
    updateTitleBar(data.conversation?.title || t('label.new_consultation'));

    // Re-render messages
    const container = document.getElementById('chatMessages');
    container.innerHTML = '';
    if (data.messages?.length) {
      for (const msg of data.messages) {
        const msgDiv = addMessage(msg.role, msg.content);
        if (msg.role === 'assistant') {
          if (msg.audio_path) {
            const audioContainer = document.createElement('div');
            audioContainer.id = 'audioContainer-' + msg.id;
            const timeEl = msgDiv.querySelector('.msg-time');
            const cardContainer = msgDiv.querySelector('.card-reading-container');
            msgDiv.insertBefore(audioContainer, cardContainer || timeEl);
            loadStoredAudio(audioContainer, msg.audio_path);
            msgDiv.classList.add('voice-only');
          }
        }
      }
    } else {
      showWelcome();
    }

    // Lock mode if conversation already has messages
    if (data.messages?.length) {
      const hasAudio = data.messages.some(m => m.audio_path);
      setMode(hasAudio ? 'audio' : 'text');
      lockMode();
    } else {
      unlockMode();
    }

    // Update sidebar active state
    document.querySelectorAll('.conv-item').forEach(el => {
      el.classList.toggle('active', el.dataset.id === conversationId);
    });
  } catch (err) {
    console.error('Failed to load conversation:', err);
  }
}

async function deleteConversation(conversationId) {
  const token = await getAccessToken();
  if (!token) return;

  try {
    await fetch(`${API_BASE}/api/conversations?id=${conversationId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` },
    });

    if (conversationId === currentConversationId) {
      startNewConversation();
    }
    loadConversationList();
  } catch (err) {
    console.error('Failed to delete conversation:', err);
  }
}

function startNewConversation() {
  closeSidebarIfMobile();
  currentConversationId = generateUUID();
  conversationHistory = [];
  unlockMode();
  setMode('text');
  const container = document.getElementById('chatMessages');
  container.innerHTML = '';
  showWelcome();
  updateTitleBar(t('label.new_consultation'));
  document.querySelectorAll('.conv-item').forEach(el => el.classList.remove('active'));
}

function updateTitleBar(title) {
  const el = document.getElementById('convTitleText');
  if (el) el.textContent = title;
}

function addReplayButton(messageDiv, text) {
  const cleanText = stripCardMarkers(text);
  const btn = document.createElement('button');
  btn.className = 'btn-replay';
  btn.textContent = t('btn.replay_audio');
  btn.onclick = async () => {
    btn.disabled = true;
    btn.textContent = t('btn.generating');
    const audioContainer = document.createElement('div');
    audioContainer.id = 'audioContainer-' + Date.now();
    messageDiv.insertBefore(audioContainer, messageDiv.querySelector('.msg-time'));
    await generateAudio(cleanText, audioContainer);
    btn.remove();
  };
  const timeEl = messageDiv.querySelector('.msg-time');
  if (timeEl) messageDiv.insertBefore(btn, timeEl);
}

async function autoTitleConversation(userText) {
  // Generate a short title from the first user message
  const title = userText.length > 50 ? userText.substring(0, 47) + '...' : userText;
  const token = await getAccessToken();
  if (!token || !currentConversationId) return;

  updateTitleBar(title);

  try {
    await fetch(`${API_BASE}/api/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        id: currentConversationId,
        title: title,
      }),
    });
  } catch (err) {
    console.error('Failed to update conversation title:', err);
  }
}

function showWelcome() {
  const container = document.getElementById('chatMessages');
  container.innerHTML = `
    <div class="welcome-msg">
      <div class="icon">✨</div>
      <h3>${escapeHtml(t('chat.welcome_title'))}</h3>
      <p>${escapeHtml(t('chat.welcome_body'))}</p>

      <div class="welcome-section">
        <div class="welcome-section-title">${escapeHtml(t('chat.welcome_section_ask'))}</div>
        <div class="suggestions">
          <div class="suggestion" onclick="sendSuggestion(this)">${escapeHtml(t('chat.suggestion_1'))}</div>
          <div class="suggestion" onclick="sendSuggestion(this)">${escapeHtml(t('chat.suggestion_2'))}</div>
          <div class="suggestion" onclick="sendSuggestion(this)">${escapeHtml(t('chat.suggestion_3'))}</div>
          <div class="suggestion" onclick="sendSuggestion(this)">${escapeHtml(t('chat.suggestion_4'))}</div>
        </div>
      </div>

      <div class="welcome-section">
        <div class="welcome-section-title">${escapeHtml(t('chat.welcome_section_cards'))}</div>
        <div class="suggestions card-suggestions">
          <div class="suggestion suggestion-card" data-deck="magic" onclick="sendSuggestion(this)">${escapeHtml(t('chat.suggestion_card_magic'))}</div>
          <div class="suggestion suggestion-card" data-deck="tarot" onclick="sendSuggestion(this)">${escapeHtml(t('chat.suggestion_card_tarot'))}</div>
          <div class="suggestion suggestion-card" data-deck="health" onclick="sendSuggestion(this)">${escapeHtml(t('chat.suggestion_card_health'))}</div>
          <div class="suggestion suggestion-card" data-intent="reading" onclick="sendSuggestion(this)">${escapeHtml(t('chat.suggestion_card_any'))}</div>
        </div>
      </div>
    </div>`;
}

// ============ SESSION TRACKING ============
const sessionStats = {
  totalInputTokens: 0, totalOutputTokens: 0, totalTtsChars: 0, messageCount: 0,
  creditBalance: null, totalEarned: null,
};

function updateCreditDisplay() {
  const el = document.getElementById('userCredits');
  if (!el || sessionStats.creditBalance === null) return;
  const balance = sessionStats.creditBalance;
  el.textContent = `💎 ${balance}`;
  // Warn/danger thresholds based on initial 30 credits
  el.classList.toggle('warn', balance <= 7 && balance > 3);
  el.classList.toggle('danger', balance <= 3);
}



// ============ TYPEWRITER ENGINE ============
const typewriterState = { buffer: '', rendered: '', animFrameId: null, bubbleEl: null };

function typewriterAppend(text) {
  typewriterState.buffer += text;
  if (!typewriterState.animFrameId) {
    typewriterState.animFrameId = requestAnimationFrame(typewriterDrain);
  }
}

function typewriterDrain() {
  const state = typewriterState;
  if (state.buffer.length === 0) { state.animFrameId = null; return; }
  const backlog = state.buffer.length;
  const chunkSize = backlog > 200 ? 150 : backlog > 50 ? 8 : 2;
  const chunk = state.buffer.slice(0, chunkSize);
  state.buffer = state.buffer.slice(chunkSize);
  state.rendered += chunk;
  if (state.bubbleEl) {
    state.bubbleEl.innerHTML = renderSimpleMarkdown(state.rendered);
    document.getElementById('chatMessages').scrollTop = document.getElementById('chatMessages').scrollHeight;
  }
  state.animFrameId = requestAnimationFrame(typewriterDrain);
}

function typewriterReset() {
  if (typewriterState.animFrameId) cancelAnimationFrame(typewriterState.animFrameId);
  typewriterState.buffer = '';
  typewriterState.rendered = '';
  typewriterState.animFrameId = null;
  typewriterState.bubbleEl = null;
}

function typewriterFlush() {
  if (typewriterState.animFrameId) cancelAnimationFrame(typewriterState.animFrameId);
  typewriterState.rendered += typewriterState.buffer;
  typewriterState.buffer = '';
  typewriterState.animFrameId = null;
  if (typewriterState.bubbleEl) {
    // Apply markdown formatting now that streaming is complete
    typewriterState.bubbleEl.innerHTML = renderSimpleMarkdown(typewriterState.rendered);
    typewriterState.bubbleEl.classList.remove('streaming');
  }
}

// ============ CREDITS ============
async function fetchCredits() {
  const token = await getAccessToken();
  if (!token) return;

  try {
    const response = await fetch(`${API_BASE}/api/credits`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!response.ok) return;
    const data = await response.json();

    // Virtual credit balance (primary display)
    if (data.userCredits) {
      sessionStats.creditBalance = data.userCredits.balance;
      sessionStats.totalEarned = data.userCredits.total_earned;
      updateCreditDisplay();
    } else {
      // Fallback for old backend that doesn't return userCredits yet
      const el = document.getElementById('userCredits');
      if (el) el.textContent = t('label.credits_fallback');
    }
  } catch (err) {
    console.error('Credits fetch error:', err);
  }
}

// ============ CREDIT ARROW HINT ============
function showCreditArrowHint() {
  // Remove any existing arrow
  const existing = document.querySelector('.credit-arrow-hint');
  if (existing) existing.remove();

  const btn = document.getElementById('creditBuyBtn');
  if (!btn) return;

  // Add pulsing glow to the button
  btn.style.animation = 'creditBtnPulse 1.2s ease-in-out infinite';

  // Create the arrow element
  const arrow = document.createElement('div');
  arrow.className = 'credit-arrow-hint';
  arrow.innerHTML = `<div class="arrow-icon">☝️</div><div class="arrow-label">${escapeHtml(t('label.click_here'))}</div>`;
  btn.appendChild(arrow);

  // Auto-remove after 6 seconds
  const removeHint = () => {
    arrow.remove();
    btn.style.animation = '';
  };
  setTimeout(removeHint, 6000);

  // Also remove on button click (the button's onclick already opens the modal)
  btn.addEventListener('click', removeHint, { once: true });
}

// ============ CREDIT PURCHASE ============

// ====== Prices: Zdenka's Stripe holds a fixed amount per currency (GET /api/purchase) ======
// Each language shows one currency and sends it with the purchase, so the amount on the page is
// the amount charged. Languages not listed show CZK. The static HTML holds the CZK prices; they
// stay (and CZK is charged) until the live ones load.
const PAGE_CURRENCY = {
  de: 'eur', fr: 'eur', it: 'eur', es: 'eur', sk: 'eur', ru: 'eur', tr: 'eur',
  en: 'usd', ar: 'usd', pl: 'pln', pt: 'brl', zh: 'cny', ja: 'jpy', ko: 'krw',
};
const STATIC_PRICES_CZK = {
  small: 39000, medium: 89000, large: 199000,
  svetlo: 55000, cesta: 149000, zmena: 280000,
};

/** What each card shows right now: { currency, amount } in Stripe's minor units. */
const shownPrices = {};
for (const role of Object.keys(STATIC_PRICES_CZK)) {
  shownPrices[role] = { currency: 'czk', amount: STATIC_PRICES_CZK[role] };
}
let priceItems = null;
// A currency Stripe holds this customer to, learned from a refused tier purchase.
let heldTierCurrency = null;

/** Digits after the decimal point of a currency: 2 for EUR, 0 for JPY and KRW. */
function currencyDigits(currency) {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
}

/** Stripe minor units to the number people read: 1690 EUR is 16.9, 2900 JPY is 2900. */
function majorAmount(amountMinor, currency) {
  return amountMinor / 10 ** currencyDigits(currency);
}

/** Whole price in the page language, always Latin digits: "16,90 €", "US$17.90", "¥2,900". */
function formatPrice(amountMinor, currency, lang) {
  const value = majorAmount(amountMinor, currency);
  // The Arabic format puts "US$" after the number, where right-to-left text turns it into "$US".
  const text = new Intl.NumberFormat(lang === 'ar' ? 'en' : lang, {
    style: 'currency',
    currency,
    numberingSystem: 'latn',
    useGrouping: 'always',
    minimumFractionDigits: Number.isInteger(value) ? 0 : currencyDigits(currency),
  }).format(value);
  // A bare "$" is ambiguous (Canada, Australia, Singapore); other languages say US$ already.
  return currency === 'usd' ? text.replace(/(^|[^A-Z])\$/, '$1US$$') : text;
}

/** The CZK number alone; the page's own "Kč"/"CZK" text stays around it. */
function formatCzkNumber(amountMinor, lang) {
  const value = amountMinor / 100;
  const digits = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat(lang, {
    numberingSystem: 'latn', useGrouping: 'always', minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(value);
}

/** Format a plain integer count (credits, message counts) in the page language, Latin digits. */
function formatCount(n, lang) {
  try {
    return new Intl.NumberFormat(lang || 'cs', { numberingSystem: 'latn', useGrouping: 'always' }).format(n);
  } catch (e) {
    return String(n);
  }
}

// Remember each element's original static text so a role that later disappears from the
// catalog response restores its i18n text instead of keeping a stale rewritten value.
const origStaticText = new WeakMap();
function stashOriginal(el) { if (el && !origStaticText.has(el)) origStaticText.set(el, el.textContent); }
function restoreOriginal(el) { if (el && origStaticText.has(el)) el.textContent = origStaticText.get(el); }

/** Replace each number run in `el`'s text with the matching entry of `nums` (in order). */
function setNumberRuns(el, nums) {
  if (!el) return;
  stashOriginal(el);
  let i = 0;
  el.textContent = el.textContent.replace(/\d[\d\s.,  ]*\d|\d/g, () => {
    const r = i < nums.length ? nums[i] : '';
    i += 1;
    return r;
  });
}

/**
 * `.sub-price` holds "550 <span>CZK/month</span>". CZK rewrites only the number. Another currency
 * puts the whole price before the span and leaves "/month" in it, because the symbol's place
 * differs by language ("16,90 €" but "¥2,900").
 */
function setSubPrice(el, amountMinor, currency, lang) {
  const number = el && el.firstChild;
  const unit = el && el.querySelector('span');
  if (!number || number.nodeType !== 3 || !unit) return;
  restoreSubPrice(el);
  if (!('aizOrig' in el.dataset)) el.dataset.aizOrig = number.nodeValue;
  stashOriginal(unit);
  if (currency === 'czk') {
    number.nodeValue = formatCzkNumber(amountMinor, lang) + ' ';
    return;
  }
  // Isolated, so the Arabic page does not reorder the price and the "/month" after it.
  number.nodeValue = '\u2068' + formatPrice(amountMinor, currency, lang) + '\u2069';
  unit.textContent = unit.textContent.replace(/^\s*(?:CZK|Kč)\s*/, '');
}
function restoreSubPrice(el) {
  const number = el && el.firstChild;
  if (!number || number.nodeType !== 3 || !('aizOrig' in el.dataset)) return;
  number.nodeValue = el.dataset.aizOrig;
  restoreOriginal(el.querySelector('span'));
}

function packageCardFor(role) {
  const cards = document.querySelectorAll('#tabContentOnetime .package-card');
  for (const card of cards) {
    const onclick = card.getAttribute('onclick') || '';
    if (onclick.includes(`purchaseCredits('${role}')`)) return card;
  }
  return null;
}

// Detail lines read "<credits> zprav . <credits/5> vykladu . <credits/5> audio" (footer:
// 1 credit = message, 5 = reading, 5 = audio). Recompute the three numbers from credits.
function detailNumbers(credits, lang) {
  const per = Math.floor(credits / 5);
  return [formatCount(credits, lang), formatCount(per, lang), formatCount(per, lang)];
}

const PACKAGE_ROLES = ['small', 'medium', 'large'];
const TIER_CARDS = { svetlo: 'subCardSvetlo', cesta: 'subCardCesta', zmena: 'subCardZmena' };

/** The amount to show for one item: the wanted currency, else CZK, else null (static text). */
function pickPrice(item, wanted) {
  const amounts = (item && item.amounts) || (item && item.currency === 'czk' ? { czk: item.amount } : {});
  if (Number.isInteger(amounts[wanted])) return { currency: wanted, amount: amounts[wanted] };
  if (Number.isInteger(amounts.czk)) return { currency: 'czk', amount: amounts.czk };
  return null;
}

/** Draw every price card from the loaded catalog and remember exactly what it shows. */
function renderPrices() {
  const lang = currentLang();
  const pageCurrency = PAGE_CURRENCY[lang] || 'czk';
  // A subscription keeps its currency for life, so a subscriber sees the tiers in that one.
  const tierCurrency = (cachedSubscription && cachedSubscription.currency) || heldTierCurrency || pageCurrency;

  for (const role of Object.keys(STATIC_PRICES_CZK)) {
    const isTier = role in TIER_CARDS;
    const item = priceItems && priceItems[role];
    const price = pickPrice(item, isTier ? tierCurrency : pageCurrency);
    shownPrices[role] = price || { currency: 'czk', amount: STATIC_PRICES_CZK[role] };

    const card = isTier ? document.getElementById(TIER_CARDS[role]) : packageCardFor(role);
    if (!card) continue;
    const priceEl = card.querySelector(isTier ? '.sub-price' : '.package-price');
    const creditsEl = card.querySelector(isTier ? '.sub-credits' : '.package-amount');
    const detailEl = card.querySelector(isTier ? '.sub-per-credit' : '.package-detail');
    if (!price) {
      if (isTier) restoreSubPrice(priceEl); else restoreOriginal(priceEl);
      restoreOriginal(creditsEl); restoreOriginal(detailEl);
      continue;
    }
    if (isTier) {
      setSubPrice(priceEl, price.amount, price.currency, lang);
    } else if (price.currency === 'czk') {
      restoreOriginal(priceEl);
      setNumberRuns(priceEl, [formatCzkNumber(price.amount, lang)]);
    } else if (priceEl) {
      stashOriginal(priceEl);
      priceEl.textContent = formatPrice(price.amount, price.currency, lang);
    }
    setNumberRuns(creditsEl, [formatCount(item.credits, lang)]);
    setNumberRuns(detailEl, detailNumbers(item.credits, lang));
  }
}

async function loadStripePrices() {
  let items = null;
  try {
    const res = await fetch(`${API_BASE}/api/purchase`);
    if (res.ok) items = (await res.json()).items || null;
  } catch (e) {
    /* no catalog this time: the cards keep what they show, which is also what is charged */
  }
  if (items) priceItems = items;
  renderPrices();
}

/** Stripe refused the shown currency for a tier: redraw the tiers in the right one. */
function adoptTierCurrency(data) {
  if (!data || data.code !== 'SUBSCRIPTION_CURRENCY' || !data.currency) return;
  if (cachedSubscription) cachedSubscription.currency = data.currency;
  else heldTierCurrency = data.currency;
  renderPrices();
}

/**
 * Opens the measurement-consent dialog from inside the app.
 *
 * Wired to the sidebar so a signed-in visitor can actually change their mind: the only
 * other entry point is the privacy page, which is linked from the registration form and
 * therefore unreachable once someone is logged in.
 */
function openConsentSettings() {
  if (window.aizConsent && window.aizConsent.openSettings) {
    window.aizConsent.openSettings();
  } else {
    const privacyUrl = (I18N && I18N.privacyUrl) || '/soukromi.html';
    window.open(privacyUrl, '_blank');
  }
}

/**
 * Mirror the consent decision to the backend so the Stripe webhook can honour it.
 *
 * Only possible for logged-in users — an anonymous visitor has no account to attach it
 * to, and their consent still travels with the checkout metadata anyway. Best-effort:
 * a failure here must never disturb the page.
 */
async function syncConsentToServer(granted, decidedAt) {
  try {
    const token = await getAccessToken();
    // Logged out: nothing to attach the decision to. It stays in localStorage and gets
    // replayed by the login-time sync below, so it is deferred rather than lost.
    if (!token) return;
    // keepalive lets the request outlive the page: the settings dialog reloads immediately
    // after saving, and an ordinary fetch would simply be aborted mid-flight — losing the
    // withdrawal the visitor just made.
    const res = await fetch(`${API_BASE}/api/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ consent: !!granted, decidedAt: decidedAt || null }),
      keepalive: true,
    });
    if (!res.ok) console.warn('Consent sync rejected:', res.status);
  } catch (e) {
    console.warn('Consent sync failed:', e);
  }
}

// aiz-consent-change listener is attached in startApp() once geo decision settles.

/** Identifiers + consent flag sent alongside a checkout request. */
function checkoutTracking() {
  try {
    return window.aizConsent ? window.aizConsent.readTrackingIds() : { consent: false };
  } catch (e) {
    return { consent: false };
  }
}

/** Fires the "started checkout" event on both platforms. Silent without consent. */
function trackBeginCheckout(itemId, shown) {
  const value = majorAmount(shown.amount, shown.currency);
  const currency = shown.currency.toUpperCase();
  if (window.aizTrack) {
    window.aizTrack.ga('begin_checkout', {
      currency,
      value,
      affiliation: 'aizdenka.com',
      items: [{ item_id: itemId, price: value, quantity: 1, affiliation: 'aizdenka.com' }],
    });
    window.aizTrack.meta('InitiateCheckout', {
      currency,
      value,
      content_category: 'aizdenka',
      content_ids: [itemId],
      content_type: 'product',
    });
  }
}

function openPurchaseModal() {
  const modal = document.getElementById('purchaseModal');
  if (modal) {
    modal.classList.remove('hidden');
    // Reset status message
    const status = document.getElementById('purchaseStatus');
    if (status) { status.classList.add('hidden'); status.textContent = ''; }
    // Refresh subscription status in modal
    updateSubscriptionUI();
    // Refresh displayed prices from Stripe (runs after the i18n pass; keeps static on error)
    loadStripePrices();
  }
}

function closePurchaseModal() {
  const modal = document.getElementById('purchaseModal');
  if (modal) modal.classList.add('hidden');
}

function switchPurchaseTab(tab) {
  const subTab = document.getElementById('tabSubscription');
  const oneTimeTab = document.getElementById('tabOneTime');
  const subContent = document.getElementById('tabContentSubscription');
  const oneTimeContent = document.getElementById('tabContentOnetime');
  if (!subTab || !oneTimeTab || !subContent || !oneTimeContent) return;

  if (tab === 'subscription') {
    subTab.classList.add('active');
    oneTimeTab.classList.remove('active');
    subContent.classList.remove('hidden');
    oneTimeContent.classList.add('hidden');
  } else {
    subTab.classList.remove('active');
    oneTimeTab.classList.add('active');
    subContent.classList.add('hidden');
    oneTimeContent.classList.remove('hidden');
  }
}

async function purchaseCredits(packageId) {
  const shown = shownPrices[packageId]; // what the customer clicked, before anything can redraw it
  const status = document.getElementById('purchaseStatus');
  const cards = document.querySelectorAll('.package-card');

  // Disable all cards during redirect
  cards.forEach(card => card.style.pointerEvents = 'none');
  if (status) {
    status.classList.remove('hidden');
    status.textContent = t('purchase.redirecting');
    status.className = 'purchase-status';
  }

  const token = await getAccessToken();
  if (!token) {
    if (status) { status.textContent = t('purchase.session_expired'); status.classList.add('error'); }
    cards.forEach(card => card.style.pointerEvents = '');
    return;
  }

  trackBeginCheckout(packageId, shown);

  try {
    const response = await fetch(`${API_BASE}/api/purchase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ packageId, currency: shown.currency, tracking: checkoutTracking(), language: currentLang() }),
    });

    const data = await response.json();

    if (!response.ok) {
      if (status) { status.textContent = `❌ ${resolveServerError(data, 'purchase.failed')}`; status.classList.add('error'); }
      cards.forEach(card => card.style.pointerEvents = '');
      return;
    }

    // Redirect to Stripe Checkout
    if (data.checkoutUrl) {
      sessionStorage.setItem('prePurchaseBalance', String(sessionStats.creditBalance));
      window.location.href = data.checkoutUrl;
    } else {
      if (status) { status.textContent = t('purchase.missing_url'); status.classList.add('error'); }
      cards.forEach(card => card.style.pointerEvents = '');
    }

  } catch (error) {
    console.error('Purchase error:', error);
    if (status) { status.textContent = t('purchase.connection_error'); status.classList.add('error'); }
    cards.forEach(card => card.style.pointerEvents = '');
  }
}

// Handle return from Stripe Checkout
function handlePurchaseReturn() {
  const params = new URLSearchParams(window.location.search);
  const purchaseResult = params.get('purchase');
  if (!purchaseResult) return;

  // Clean URL params without reload
  const cleanUrl = window.location.pathname;
  window.history.replaceState({}, '', cleanUrl);

  if (purchaseResult === 'success') {
    showPurchaseToast(t('purchase.processing'), 'processing');
    // Read balance saved before Stripe redirect
    const previousBalance = parseInt(sessionStorage.getItem('prePurchaseBalance') || '0', 10);
    sessionStorage.removeItem('prePurchaseBalance');
    let attempts = 0;
    const maxAttempts = 5;
    const pollInterval = setInterval(async () => {
      attempts++;
      await fetchCredits();
      if (sessionStats.creditBalance > previousBalance || attempts >= maxAttempts) {
        clearInterval(pollInterval);
        if (sessionStats.creditBalance > previousBalance) {
          const added = sessionStats.creditBalance - previousBalance;
          showPurchaseToast(t('purchase.added_credits', { added }), 'success');
        } else {
          showPurchaseToast(t('purchase.payment_received'), 'success');
        }
      }
    }, 2000);
  } else if (purchaseResult === 'cancelled') {
    showPurchaseToast(t('purchase.payment_cancelled'), 'cancelled');
  }
}

// Handle return from Stripe Subscription Checkout
function handleSubscriptionReturn() {
  const params = new URLSearchParams(window.location.search);
  const subResult = params.get('subscription');
  if (!subResult) return;

  // Clean URL params without reload
  const cleanUrl = window.location.pathname;
  window.history.replaceState({}, '', cleanUrl);

  if (subResult === 'success') {
    showPurchaseToast(t('purchase.sub_processing'), 'processing');
    const previousBalance = parseInt(sessionStorage.getItem('prePurchaseBalance') || '0', 10);
    sessionStorage.removeItem('prePurchaseBalance');
    let attempts = 0;
    const maxAttempts = 8;
    const pollInterval = setInterval(async () => {
      attempts++;
      await fetchCredits();
      await loadSubscription();
      if (sessionStats.creditBalance > previousBalance || attempts >= maxAttempts) {
        clearInterval(pollInterval);
        if (sessionStats.creditBalance > previousBalance) {
          const added = sessionStats.creditBalance - previousBalance;
          showPurchaseToast(t('purchase.sub_activated_credits', { added }), 'success');
        } else {
          showPurchaseToast(t('purchase.sub_activated_pending'), 'success');
        }
      }
    }, 2500);
  } else if (subResult === 'cancelled') {
    showPurchaseToast(t('purchase.sub_cancelled'), 'cancelled');
  }
}

// Show a floating toast notification for purchase status
function showPurchaseToast(message, type) {
  // Remove existing toast
  const existing = document.getElementById('purchaseToast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'purchaseToast';
  toast.className = `purchase-toast purchase-toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  // Auto-remove after delay (longer for processing state)
  if (type !== 'processing') {
    setTimeout(() => { toast.classList.add('fade-out'); setTimeout(() => toast.remove(), 500); }, 4000);
  }
}

// Purchase modal overlay click listener is attached in startApp() once geo decision settles.

// ============ SUBSCRIPTIONS ============
let cachedSubscription = null;

const TIER_BADGE_KEYS = {
  svetlo: 'label.sub_badge_svetlo',
  cesta: 'label.sub_badge_cesta',
  zmena: 'label.sub_badge_zmena',
};

const TIER_NAME_KEYS = {
  svetlo: 'label.sub_tier_svetlo',
  cesta: 'label.sub_tier_cesta',
  zmena: 'label.sub_tier_zmena',
};

function getTierBadgeLabel(tier) {
  return TIER_BADGE_KEYS[tier] ? t(TIER_BADGE_KEYS[tier]) : null;
}

function getTierNameLabel(tier) {
  return TIER_NAME_KEYS[tier] ? t(TIER_NAME_KEYS[tier]) : tier;
}

async function loadSubscription() {
  const token = await getAccessToken();
  if (!token) return;

  try {
    const response = await fetch(`${API_BASE}/api/subscription`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!response.ok) return;
    const data = await response.json();
    cachedSubscription = data.subscription || null;
    updateSubscriptionBadge();
    updateSubscriptionUI();
    renderPrices();
  } catch (err) {
    console.error('Subscription fetch error:', err);
  }
}

function updateSubscriptionBadge() {
  const badge = document.getElementById('subscriptionBadge');
  if (!badge) return;

  if (cachedSubscription && cachedSubscription.status === 'active') {
    badge.textContent = getTierBadgeLabel(cachedSubscription.tier) || t('label.sub_default');
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

function updateSubscriptionUI() {
  const banner = document.getElementById('activeSubBanner');
  const tierEl = document.getElementById('activeSubTier');
  const statusEl = document.getElementById('activeSubStatus');
  const subtitle = document.getElementById('subSubtitle');
  const cards = document.querySelectorAll('.sub-card');

  // Guard for cached HTML without subscription elements
  if (!banner) return;

  if (cachedSubscription && (cachedSubscription.status === 'active' || cachedSubscription.status === 'past_due')) {
    banner.classList.remove('hidden');
    if (tierEl) tierEl.textContent = getTierBadgeLabel(cachedSubscription.tier) || cachedSubscription.tier;

    // Build status + renewal info
    if (statusEl) {
      const periodEnd = cachedSubscription.current_period_end
        ? (I18N ? I18N.formatDate(cachedSubscription.current_period_end) : new Date(cachedSubscription.current_period_end).toLocaleDateString())
        : '';

      if (cachedSubscription.cancel_at_period_end) {
        statusEl.textContent = t('label.sub_canceled');
        statusEl.className = 'active-sub-status canceling';
        // Add detail about when it expires
        let detailEl = document.getElementById('activeSubDetail');
        if (!detailEl) {
          detailEl = document.createElement('span');
          detailEl.id = 'activeSubDetail';
          detailEl.className = 'active-sub-detail';
          statusEl.parentElement.appendChild(detailEl);
        }
        detailEl.textContent = periodEnd ? t('purchase.sub_valid_until', { date: periodEnd }) : '';
      } else if (cachedSubscription.status === 'past_due') {
        statusEl.textContent = t('label.sub_past_due');
        statusEl.className = 'active-sub-status past-due';
        removeSubDetail();
      } else {
        statusEl.textContent = t('label.sub_active');
        statusEl.className = 'active-sub-status active';
        // Show next renewal date
        let detailEl = document.getElementById('activeSubDetail');
        if (!detailEl) {
          detailEl = document.createElement('span');
          detailEl.id = 'activeSubDetail';
          detailEl.className = 'active-sub-detail';
          statusEl.parentElement.appendChild(detailEl);
        }
        detailEl.textContent = periodEnd ? t('purchase.sub_next_renewal', { date: periodEnd }) : '';
      }
    }

    if (subtitle) {
      if (cachedSubscription.cancel_at_period_end) {
        subtitle.textContent = t('purchase.sub_subtitle_canceled');
      } else {
        subtitle.textContent = t('purchase.sub_subtitle_change');
      }
    }

    // Highlight current tier card, but allow clicking OTHER tiers for upgrade/downgrade
    cards.forEach(card => {
      card.classList.remove('current-tier');
      card.style.pointerEvents = '';
      card.style.opacity = '';
    });
    const currentCard = document.getElementById(`subCard${capitalize(cachedSubscription.tier)}`);
    if (currentCard) {
      currentCard.setAttribute('data-current-label', t('label.sub_current'));
      currentCard.classList.add('current-tier');
      currentCard.style.pointerEvents = 'none';
    }
  } else {
    banner.classList.add('hidden');
    removeSubDetail();
    if (subtitle) subtitle.textContent = t('purchase.sub_subtitle_default');
    cards.forEach(card => {
      card.classList.remove('current-tier');
      card.style.pointerEvents = '';
      card.style.opacity = '';
    });
  }
}

function removeSubDetail() {
  const el = document.getElementById('activeSubDetail');
  if (el) el.remove();
}

function capitalize(str) {
  const map = { svetlo: 'Svetlo', cesta: 'Cesta', zmena: 'Zmena' };
  return map[str] || str.charAt(0).toUpperCase() + str.slice(1);
}

async function subscribeTier(tier) {
  const shown = shownPrices[tier]; // what the customer clicked, before anything can redraw it
  // If user already has an active subscription, do a tier change instead
  if (cachedSubscription && (cachedSubscription.status === 'active' || cachedSubscription.status === 'past_due')) {
    return await changeTier(tier);
  }

  const status = document.getElementById('purchaseStatus');
  if (status) {
    status.classList.remove('hidden');
    status.textContent = t('purchase.redirecting');
    status.className = 'purchase-status';
  }

  const token = await getAccessToken();
  if (!token) {
    if (status) { status.textContent = t('purchase.session_expired'); status.classList.add('error'); }
    return;
  }

  trackBeginCheckout(tier, shown);

  try {
    const response = await fetch(`${API_BASE}/api/subscription`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'subscribe', tier, currency: shown.currency, tracking: checkoutTracking(), language: currentLang() }),
    });

    const data = await response.json();

    if (!response.ok) {
      adoptTierCurrency(data);
      if (status) { status.textContent = `❌ ${resolveServerError(data, 'purchase.failed')}`; status.classList.add('error'); }
      return;
    }

    if (data.checkoutUrl) {
      sessionStorage.setItem('prePurchaseBalance', String(sessionStats.creditBalance));
      window.location.href = data.checkoutUrl;
    } else {
      if (status) { status.textContent = t('purchase.missing_url'); status.classList.add('error'); }
    }
  } catch (error) {
    console.error('Subscribe error:', error);
    if (status) { status.textContent = t('purchase.connection_error'); status.classList.add('error'); }
  }
}

async function changeTier(newTier) {
  const shown = shownPrices[newTier];
  const tierLabel = getTierNameLabel(newTier);

  if (!confirm(t('purchase.sub_change_confirm', { tier: tierLabel }))) {
    return;
  }

  const status = document.getElementById('purchaseStatus');
  if (status) {
    status.classList.remove('hidden');
    status.textContent = t('purchase.sub_changing');
    status.className = 'purchase-status';
  }

  const token = await getAccessToken();
  if (!token) {
    if (status) { status.textContent = t('purchase.session_expired'); status.classList.add('error'); }
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/api/subscription`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'change_tier', tier: newTier, currency: shown.currency, language: currentLang() }),
    });

    const data = await response.json();

    if (!response.ok) {
      adoptTierCurrency(data);
      if (status) { status.textContent = `❌ ${resolveServerError(data, 'purchase.sub_change_failed')}`; status.classList.add('error'); }
      return;
    }

    // Success - refresh subscription data and show localized toast
    if (status) { status.classList.add('hidden'); }
    showPurchaseToast(`✅ ${t('purchase.sub_changed')}`, 'success');
    await loadSubscription();
    closePurchaseModal();
  } catch (error) {
    console.error('Change tier error:', error);
    if (status) { status.textContent = t('purchase.connection_error'); status.classList.add('error'); }
  }
}

async function openBillingPortal() {
  const status = document.getElementById('purchaseStatus');
  if (status) {
    status.classList.remove('hidden');
    status.textContent = t('purchase.sub_portal_opening');
    status.className = 'purchase-status';
  }

  const token = await getAccessToken();
  if (!token) {
    if (status) { status.textContent = t('purchase.session_expired'); status.classList.add('error'); }
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/api/subscription`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'portal', language: currentLang() }),
    });

    const data = await response.json();

    if (!response.ok) {
      if (status) { status.textContent = `❌ ${resolveServerError(data, 'purchase.sub_portal_failed')}`; status.classList.add('error'); }
      return;
    }

    if (data.portalUrl) {
      window.location.href = data.portalUrl;
    }
  } catch (error) {
    console.error('Portal error:', error);
    if (status) { status.textContent = t('purchase.connection_error'); status.classList.add('error'); }
  }
}

// ============ RESPONSE MODE ============
function setMode(mode) {
  if (modeLockedForConversation) return;
  responseMode = mode;
}

function lockMode() {
  modeLockedForConversation = true;
}

function unlockMode() {
  modeLockedForConversation = false;
}

function confirmMode(mode) {
  document.getElementById('modeModal').classList.add('hidden');
  responseMode = mode;
  lockMode();
  if (pendingFirstMessage) {
    const msg = pendingFirstMessage;
    pendingFirstMessage = null;
    document.getElementById('chatInput').value = msg;
    sendMessage();
  }
}

// ============ CHAT ============
// A deck button or chip sends its text plus a structured deck; the generic reading button sends
// intent 'reading' (the backend then offers decks in any language). The structured field applies
// only while the input still holds exactly that text (it survives the first-message mode dialog).
let pendingSuggestionDeck = null;
let lastRequestDeck = null;

function sendSuggestion(element) {
  document.getElementById('chatInput').value = element.textContent;
  const data = element.dataset || {};
  const deck = data.deck && DECKS[data.deck] ? data.deck : null;
  const intent = data.intent === 'reading' ? 'reading' : null;
  pendingSuggestionDeck = deck || intent ? { deck, intent, text: element.textContent.trim() } : null;
  sendMessage();
}

function handleKeyDown(event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
}

function autoResize(textarea) {
  textarea.style.height = 'auto';
  textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
}

function formatTime() {
  const now = new Date();
  if (I18N) {
    const formatted = I18N.formatDate(now, { hour: '2-digit', minute: '2-digit' });
    if (formatted) return formatted;
  }
  return now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
}

function addMessage(role, content, withAudio = false) {
  const container = document.getElementById('chatMessages');
  const welcome = container.querySelector('.welcome-msg');
  if (welcome) welcome.remove();

  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${role}`;

  // Strip internal context (card_draw XML, --- separators) from assistant messages
  const deckOffer = role === 'assistant' ? parseDeckOffer(content) : null;
  if (role === 'assistant') {
    content = stripInternalContext(content);
  }

  // For assistant messages with card markers, render cards + narration segments
  if (role === 'assistant' && CARD_MARKER_REGEX.test(content)) {
    CARD_MARKER_REGEX.lastIndex = 0; // reset regex state
    const segments = content.split(CARD_MARKER_REGEX);
    const markers = [...content.matchAll(CARD_MARKER_REGEX)];

    // Text before first card (if any)
    const preText = segments[0].trim();
    if (preText) {
      const preBubble = document.createElement('div');
      preBubble.className = 'msg-bubble';
      preBubble.innerHTML = renderSimpleMarkdown(preText);
      messageDiv.appendChild(preBubble);
    }

    // Determine deck type from markers (default to health for backward compat)
    const deckType = markers[0]?.[1] || 'health';

    // Render card spread container
    if (markers.length > 0) {
      const cardContainer = document.createElement('div');
      cardContainer.className = 'card-reading-container';
      const spreadLabel = document.createElement('div');
      spreadLabel.className = 'card-spread-label';
      spreadLabel.textContent = t(deckOf(deckType).spreadLabelKey);
      cardContainer.appendChild(spreadLabel);

      markers.forEach((match, index) => {
        const cardId = parseInt(match[2], 10);
        const cardName = match[3];
        const matchDeck = match[1] || 'health';
        const cardEl = renderHealthCard(cardId, cardName, index, true, matchDeck);
        cardContainer.appendChild(cardEl);
      });
      messageDiv.appendChild(cardContainer);
    }

    // Narration text segments — regex has 3 capture groups: (deck?)(id)(name)
    // segments layout: [pre, deck1, id1, name1, text1, deck2, id2, name2, text2, ...]
    for (let i = 0; i < markers.length; i++) {
      const narrationIdx = 1 + i * 4 + 3; // skip deck + id + name groups
      const narration = (segments[narrationIdx] || '').trim();
      if (narration) {
        const narDiv = document.createElement('div');
        narDiv.className = 'card-narration';
        narDiv.innerHTML = renderSimpleMarkdown(narration);
        messageDiv.appendChild(narDiv);
      }
    }
  } else {
    const bubbleDiv = document.createElement('div');
    bubbleDiv.className = 'msg-bubble';
    if (role === 'assistant') {
      bubbleDiv.innerHTML = renderSimpleMarkdown(content);
    } else {
      bubbleDiv.textContent = content; // textContent prevents XSS for user input
    }
    messageDiv.appendChild(bubbleDiv);
  }

  if (deckOffer) {
    messageDiv.appendChild(buildDeckChips(deckOffer));
  }

  const timeDiv = document.createElement('div');
  timeDiv.className = 'msg-time';
  timeDiv.textContent = formatTime();

  if (withAudio && role === 'assistant') {
    const audioContainer = document.createElement('div');
    audioContainer.id = 'audioContainer-' + Date.now();
    messageDiv.appendChild(audioContainer);
  }

  messageDiv.appendChild(timeDiv);
  container.appendChild(messageDiv);
  container.scrollTop = container.scrollHeight;
  return messageDiv;
}

// ============ CARD HELPERS ============
function stripInternalContext(text) {
  // Remove <card_draw>...</card_draw> blocks (may span multiple lines)
  let cleaned = text.replace(/<card_draw[^>]*>[\s\S]*?<\/card_draw>\s*/gi, '');
  // Remove <deck_choice>...</deck_choice> and <deck_offer>...</deck_offer> internal markers
  cleaned = cleaned.replace(/<deck_choice>(?:health|magic|tarot)<\/deck_choice>/g, '');
  cleaned = cleaned.replace(/<deck_offer[^>]*>[\s\S]*?<\/deck_offer>\s*/gi, '');
  // The deck offer marker is shown as chips, never as text
  cleaned = cleaned.replace(DECK_OFFER_REGEX, '');
  cleaned = cleaned.replace(AWAIT_DRAW_REGEX, '');
  // Remove standalone --- separators (horizontal rules the AI may add)
  cleaned = cleaned.replace(/^---\s*$/gm, '');
  // Collapse excessive blank lines (3+ newlines → 2)
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
  return cleaned.trim();
}

function stripCardMarkers(text) {
  return stripInternalContext(text).replace(/\[CARD:(?:(?:health|magic|tarot):)?\d+:[^\]]+\]\n?/g, '');
}

function renderHealthCard(cardId, cardName, positionIndex, preFlipped, deckType = 'health') {
  const card = document.createElement('div');
  const deck = deckOf(deckType);
  card.className = 'health-card';
  if (deck.cardClass) card.classList.add(deck.cardClass);
  if (preFlipped) card.classList.add('card-flipped');

  const posLabel = document.createElement('div');
  posLabel.className = 'card-position';
  posLabel.textContent = CARD_POSITION_KEYS[positionIndex] ? t(CARD_POSITION_KEYS[positionIndex]) : '';
  card.appendChild(posLabel);

  const inner = document.createElement('div');
  inner.className = 'card-inner';

  // Front face (shown after flip)
  const front = document.createElement('div');
  front.className = 'card-front';

  // Pick correct data source based on deck type
  const cardData = deck.data[cardId] || null;
  const displayName = getCardName(deckType, cardId, cardName);

  if (cardData && cardData.image) {
    const img = document.createElement('img');
    img.src = cardData.image;
    img.alt = displayName;
    img.loading = 'lazy';
    img.onerror = function() {
      this.style.display = 'none';
      this.nextElementSibling.style.display = 'flex';
    };
    front.appendChild(img);
  }

  // Fallback (always present, hidden by default unless image fails)
  const fallback = document.createElement('div');
  fallback.className = 'card-fallback';
  if (!cardData || !cardData.image) fallback.style.display = 'flex';
  const fallbackIcon = document.createElement('div');
  fallbackIcon.className = 'card-fallback-icon';
  fallbackIcon.textContent = deck.fallbackIcon;
  const fallbackName = document.createElement('div');
  fallbackName.className = 'card-fallback-name';
  fallbackName.textContent = displayName;
  fallback.appendChild(fallbackIcon);
  fallback.appendChild(fallbackName);
  if (cardData && cardData.placeholderKey) {
    // A card whose picture has not been delivered yet: say so instead of showing a bare back.
    const note = document.createElement('div');
    note.className = 'card-fallback-note';
    note.textContent = t(cardData.placeholderKey);
    fallback.appendChild(note);
  }
  front.appendChild(fallback);


  // Shimmer effect on reveal
  if (preFlipped) {
    const shimmer = document.createElement('div');
    shimmer.className = 'card-shimmer';
    front.appendChild(shimmer);
  }

  // Back face (shown initially)
  const back = document.createElement('div');
  back.className = 'card-back';
  if (deck.backClass) back.classList.add(deck.backClass);

  inner.appendChild(front);
  inner.appendChild(back);
  card.appendChild(inner);

  return card;
}

function showTyping() {
  const container = document.getElementById('chatMessages');
  const typingDiv = document.createElement('div');
  typingDiv.className = 'message assistant';
  typingDiv.id = 'typingIndicator';
  if (responseMode === 'audio') {
    typingDiv.innerHTML = `<div class="audio-loading"><div class="spinner"></div> ${escapeHtml(t('chat.responding'))}</div>`;
  } else {
    typingDiv.innerHTML = '<div class="typing-indicator"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div>';
  }
  container.appendChild(typingDiv);
  container.scrollTop = container.scrollHeight;
}

function hideTyping() {
  const typing = document.getElementById('typingIndicator');
  if (typing) typing.remove();
}

let pendingFirstMessage = null;

async function sendMessage(retryCount = 0) {
  const input = document.getElementById('chatInput');
  const userText = retryCount > 0 ? (conversationHistory[conversationHistory.length - 1]?.content || '') : input.value.trim();
  if (!userText || isGenerating) return;

  if (!modeLockedForConversation) {
    pendingFirstMessage = userText;
    document.getElementById('modeModal').classList.remove('hidden');
    return;
  }

  isGenerating = true;
  document.getElementById('sendBtn').disabled = true;

  const requestSuggestion = retryCount > 0
    ? lastRequestDeck
    : (pendingSuggestionDeck && pendingSuggestionDeck.text === userText ? pendingSuggestionDeck : null);
  pendingSuggestionDeck = null;
  lastRequestDeck = requestSuggestion;
  const deckField = requestSuggestion && requestSuggestion.deck
    ? { deck: requestSuggestion.deck }
    : (requestSuggestion && requestSuggestion.intent ? { intent: requestSuggestion.intent } : {});

  // Ensure we have a conversation ID
  if (!currentConversationId) {
    currentConversationId = generateUUID();
  }

  // Only add user message to DOM/history on first attempt, not on retry
  if (retryCount === 0) {
    addMessage('user', userText);
    conversationHistory.push({ role: 'user', content: userText });
    input.value = '';
    autoResize(input);
  }
  showTyping();

  const token = await getAccessToken();
  if (!token) {
    hideTyping();
    addMessage('assistant', t('chat.session_expired_reload'));
    isGenerating = false;
    document.getElementById('sendBtn').disabled = false;
    return;
  }
  // Client-side credit pre-check (server is the authority, this avoids wasted requests)
  if (sessionStats.creditBalance !== null) {
    const requiredCredits = responseMode === 'audio' ? 5 : 1;
    if (sessionStats.creditBalance < requiredCredits) {
      hideTyping();
      addMessage('assistant', t('chat.out_of_credits'));
      isGenerating = false;
      document.getElementById('sendBtn').disabled = false;
      setTimeout(() => showCreditArrowHint(), 800);
      return;
    }
  }

  // Abort + idle-timeout: if the backend goes silent (hung Claude/ElevenLabs, dropped connection),
  // stop spinning after 45s of no data instead of rotating forever. The timer is reset on every
  // chunk received, so a slow-but-steady stream is never falsely aborted.
  let messageDiv = null;
  const chatAbort = new AbortController();
  let idleTimer = null;
  const IDLE_MS = 45000;
  const armIdle = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => chatAbort.abort(), IDLE_MS); };

  try {
    armIdle();
    let response = await fetch(`${API_BASE}/api/chat`, {
      method: 'POST',
      signal: chatAbort.signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        messages: conversationHistory,
        conversation_id: currentConversationId,
        responseMode: responseMode,
        language: currentLang(),
        ...deckField,
      }),
    });

    hideTyping();

    if (response.status === 401) {
      const retryToken = await getAccessToken();
      if (retryToken && retryToken !== token) {
        const retryResponse = await fetch(`${API_BASE}/api/chat`, {
          method: 'POST',
          signal: chatAbort.signal,
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${retryToken}` },
          body: JSON.stringify({ messages: conversationHistory, conversation_id: currentConversationId, responseMode, language: currentLang(), ...deckField }),
        });
        if (retryResponse.ok) {
          response = retryResponse;
        } else {
          addMessage('assistant', t('chat.session_expired_relogin'));
          isGenerating = false;
          document.getElementById('sendBtn').disabled = false;
          return;
        }
      } else {
        addMessage('assistant', t('chat.session_expired_relogin'));
        isGenerating = false;
        document.getElementById('sendBtn').disabled = false;
        return;
      }
    }

    if (response.status === 429) {
      const errData = await response.json().catch(() => ({}));
      addMessage('assistant', resolveServerError(errData, 'chat.rate_limit_messages'));
      isGenerating = false;
      document.getElementById('sendBtn').disabled = false;
      return;
    }

    if (response.status === 402) {
      const errData = await response.json().catch(() => ({}));
      addMessage('assistant', resolveServerError(errData, 'chat.out_of_credits'));
      sessionStats.creditBalance = 0;
      updateCreditDisplay();
      isGenerating = false;
      document.getElementById('sendBtn').disabled = false;
      setTimeout(() => showCreditArrowHint(), 800);
      return;
    }

    if (response.status === 403) {
      const errData = await response.json().catch(() => ({}));
      if (errData.code === 'FREE_CREDITS_GATE') {
        addMessage('assistant', resolveServerError(errData, 'chat.out_of_credits'));
        isGenerating = false;
        document.getElementById('sendBtn').disabled = false;
        setTimeout(() => showCreditArrowHint(), 800);
        return;
      }
      addMessage('assistant', resolveServerError(errData, 'chat.generic_error'));
      isGenerating = false;
      document.getElementById('sendBtn').disabled = false;
      return;
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      addMessage('assistant', resolveServerError(errData, 'chat.generic_error'));
      isGenerating = false;
      document.getElementById('sendBtn').disabled = false;
      return;
    }

    // Parse SSE stream with typewriter
    typewriterReset();
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let assistantText = '';
    let buffer = '';
    let ttsAttempted = false;   // true once the backend signals any TTS activity (start/audio/error)
    let serverError = false;    // true if the backend sent a structured {type:'error'} event
    let msgInputTokens = 0;
    let msgOutputTokens = 0;
    let cardMarkerBuffer = '';
    let cardRevealCount = 0;
    let streamingDeckType = null;
    let contextFilterBuffer = '';
    let insideFilterTag = null;
    let audioChunks = [];        // chunks for current segment
    let allAudioChunks = [];     // ALL chunks across all segments
    let segmentBlobs = [];       // completed, loudness-leveled segments ({ blob, samples, rate }) in order
    let segmentChain = Promise.resolve(); // keeps segment order while each one is leveled
    let ttsStreaming = false;
    let currentSegmentAudio = null;
    let segmentPlayIndex = 0;
    let ttsFullyDone = false;
    let mergedPlayerShown = false;

    function playNextSegment() {
      if (segmentPlayIndex >= segmentBlobs.length) {
        currentSegmentAudio = null;
        // All segments played — show merged player if TTS is done
        if (ttsFullyDone) showMergedPlayer();
        return;
      }
      const seg = segmentBlobs[segmentPlayIndex++];
      currentSegmentAudio = new Audio(URL.createObjectURL(seg.blob));
      currentSegmentAudio.onended = () => playNextSegment();
      currentSegmentAudio.play().catch(() => {});
    }

    // Each ElevenLabs segment comes out at a different loudness; level it before it is queued.
    function enqueueSegment(rawBlob) {
      segmentChain = segmentChain
        .then(() => levelSpeechAudio(rawBlob))
        .then(seg => {
          segmentBlobs.push(seg);
          if (segmentBlobs.length === 1) {
            messageDiv?.classList.add('voice-only');
            messageDiv?.classList.add('audio-ready');
          }
          // Start (or restart after a gap) when nothing is playing
          if (!currentSegmentAudio && !mergedPlayerShown) playNextSegment();
        });
    }

    function showMergedPlayer() {
      if (mergedPlayerShown || !messageDiv || allAudioChunks.length === 0) return;
      mergedPlayerShown = true;
      // Stop any currently playing segment
      if (currentSegmentAudio) {
        currentSegmentAudio.onended = null;
        currentSegmentAudio.pause();
        currentSegmentAudio = null;
      }
      const leveled = segmentBlobs.length > 0 && segmentBlobs.every(s => s.samples && s.rate === segmentBlobs[0].rate);
      const fullBlob = leveled
        ? encodeWav16(concatFloat32(segmentBlobs.map(s => s.samples)), segmentBlobs[0].rate)
        : new Blob(allAudioChunks, { type: 'audio/mpeg' });
      const fullAudio = new Audio(URL.createObjectURL(fullBlob));
      const ac = messageDiv.querySelector('[id^="audioContainer"]');
      if (ac) renderAudioPlayer(ac, fullAudio);
      messageDiv.classList.add('voice-only');
      messageDiv.classList.add('audio-ready');
      sessionStats.totalTtsChars += assistantText.length;
      if (sessionStats.creditBalance !== null) {
        sessionStats.creditBalance = Math.max(0, sessionStats.creditBalance - 5);
        updateCreditDisplay();
      }
    }

    const FILTER_TAGS = [
      // Prefixes, so tags with attributes (<card_draw deck="tarot">) are filtered too
      { open: '<card_draw', close: '</card_draw>' },
      { open: '<deck_choice', close: '</deck_choice>' },
      { open: '<deck_offer', close: '</deck_offer>' },
    ];

    function filterInternalContext(text) {
      contextFilterBuffer += text;
      let output = '';

      while (contextFilterBuffer.length > 0) {
        if (insideFilterTag) {
          const closeIdx = contextFilterBuffer.indexOf(insideFilterTag.close);
          if (closeIdx !== -1) {
            contextFilterBuffer = contextFilterBuffer.slice(closeIdx + insideFilterTag.close.length);
            insideFilterTag = null;
          } else if (contextFilterBuffer.length > 200) {
            contextFilterBuffer = '';
            insideFilterTag = null;
          } else {
            break;
          }
        } else {
          let earliestTag = null;
          let earliestIdx = -1;
          for (const tag of FILTER_TAGS) {
            const idx = contextFilterBuffer.indexOf(tag.open);
            if (idx !== -1 && (earliestIdx === -1 || idx < earliestIdx)) {
              earliestIdx = idx;
              earliestTag = tag;
            }
          }

          if (earliestTag) {
            output += contextFilterBuffer.slice(0, earliestIdx);
            contextFilterBuffer = contextFilterBuffer.slice(earliestIdx + earliestTag.open.length);
            insideFilterTag = earliestTag;
          } else {
            const partialIdx = contextFilterBuffer.indexOf('<');
            if (partialIdx !== -1) {
              const tail = contextFilterBuffer.slice(partialIdx);
              if (FILTER_TAGS.some(tag => tag.open.startsWith(tail))) {
                output += contextFilterBuffer.slice(0, partialIdx);
                contextFilterBuffer = contextFilterBuffer.slice(partialIdx);
                break;
              }
              output += contextFilterBuffer;
              contextFilterBuffer = '';
            } else {
              output += contextFilterBuffer;
              contextFilterBuffer = '';
            }
          }
        }
      }

      output = output.replace(/^---\s*$/gm, '');
      output = output.replace(/\n{3,}/g, '\n\n');
      return output;
    }

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      armIdle();  // data arrived — reset the silence timer

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data);
          if (parsed.type === 'message_start' && parsed.message?.usage) {
            msgInputTokens = parsed.message.usage.input_tokens || 0;
          }
          if (parsed.type === 'message_delta' && parsed.usage) {
            msgOutputTokens = parsed.usage.output_tokens || 0;
          }
          // Structured backend error (timeout, Claude/ElevenLabs outage, empty completion).
          // Stop spinning, show the warm localized message, keep any partial text, and resync the
          // (server-refunded) credit balance.
          if (parsed.type === 'error') {
            serverError = true;
            const m = resolveServerError(parsed, 'chat.connection_weak');
            if (responseMode === 'audio' && messageDiv) {
              const ac = messageDiv.querySelector('[id^="audioContainer"]');
              if (ac) ac.innerHTML = `<div class="audio-loading" style="color:#b4884d">${escapeHtml(m)}</div>`;
              messageDiv.classList.add('audio-ready');
            } else if (!messageDiv) {
              messageDiv = addMessage('assistant', m);
            } else {
              typewriterFlush();
              addMessage('assistant', m);
            }
            fetchCredits();
            continue;
          }
          // TTS streaming events (audio piped through same SSE connection)
          if (parsed.type === 'tts_start') {
            ttsStreaming = true;
            ttsAttempted = true;
            if (messageDiv) {
              const ac = messageDiv.querySelector('[id^="audioContainer"]');
              if (ac) ac.innerHTML = `<div class="audio-loading"><div class="spinner"></div> ${escapeHtml(t('chat.responding'))}</div>`;
            }
            continue;
          }
          if (parsed.type === 'audio_chunk' && parsed.data) {
            ttsAttempted = true;
            const binary = atob(parsed.data);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            audioChunks.push(bytes);
            allAudioChunks.push(bytes);
            continue;
          }
          if (parsed.type === 'audio_segment_done') {
            // Segment complete — create blob and queue for playback
            if (audioChunks.length > 0) {
              // Queue for playback (background, no visible player); the first one starts at once
              enqueueSegment(new Blob(audioChunks, { type: 'audio/mpeg' }));
              audioChunks = [];
            }
            continue;
          }
          if (parsed.type === 'tts_done') {
            ttsStreaming = false;
            ttsFullyDone = true;
            // Flush any remaining chunks as final segment
            if (audioChunks.length > 0) {
              enqueueSegment(new Blob(audioChunks, { type: 'audio/mpeg' }));
              audioChunks = [];
            }
            // If all segments already played, show final merged player now
            segmentChain.then(() => {
              if (!currentSegmentAudio && segmentPlayIndex >= segmentBlobs.length) showMergedPlayer();
            });
            continue;
          }
          if (parsed.type === 'tts_error') {
            ttsStreaming = false;
            ttsAttempted = true;
            if (messageDiv) {
              const ac = messageDiv.querySelector('[id^="audioContainer"]');
              // Voice failed but the text answer is shown above. Backend refunds the voice credit.
              if (ac) ac.innerHTML = `<div class="audio-loading" style="color:#b4884d">${escapeHtml(t('chat.audio_voice_failed'))}</div>`;
              messageDiv.classList.add('audio-ready');
            }
            fetchCredits();
            continue;
          }

          if (parsed.type === 'content_block_delta' && parsed.delta?.type === 'text_delta') {
            const newText = parsed.delta.text;
            assistantText += newText;
            if (!messageDiv) {
              messageDiv = addMessage('assistant', '', responseMode === 'audio');
              const bubble = messageDiv.querySelector('.msg-bubble');
              bubble.classList.add('streaming');
              typewriterState.bubbleEl = bubble;
              if (responseMode === 'audio') {
                messageDiv.classList.add('voice-only');
                const ac = messageDiv.querySelector('[id^="audioContainer"]');
                if (ac) ac.innerHTML = `<div class="audio-loading"><div class="spinner"></div> ${escapeHtml(t('chat.responding'))}</div>`;
              }
            }
            // Filter out internal context before processing card markers
            const filteredText = filterInternalContext(newText);
            if (!filteredText) continue;

            // Card marker lookahead buffer
            cardMarkerBuffer += filteredText;
            // Process the buffer for complete markers or safe text
            let safeText = '';
            while (cardMarkerBuffer.length > 0) {
              const bracketIdx = cardMarkerBuffer.indexOf('[');
              if (bracketIdx === -1) {
                // No bracket — all text is safe to render
                safeText += cardMarkerBuffer;
                cardMarkerBuffer = '';
              } else if (bracketIdx > 0) {
                // Text before the bracket is safe
                safeText += cardMarkerBuffer.slice(0, bracketIdx);
                cardMarkerBuffer = cardMarkerBuffer.slice(bracketIdx);
              } else {
                // Buffer starts with '['
                const closeBracketIdx = cardMarkerBuffer.indexOf(']');
                if (closeBracketIdx === -1) {
                  // Incomplete — wait for more data (unless buffer is huge)
                  if (cardMarkerBuffer.length > 120) {
                    // Not a marker, flush as text
                    safeText += cardMarkerBuffer;
                    cardMarkerBuffer = '';
                  }
                  break;
                }
                // Check if it's a card marker — supports [CARD:N:name] and [CARD:deck:N:name]
                const candidate = cardMarkerBuffer.slice(0, closeBracketIdx + 1);
                const cardMatch = candidate.match(/^\[CARD:(?:(health|magic|tarot):)?(\d+):([^\]]+)\]$/);
                if (/^\[(?:DECK_OFFER:[a-z,\s]+|AWAIT_DRAW:\s*[a-z]+\s*)\]$/i.test(candidate)) {
                  // Deck offer: never shown as text; chips are rendered when the stream ends
                } else if (cardMatch) {
                  const matchDeck = cardMatch[1] || 'health';
                  const cardId = parseInt(cardMatch[2], 10);
                  const cardName = cardMatch[3];
                  // Track the deck type for the first card (used for spread label)
                  if (streamingDeckType === null) streamingDeckType = matchDeck;
                  // Flush any pending safe text first
                  if (safeText) {
                    typewriterAppend(safeText);
                    safeText = '';
                  }
                  // Flush typewriter before injecting card
                  typewriterFlush();
                  // Render the card component
                  const posIdx = cardRevealCount++;
                  if (posIdx === 0) {
                    // Create card container before first card
                    const cardContainer = document.createElement('div');
                    cardContainer.className = 'card-reading-container';
                    cardContainer.id = 'cardSpread-' + Date.now();
                    const spreadLabel = document.createElement('div');
                    spreadLabel.className = 'card-spread-label';
                    spreadLabel.textContent = t(deckOf(matchDeck).spreadLabelKey);
                    cardContainer.appendChild(spreadLabel);
                    const timeEl = messageDiv.querySelector('.msg-time');
                    messageDiv.insertBefore(cardContainer, timeEl);
                  }
                  const cardContainer = messageDiv.querySelector('.card-reading-container');
                  const cardEl = renderHealthCard(cardId, cardName, posIdx, false, matchDeck);
                  cardContainer.appendChild(cardEl);
                  // Animate flip after delay
                  setTimeout(() => {
                    cardEl.classList.add('card-flipped');
                  }, 600 + posIdx * 400);
                  // Create new text bubble for narration after the card container
                  const newBubble = document.createElement('div');
                  newBubble.className = 'card-narration streaming';
                  const timeEl2 = messageDiv.querySelector('.msg-time');
                  messageDiv.insertBefore(newBubble, timeEl2);
                  typewriterState.bubbleEl = newBubble;
                  typewriterState.rendered = '';
                  typewriterState.buffer = '';
                } else {
                  // Not a card marker — flush the bracketed text
                  safeText += candidate;
                }
                cardMarkerBuffer = cardMarkerBuffer.slice(closeBracketIdx + 1);
              }
            }
            if (safeText) {
              typewriterAppend(safeText);
            }
          }
        } catch (parseError) { /* skip */ }
      }
    }
    clearTimeout(idleTimer);  // stream finished cleanly — stop the silence watchdog

    // Flush any remaining context filter buffer
    if (contextFilterBuffer && !insideFilterTag) {
      const remainingFiltered = contextFilterBuffer.replace(/^---\s*$/gm, '').replace(/\n{3,}/g, '\n\n');
      if (remainingFiltered.trim()) {
        cardMarkerBuffer += remainingFiltered;
      }
      contextFilterBuffer = '';
    }
    // Flush any remaining card marker buffer as plain text
    if (cardMarkerBuffer) {
      typewriterAppend(cardMarkerBuffer.replace(DECK_OFFER_REGEX, '').replace(AWAIT_DRAW_REGEX, ''));
      cardMarkerBuffer = '';
    }
    typewriterFlush();

    // Deck offer: render the chips under the finished message
    const streamedOffer = parseDeckOffer(assistantText);
    if (streamedOffer && messageDiv) {
      messageDiv.insertBefore(buildDeckChips(streamedOffer), messageDiv.querySelector('.msg-time'));
    }

    // Silent-drop guard: the stream ended (done) while we were mid-TTS without ever receiving a
    // terminal tts_done/tts_error/error event (backend died / Vercel SIGKILL / abrupt disconnect).
    // Without this the responding spinner would rotate forever.
    if (responseMode === 'audio' && messageDiv && ttsStreaming && !serverError
        && allAudioChunks.length === 0 && segmentBlobs.length === 0) {
      const ac = messageDiv.querySelector('[id^="audioContainer"]');
      if (ac) ac.innerHTML = `<div class="audio-loading" style="color:#b4884d">${escapeHtml(t('chat.connection_interrupted'))}</div>`;
      messageDiv.classList.add('audio-ready');
      ttsStreaming = false;
      fetchCredits();
    }

    if (assistantText) {
      conversationHistory.push({ role: 'assistant', content: assistantText });
      sessionStats.totalInputTokens += msgInputTokens;
      sessionStats.totalOutputTokens += msgOutputTokens;
      sessionStats.messageCount++;

      // Auto-title on first message
      if (sessionStats.messageCount === 1) {
        autoTitleConversation(userText);
      }

      // Per-message cost footer (admin-only)
      if (isAdmin && messageDiv && (msgInputTokens > 0 || msgOutputTokens > 0)) {
        const costDiv = document.createElement('div');
        costDiv.className = 'msg-cost';
        const totalTokens = msgInputTokens + msgOutputTokens;
        const formattedTokens = I18N ? I18N.formatNumber(totalTokens) : String(totalTokens);
        costDiv.innerHTML = `<span>${escapeHtml(t('chat.admin_tokens_count', { count: formattedTokens }))}</span>`;
        const timeEl = messageDiv.querySelector('.msg-time');
        messageDiv.insertBefore(costDiv, timeEl);
        requestAnimationFrame(() => costDiv.classList.add('visible'));
      }

      // TTS fallback for an OLD backend that never streamed inline audio (no tts_* events at all).
      // Guard with !ttsAttempted so we don't fire a second (charged) TTS call after the new backend
      // already tried and failed inline — that would double-charge and likely fail again.
      if (responseMode === 'audio' && messageDiv && !ttsAttempted && !serverError
          && allAudioChunks.length === 0 && segmentBlobs.length === 0 && !ttsStreaming) {
        const audioContainer = messageDiv.querySelector('[id^="audioContainer"]');
        if (audioContainer) {
          const ttsText = stripCardMarkers(assistantText);
          await generateAudio(ttsText, audioContainer);
          sessionStats.totalTtsChars += ttsText.length;
          messageDiv.classList.add('voice-only');
        }
      }

      // Optimistic credit update — show deducted balance immediately (skip on a backend error,
      // since the server refunded; fetchCredits() below reconciles to the true balance).
      if (!serverError && sessionStats.creditBalance !== null) {
        sessionStats.creditBalance = Math.max(0, sessionStats.creditBalance - 1);
        updateCreditDisplay();
      }

      // Refresh credits from server (eventual consistency)
      fetchCredits();
      loadConversationList();
    }
  } catch (error) {
    hideTyping();
    typewriterFlush();
    clearTimeout(idleTimer);
    console.error('Chat error:', error);
    const aborted = error?.name === 'AbortError';
    // Don't retry a timeout — the user already waited 45s; another 45-90s would be worse. Network
    // blips (non-abort) still get the existing 2x retry.
    if (!aborted && retryCount < 2) {
      console.warn(`Chat fetch failed, retrying (${retryCount + 1}/2)...`);
      isGenerating = false;
      document.getElementById('sendBtn').disabled = false;
      // Brief delay before retry
      await new Promise(r => setTimeout(r, 1500 + retryCount * 1500));
      return sendMessage(retryCount + 1);
    }
    const friendly = t('chat.connection_weak');
    if (responseMode === 'audio' && messageDiv) {
      // Keep any partial text; just replace the spinner in the audio container.
      const ac = messageDiv.querySelector('[id^="audioContainer"]');
      if (ac) ac.innerHTML = `<div class="audio-loading" style="color:#b4884d">${escapeHtml(friendly)}</div>`;
      messageDiv.classList.add('audio-ready');
    } else {
      addMessage('assistant', friendly);
    }
    // The backend refunds on its side; resync the balance so the UI matches.
    fetchCredits();
  }

  isGenerating = false;
  document.getElementById('sendBtn').disabled = false;
  document.getElementById('chatInput').focus();
}

// ============ AUDIO ============
async function generateAudio(text, container, retryCount = 0) {
  container.innerHTML = `<div class="audio-loading"><div class="spinner"></div> ${escapeHtml(t('chat.responding'))}</div>`;
  const token = await getAccessToken();

  try {
    const response = await fetch(`${API_BASE}/api/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ text, conversation_id: currentConversationId }),
    });

    if (response.status === 429) {
      container.innerHTML = `<div class="audio-loading" style="color:#f59e0b">${escapeHtml(t('chat.audio_rate_limit'))}</div>`;
      return;
    }

    if (response.status === 402) {
      container.innerHTML = `<div class="audio-loading" style="color:#f59e0b">${escapeHtml(t('chat.audio_insufficient_credits'))}</div>`;
      sessionStats.creditBalance = Math.max(0, (sessionStats.creditBalance || 0));
      updateCreditDisplay();
      fetchCredits();
      return;
    }

    if (!response.ok) {
      if (retryCount < 2) {
        console.warn('TTS response not ok, retrying...', response.status);
        return generateAudio(text, container, retryCount + 1);
      }
      container.innerHTML = `<div class="audio-loading" style="color:#ef4444">${escapeHtml(t('chat.audio_not_available'))}</div>`;
      return;
    }

    const audioBlob = (await levelSpeechAudio(await response.blob())).blob;

    // Optimistic credit update for TTS (5 credits)
    if (sessionStats.creditBalance !== null) {
      sessionStats.creditBalance = Math.max(0, sessionStats.creditBalance - 5);
      updateCreditDisplay();
    }
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);
    renderAudioPlayer(container, audio);

    // Auto-play and reveal cards
    const messageDiv = container.closest('.message');
    try {
      await audio.play();
      const btn = container.querySelector('.audio-btn');
      if (btn) { btn.textContent = '⏸'; btn.dataset.state = 'playing'; }
    } catch (e) { /* autoplay blocked by browser */ }
    if (messageDiv) messageDiv.classList.add('audio-ready');

    fetchCredits();
  } catch (error) {
    console.error('TTS error:', error);
    if (retryCount < 2) {
      console.warn('TTS fetch failed, retrying...', retryCount + 1);
      return generateAudio(text, container, retryCount + 1);
    }
    container.innerHTML = `<div class="audio-loading" style="color:#ef4444">${escapeHtml(t('chat.audio_gen_error'))}</div>`;
  }
}

async function loadStoredAudio(container, audioPath) {
  container.innerHTML = `<div class="audio-loading"><div class="spinner"></div> ${escapeHtml(t('chat.loading_audio'))}</div>`;
  const token = await getAccessToken();
  try {
    const res = await fetch(`${API_BASE}/api/tts-url?path=${encodeURIComponent(audioPath)}`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!res.ok) {
      container.innerHTML = `<div class="audio-loading" style="color:#999">${escapeHtml(t('chat.audio_unavailable'))}</div>`;
      return;
    }
    const { url } = await res.json();
    let src = url;
    try {
      const audioRes = await fetch(url);
      if (audioRes.ok) src = URL.createObjectURL((await levelSpeechAudio(await audioRes.blob())).blob);
    } catch (_) { /* play the stored file as it is */ }
    const audio = new Audio(src);
    renderAudioPlayer(container, audio);
    const messageDiv = container.closest('.message');
    if (messageDiv) messageDiv.classList.add('audio-ready');
  } catch (err) {
    console.error('Stored audio load error:', err);
    container.innerHTML = `<div class="audio-loading" style="color:#999">${escapeHtml(t('chat.audio_load_error'))}</div>`;
  }
}

// ─── Speech loudness leveling ───
// ElevenLabs returns every segment (and the end of a long segment) at a different loudness,
// measured up to ~12 dB apart in one reading. Decode, follow the speech level over a ~3 s window,
// bring it to one target level, and hand back a WAV blob. Any failure returns the original blob.
const SPEECH_LEVEL_RATE = 32000;
const SPEECH_TARGET_DB = -20;
const SPEECH_MAX_GAIN_DB = 12;

// BEGIN levelSpeechSamples (pure; also run by the Node check in scripts/)
function levelSpeechSamples(x, sampleRate) {
  const blk = Math.max(1, Math.round(sampleRate * 0.05));
  const n = Math.ceil(x.length / blk);
  if (n < 4) return x;
  const pow = new Float64Array(n);
  const peak = new Float64Array(n);
  let maxDb = -Infinity;
  for (let b = 0; b < n; b++) {
    const start = b * blk;
    const end = Math.min(x.length, start + blk);
    let s = 0, p = 0;
    for (let i = start; i < end; i++) { const v = x[i]; s += v * v; const a = v < 0 ? -v : v; if (a > p) p = a; }
    pow[b] = s / (end - start);
    peak[b] = p;
    const d = 10 * Math.log10(pow[b] + 1e-12);
    if (d > maxDb) maxDb = d;
  }
  const gateDb = Math.max(-55, maxDb - 35);
  const cp = new Float64Array(n + 1), cc = new Float64Array(n + 1);
  for (let b = 0; b < n; b++) {
    const speech = 10 * Math.log10(pow[b] + 1e-12) > gateDb;
    cp[b + 1] = cp[b] + (speech ? pow[b] : 0);
    cc[b + 1] = cc[b] + (speech ? 1 : 0);
  }
  const half = 30; // ±1.5 s of 50 ms blocks
  const gDb = new Float64Array(n).fill(NaN);
  let last = NaN;
  for (let b = 0; b < n; b++) {
    const lo = Math.max(0, b - half), hi = Math.min(n, b + half + 1);
    const c = cc[hi] - cc[lo];
    if (c >= 4) {
      const lvl = 10 * Math.log10((cp[hi] - cp[lo]) / c);
      last = Math.max(-SPEECH_MAX_GAIN_DB, Math.min(SPEECH_MAX_GAIN_DB, SPEECH_TARGET_DB - lvl));
    }
    gDb[b] = last;
  }
  const firstValid = gDb.findIndex(v => !Number.isNaN(v));
  if (firstValid === -1) return x;
  for (let b = 0; b < firstValid; b++) gDb[b] = gDb[firstValid];
  // Smooth over ±0.5 s, then keep peaks below full scale
  const sm = 10;
  const pre = new Float64Array(n + 1);
  for (let b = 0; b < n; b++) pre[b + 1] = pre[b] + gDb[b];
  const g = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    const lo = Math.max(0, b - sm), hi = Math.min(n, b + sm + 1);
    let lin = Math.pow(10, ((pre[hi] - pre[lo]) / (hi - lo)) / 20);
    if (peak[b] * lin > 0.95) lin = 0.95 / peak[b];
    g[b] = lin;
  }
  for (let i = 0; i < x.length; i++) {
    const pos = i / blk - 0.5;
    const b0 = Math.max(0, Math.min(n - 1, Math.floor(pos)));
    const b1 = Math.min(n - 1, b0 + 1);
    const f = Math.max(0, Math.min(1, pos - b0));
    const v = x[i] * (g[b0] * (1 - f) + g[b1] * f);
    x[i] = v > 1 ? 1 : (v < -1 ? -1 : v);
  }
  return x;
}
// END levelSpeechSamples

function concatFloat32(parts) {
  const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function encodeWav16(samples, sampleRate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const dv = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sampleRate, true); dv.setUint32(28, sampleRate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, samples.length * 2, true);
  for (let i = 0, o = 44; i < samples.length; i++, o += 2) {
    const v = samples[i];
    dv.setInt16(o, v < 0 ? Math.max(-32768, Math.round(v * 32768)) : Math.min(32767, Math.round(v * 32767)), true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

async function levelSpeechAudio(blob) {
  try {
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Ctx || !blob || blob.size === 0) return { blob, samples: null, rate: 0 };
    const ctx = new Ctx(1, 1, SPEECH_LEVEL_RATE);
    const encoded = await blob.arrayBuffer();
    // Callback form for older Safari; the promise form where supported (both settle once)
    const decoded = await new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(encoded, resolve, reject);
      if (p && typeof p.then === 'function') p.then(resolve, reject);
    });
    const samples = new Float32Array(decoded.length);
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      const ch = decoded.getChannelData(c);
      for (let i = 0; i < ch.length; i++) samples[i] += ch[i] / decoded.numberOfChannels;
    }
    levelSpeechSamples(samples, decoded.sampleRate);
    return { blob: encodeWav16(samples, decoded.sampleRate), samples, rate: decoded.sampleRate };
  } catch (e) {
    console.warn('Speech leveling skipped:', e);
    return { blob, samples: null, rate: 0 };
  }
}

function renderAudioPlayer(container, audio) {
  container.innerHTML = `
    <div class="audio-player">
      <button class="audio-btn" onclick="toggleAudioPlay(this)" data-state="paused">▶</button>
      <div class="audio-progress"><div class="audio-progress-fill"></div></div>
      <span class="audio-time">0:00</span>
    </div>`;

  const playerEl = container.querySelector('.audio-player');
  const progressFill = playerEl.querySelector('.audio-progress-fill');
  const timeEl = playerEl.querySelector('.audio-time');
  const btn = playerEl.querySelector('.audio-btn');
  btn._audio = audio;

  audio.addEventListener('timeupdate', () => {
    if (audio.duration) {
      progressFill.style.width = (audio.currentTime / audio.duration) * 100 + '%';
      const remaining = audio.duration - audio.currentTime;
      timeEl.textContent = Math.floor(remaining / 60) + ':' + Math.floor(remaining % 60).toString().padStart(2, '0');
    }
  });
  audio.addEventListener('ended', () => { btn.textContent = '▶'; btn.dataset.state = 'paused'; progressFill.style.width = '0%'; });
  audio.addEventListener('loadedmetadata', () => {
    timeEl.textContent = Math.floor(audio.duration / 60) + ':' + Math.floor(audio.duration % 60).toString().padStart(2, '0');
  });
}

function toggleAudioPlay(btn) {
  const audio = btn._audio;
  if (!audio) return;
  if (btn.dataset.state === 'paused') {
    audio.play(); btn.textContent = '⏸'; btn.dataset.state = 'playing';
  } else {
    audio.pause(); btn.textContent = '▶'; btn.dataset.state = 'paused';
  }
}

// ============ LANGUAGE SWITCHER ============
async function handleLanguageSwitch(newLang) {
  if (!I18N) return;
  const code = I18N.resolveLanguage(newLang);
  if (!code || code === I18N.lang) return;
  I18N.setStoredLanguage(code);
  try {
    // Save the choice to the account so e-mails and other devices follow it. Navigation must not
    // depend on it, but give a slow connection a fair chance before leaving the page.
    await Promise.race([
      (async () => {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (session) {
          const { error } = await supabaseClient.auth.updateUser({ data: { language: code } });
          if (error) console.warn('Saving the language to the account failed:', error.message);
        }
      })(),
      new Promise((resolve) => setTimeout(resolve, 4000)),
    ]);
  } catch (e) {
    console.warn('Saving the language to the account failed:', e);
  }
  window.location.assign('/' + code + '/' + window.location.search + window.location.hash);
}

function initLanguageSwitchers() {
  const selects = document.querySelectorAll('[data-lang-switcher]');
  selects.forEach((select) => {
    if (I18N && select.value !== I18N.lang) {
      select.value = I18N.lang;
    }
    select.addEventListener('change', (e) => {
      handleLanguageSwitch(e.target.value);
    });
  });
}

// ============ INIT ============
let appStarted = false;

function startApp() {
  if (appStarted || window.AIZ_REDIRECTING) return;
  appStarted = true;

  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  window.addEventListener('aiz-consent-change', (e) => {
    syncConsentToServer(e.detail && e.detail.granted, e.detail && e.detail.decidedAt);
  });

  // Close modal on overlay click
  document.addEventListener('click', (event) => {
    const modal = document.getElementById('purchaseModal');
    if (event.target === modal) closePurchaseModal();
  });

  document.getElementById('chatInput').addEventListener('input', function() { autoResize(this); });
  document.getElementById('authEmail').addEventListener('keydown', (e) => { if (e.key === 'Enter') document.getElementById('authPassword').focus(); });
  document.getElementById('authPassword').addEventListener('keydown', (e) => { if (e.key === 'Enter') handleLogin(); });

  // Expose globals for onclick handlers
  window.sendSuggestion = sendSuggestion;
  window.handleKeyDown = handleKeyDown;
  window.sendMessage = sendMessage;
  window.setMode = setMode;
  window.confirmMode = confirmMode;
  window.handleLogin = handleLogin;
  window.handleRegister = handleRegister;
  window.handleLogout = handleLogout;
  window.handleForgotPassword = handleForgotPassword;
  window.toggleAuthMode = toggleAuthMode;
  window.toggleAudioPlay = toggleAudioPlay;
  window.startNewConversation = startNewConversation;
  window.openPurchaseModal = openPurchaseModal;
  window.closePurchaseModal = closePurchaseModal;
  window.purchaseCredits = purchaseCredits;
  window.switchPurchaseTab = switchPurchaseTab;
  window.subscribeTier = subscribeTier;
  window.openBillingPortal = openBillingPortal;
  window.submitNewPassword = submitNewPassword;
  window.handleLanguageSwitch = handleLanguageSwitch;

  document.getElementById('authDob')?.addEventListener('input', function(e) {
    const cleaned = this.value.replace(/[^\d./]/g, '').slice(0, 10);
    // If the user is deleting or typing manual '.' / '/' separators (e.g. 15.04.1990 or 1.5.1990),
    // preserve their separators instead of rewriting them.
    if (cleaned.includes('.') || (e && typeof e.inputType === 'string' && e.inputType.startsWith('delete'))) {
      this.value = cleaned;
      return;
    }
    let v = cleaned.replace(/\D/g, '').slice(0, 8);
    if (v.length >= 5) v = v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4);
    else if (v.length >= 3) v = v.slice(0, 2) + '/' + v.slice(2);
    this.value = v;
  });

  initLanguageSwitchers();
  initAuth();

  // Load Stripe-managed prices once at startup (the purchase modal also refreshes them).
  loadStripePrices();
}

if (window.AIZ_GEO_DECISION && typeof window.AIZ_GEO_DECISION.then === 'function') {
  if (!window.AIZ_REDIRECTING) {
    window.AIZ_GEO_DECISION.then((decision) => {
      if (decision === 'redirect' || window.AIZ_REDIRECTING) return;
      startApp();
    }, () => {
      if (!window.AIZ_REDIRECTING) startApp();
    });
  }
} else {
  startApp();
}
