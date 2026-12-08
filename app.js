'use strict';

// ============ CONFIG ============
// Per host: production on aizdenka.com, staging elsewhere (config.js).
const API_BASE = window.AIZ_CONFIG.apiBase;
const SUPABASE_URL = window.AIZ_CONFIG.supabaseUrl;
const SUPABASE_ANON_KEY = window.AIZ_CONFIG.supabaseAnonKey;

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let responseMode = 'text';
let modeLockedForConversation = false;
let conversationHistory = [];
let isGenerating = false;
let currentConversationId = null;
let isAdmin = false;

// ============ HEALTH CARD DATA ============
const CARD_IMAGE_BASE = 'images/karty_zdravi/';
const CARD_DATA = {
  1: { name: 'Anorexie', image: CARD_IMAGE_BASE + '0.webp' },
  2: { name: 'Astma, dýchání', image: CARD_IMAGE_BASE + '1.webp' },
  3: { name: 'Bolesti', image: CARD_IMAGE_BASE + '2.webp' },
  4: { name: 'Děloha', image: CARD_IMAGE_BASE + '3.webp' },
  5: { name: 'Dětské nemoci', image: CARD_IMAGE_BASE + '4.webp' },
  6: { name: 'Chrápání', image: CARD_IMAGE_BASE + '5.webp' },
  7: { name: 'Chudokrevnost', image: CARD_IMAGE_BASE + '6.webp' },
  8: { name: 'Imunitní systém', image: CARD_IMAGE_BASE + '7.webp' },
  9: { name: 'Infarkt', image: CARD_IMAGE_BASE + '8.webp' },
  10: { name: 'Játra', image: CARD_IMAGE_BASE + '9.webp' },
  11: { name: 'Jícen', image: CARD_IMAGE_BASE + '10.webp' },
  12: { name: 'Klouby', image: CARD_IMAGE_BASE + '11.webp' },
  13: { name: 'Kolena', image: CARD_IMAGE_BASE + '12.webp' },
  14: { name: 'Konečník', image: CARD_IMAGE_BASE + '13.webp' },
  15: { name: 'Krev', image: CARD_IMAGE_BASE + '14.webp' },
  16: { name: 'Křeče', image: CARD_IMAGE_BASE + '15.webp' },
  17: { name: 'Kůže', image: CARD_IMAGE_BASE + '16.webp' },
  18: { name: 'Kvasinky', image: CARD_IMAGE_BASE + '17.webp' },
  19: { name: 'Ledviny', image: CARD_IMAGE_BASE + '18.webp' },
  20: { name: 'Lokty', image: CARD_IMAGE_BASE + '19.webp' },
  21: { name: 'Mandle', image: CARD_IMAGE_BASE + '20.webp' },
  22: { name: 'Močové cesty', image: CARD_IMAGE_BASE + '21.webp' },
  23: { name: 'Cukrovka', image: CARD_IMAGE_BASE + '22.webp' },
  24: { name: 'Mozková mrtvice', image: CARD_IMAGE_BASE + '23.webp' },
  25: { name: 'Nadváha', image: CARD_IMAGE_BASE + '24.webp' },
  26: { name: 'Nehty', image: CARD_IMAGE_BASE + '25.webp' },
  27: { name: 'Nechuť k jídlu', image: CARD_IMAGE_BASE + '26.webp' },
  28: { name: 'Nohy', image: CARD_IMAGE_BASE + '27.webp' },
  29: { name: 'Oči', image: CARD_IMAGE_BASE + '28.webp' },
  30: { name: 'Pálení žáhy', image: CARD_IMAGE_BASE + '29.webp' },
  31: { name: 'Plíce', image: CARD_IMAGE_BASE + '30.webp' },
  32: { name: 'Ploténky', image: CARD_IMAGE_BASE + '31.webp' },
  33: { name: 'Pohlavní orgány', image: CARD_IMAGE_BASE + '32.webp' },
  34: { name: 'Popraskané paty', image: CARD_IMAGE_BASE + '33.webp' },
  35: { name: 'Prostata', image: CARD_IMAGE_BASE + '34.webp' },
  36: { name: 'Rakovina', image: CARD_IMAGE_BASE + '35.webp' },
  37: { name: 'Revma', image: CARD_IMAGE_BASE + '36.webp' },
  38: { name: 'Ruce', image: CARD_IMAGE_BASE + '37.webp' },
  39: { name: 'Slepé střevo', image: CARD_IMAGE_BASE + '38.webp' },
  40: { name: 'Slezina', image: CARD_IMAGE_BASE + '39.webp' },
  41: { name: 'Slinivka', image: CARD_IMAGE_BASE + '40.webp' },
  42: { name: 'Srdce', image: CARD_IMAGE_BASE + '41.webp' },
  43: { name: 'Střevo', image: CARD_IMAGE_BASE + '42.webp' },
  44: { name: 'Štítná žláza', image: CARD_IMAGE_BASE + '43.webp' },
  45: { name: 'Uši', image: CARD_IMAGE_BASE + '44.webp' },
  46: { name: 'Úraz / Zranění', image: CARD_IMAGE_BASE + '45.webp' },
  47: { name: 'Vajíčka', image: CARD_IMAGE_BASE + '46.webp' },
  48: { name: 'Vlasy / Plešatost', image: CARD_IMAGE_BASE + '47.webp' },
  49: { name: 'Vrozené vady', image: CARD_IMAGE_BASE + '48.webp' },
  50: { name: 'Záda / Páteř', image: CARD_IMAGE_BASE + '49.webp' },
  51: { name: 'Závislost', image: CARD_IMAGE_BASE + '52.webp' },
  52: { name: 'Zuby', image: CARD_IMAGE_BASE + '53.webp' },
  53: { name: 'Žaludek', image: CARD_IMAGE_BASE + '57.webp' },
  54: { name: 'Žíly a žilní systém', image: CARD_IMAGE_BASE + '55.webp' },
  55: { name: 'Žlučník', image: CARD_IMAGE_BASE + '56.webp' },
  56: { name: 'Žlázy', image: CARD_IMAGE_BASE + 'zlazy.webp' },
  57: { name: 'Žlučník', image: CARD_IMAGE_BASE + 'zlucnik.webp' },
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

const CARD_POSITIONS = ['Minulost', 'Přítomnost', 'Budoucnost'];
// Supports both old format [CARD:N:name] and new [CARD:deck:N:name] (exactly 3 capture groups)
const CARD_MARKER_REGEX = /\[CARD:(?:(health|magic|tarot):)?(\d+):([^\]]+)\]/g;
// Deck offer written by the assistant: [DECK_OFFER:magic,tarot] or [DECK_OFFER:magic,tarot,health]
const DECK_OFFER_REGEX = /\[DECK_OFFER:([a-z,\s]+)\]\n?/g;

// Magic map card images — hosted on GitHub Pages alongside health cards
const MAGIC_MAP_IMAGE_BASE = 'images/karty_mapy/';
const MAGIC_MAP_DATA = {
  1: { name: 'Sběratelka kostí', image: MAGIC_MAP_IMAGE_BASE + '1.jpg' },
  2: { name: 'Vlídná zahradnice', image: MAGIC_MAP_IMAGE_BASE + '2.jpg' },
  3: { name: 'Čaroděj vnímavosti', image: MAGIC_MAP_IMAGE_BASE + '3.jpg' },
  4: { name: 'Duch místa', image: MAGIC_MAP_IMAGE_BASE + '4.jpg' },
  5: { name: 'Skřítci', image: MAGIC_MAP_IMAGE_BASE + '5.jpg' },
  6: { name: 'Hora', image: MAGIC_MAP_IMAGE_BASE + '6.jpg' },
  7: { name: 'Do neznáma', image: MAGIC_MAP_IMAGE_BASE + '7.jpg' },
  8: { name: 'Setkání', image: MAGIC_MAP_IMAGE_BASE + '8.jpg' },
  9: { name: 'Bouře', image: MAGIC_MAP_IMAGE_BASE + '9.jpg' },
  10: { name: 'Kamenité dno', image: MAGIC_MAP_IMAGE_BASE + '10.jpg' },
  11: { name: 'Získání rovnováhy', image: MAGIC_MAP_IMAGE_BASE + '11.jpg' },
  12: { name: 'Pomalu, ale jistě', image: MAGIC_MAP_IMAGE_BASE + '12.jpg' },
  13: { name: 'Samota', image: MAGIC_MAP_IMAGE_BASE + '13.jpg' },
  14: { name: 'Svézt se na vlně', image: MAGIC_MAP_IMAGE_BASE + '14.jpg' },
  15: { name: 'Cirkus jedné manéže', image: MAGIC_MAP_IMAGE_BASE + '15.jpg' },
  16: { name: 'Záchrana', image: MAGIC_MAP_IMAGE_BASE + '16.jpg' },
  17: { name: 'Země duchů', image: MAGIC_MAP_IMAGE_BASE + '17.jpg' },
  18: { name: 'Zázračný pramen', image: MAGIC_MAP_IMAGE_BASE + '18.jpg' },
  19: { name: 'Dračí doupě', image: MAGIC_MAP_IMAGE_BASE + '19.jpg' },
  20: { name: 'Let', image: MAGIC_MAP_IMAGE_BASE + '20.jpg' },
  21: { name: 'Pole snů', image: MAGIC_MAP_IMAGE_BASE + '21.jpg' },
  22: { name: 'Úmysl', image: MAGIC_MAP_IMAGE_BASE + '22.jpg' },
  23: { name: 'Palác ze zlata', image: MAGIC_MAP_IMAGE_BASE + '23.jpg' },
  24: { name: 'Uvízlý v blátě', image: MAGIC_MAP_IMAGE_BASE + '24.jpg' },
  25: { name: 'Proměna', image: MAGIC_MAP_IMAGE_BASE + '25.jpg' },
  26: { name: 'Krutý mráz', image: MAGIC_MAP_IMAGE_BASE + '26.jpg' },
  27: { name: 'Domov', image: MAGIC_MAP_IMAGE_BASE + '27.jpg' },
  28: { name: 'Pohyb', image: MAGIC_MAP_IMAGE_BASE + '28.jpg' },
  29: { name: 'Vstup do života', image: MAGIC_MAP_IMAGE_BASE + '29.jpg' },
  30: { name: 'Volba', image: MAGIC_MAP_IMAGE_BASE + '30.jpg' },
  31: { name: 'Vypráhlá poušť', image: MAGIC_MAP_IMAGE_BASE + '31.jpg' },
  32: { name: 'Zázračná modlitba', image: MAGIC_MAP_IMAGE_BASE + '32.jpg' },
  33: { name: 'Vrcholky štěstí', image: MAGIC_MAP_IMAGE_BASE + '33.jpg' },
  34: { name: 'Jiskra', image: MAGIC_MAP_IMAGE_BASE + '34.jpg' },
  35: { name: 'Vzdělání', image: MAGIC_MAP_IMAGE_BASE + '35.jpg' },
  36: { name: 'Závazek', image: MAGIC_MAP_IMAGE_BASE + '36.jpg' },
  37: { name: 'Úklid domu', image: MAGIC_MAP_IMAGE_BASE + '37.jpg' },
  38: { name: 'Vyléčit zranění', image: MAGIC_MAP_IMAGE_BASE + '38.jpg' },
  39: { name: 'Chránit poklad', image: MAGIC_MAP_IMAGE_BASE + '39.jpg' },
  40: { name: 'Následuj vůdce', image: MAGIC_MAP_IMAGE_BASE + '40.jpg' },
  41: { name: 'Nečekaní hosté', image: MAGIC_MAP_IMAGE_BASE + '41.jpg' },
  42: { name: 'Otevřeno dokořán', image: MAGIC_MAP_IMAGE_BASE + '42.jpg' },
  43: { name: 'Detaily, detaily', image: MAGIC_MAP_IMAGE_BASE + '43.jpg' },
  44: { name: 'Síla', image: MAGIC_MAP_IMAGE_BASE + '44.jpg' },
  45: { name: 'Smutné objetí', image: MAGIC_MAP_IMAGE_BASE + '45.jpg' },
  46: { name: 'Rozchod', image: MAGIC_MAP_IMAGE_BASE + '46.jpg' },
  47: { name: 'Posvátné jezírko', image: MAGIC_MAP_IMAGE_BASE + '47.jpg' },
  48: { name: 'Studna přání', image: MAGIC_MAP_IMAGE_BASE + '48.jpg' },
  49: { name: 'Amulet', image: MAGIC_MAP_IMAGE_BASE + '49.jpg' },
  50: { name: 'Kompas', image: MAGIC_MAP_IMAGE_BASE + '50.jpg' },
  51: { name: 'Měsíční svit', image: MAGIC_MAP_IMAGE_BASE + '51.jpg' },
  52: { name: 'Magická hybná síla', image: MAGIC_MAP_IMAGE_BASE + '52.jpg' },
  53: { name: 'Naslouchání', image: MAGIC_MAP_IMAGE_BASE + '53.jpg' },
  54: { name: 'Povzbuzení', image: MAGIC_MAP_IMAGE_BASE + '54.jpg' },
};

// Tarot (third deck). Card names only: the images are licensed separately and are deployed to
// staging only, so on any host without them the named fallback face is shown instead.
const TAROT_IMAGE_BASE = 'images/karty_tarot/';
const TAROT_DATA = {
  1: { name: 'Blázen', image: TAROT_IMAGE_BASE + '1.webp' },
  2: { name: 'Mág', image: TAROT_IMAGE_BASE + '2.webp' },
  3: { name: 'Velekněžka', image: TAROT_IMAGE_BASE + '3.webp' },
  4: { name: 'Císařovna', image: TAROT_IMAGE_BASE + '4.webp' },
  5: { name: 'Císař', image: TAROT_IMAGE_BASE + '5.webp' },
  6: { name: 'Velekněz', image: TAROT_IMAGE_BASE + '6.webp' },
  7: { name: 'Milenci', image: TAROT_IMAGE_BASE + '7.webp' },
  8: { name: 'Vůz', image: TAROT_IMAGE_BASE + '8.webp' },
  9: { name: 'Síla', image: TAROT_IMAGE_BASE + '9.webp' },
  10: { name: 'Poustevník', image: TAROT_IMAGE_BASE + '10.webp' },
  11: { name: 'Kolo štěstí', image: TAROT_IMAGE_BASE + '11.webp' },
  12: { name: 'Spravedlnost', image: TAROT_IMAGE_BASE + '12.webp' },
  13: { name: 'Viselec', image: TAROT_IMAGE_BASE + '13.webp' },
  14: { name: 'Smrt', image: TAROT_IMAGE_BASE + '14.webp' },
  15: { name: 'Umírněnost', image: TAROT_IMAGE_BASE + '15.webp' },
  16: { name: 'Ďábel', image: TAROT_IMAGE_BASE + '16.webp' },
  17: { name: 'Věž', image: TAROT_IMAGE_BASE + '17.webp' },
  18: { name: 'Hvězda', image: TAROT_IMAGE_BASE + '18.webp' },
  19: { name: 'Měsíc', image: TAROT_IMAGE_BASE + '19.webp' },
  20: { name: 'Slunce', image: TAROT_IMAGE_BASE + '20.webp' },
  21: { name: 'Soud', image: TAROT_IMAGE_BASE + '21.webp' },
  22: { name: 'Svět', image: TAROT_IMAGE_BASE + '22.webp' },
  23: { name: 'Eso pohárů', image: TAROT_IMAGE_BASE + '23.webp' },
  24: { name: 'Dvojka pohárů', image: TAROT_IMAGE_BASE + '24.webp' },
  25: { name: 'Trojka pohárů', image: TAROT_IMAGE_BASE + '25.webp' },
  26: { name: 'Čtyřka pohárů', image: TAROT_IMAGE_BASE + '26.webp' },
  27: { name: 'Pětka pohárů', image: TAROT_IMAGE_BASE + '27.webp' },
  28: { name: 'Šestka pohárů', image: TAROT_IMAGE_BASE + '28.webp' },
  29: { name: 'Sedmička pohárů', image: TAROT_IMAGE_BASE + '29.webp' },
  30: { name: 'Osmička pohárů', image: TAROT_IMAGE_BASE + '30.webp' },
  31: { name: 'Devítka pohárů', image: null, placeholder: 'Obrázek připravujeme' },
  32: { name: 'Desítka pohárů', image: TAROT_IMAGE_BASE + '32.webp' },
  33: { name: 'Páže pohárů', image: TAROT_IMAGE_BASE + '33.webp' },
  34: { name: 'Rytíř pohárů', image: TAROT_IMAGE_BASE + '34.webp' },
  35: { name: 'Královna pohárů', image: TAROT_IMAGE_BASE + '35.webp' },
  36: { name: 'Král pohárů', image: TAROT_IMAGE_BASE + '36.webp' },
  37: { name: 'Eso holí', image: TAROT_IMAGE_BASE + '37.webp' },
  38: { name: 'Dvojka holí', image: TAROT_IMAGE_BASE + '38.webp' },
  39: { name: 'Trojka holí', image: TAROT_IMAGE_BASE + '39.webp' },
  40: { name: 'Čtyřka holí', image: TAROT_IMAGE_BASE + '40.webp' },
  41: { name: 'Pětka holí', image: TAROT_IMAGE_BASE + '41.webp' },
  42: { name: 'Šestka holí', image: TAROT_IMAGE_BASE + '42.webp' },
  43: { name: 'Sedmička holí', image: TAROT_IMAGE_BASE + '43.webp' },
  44: { name: 'Osmička holí', image: TAROT_IMAGE_BASE + '44.webp' },
  45: { name: 'Devítka holí', image: TAROT_IMAGE_BASE + '45.webp' },
  46: { name: 'Desítka holí', image: TAROT_IMAGE_BASE + '46.webp' },
  47: { name: 'Páže holí', image: TAROT_IMAGE_BASE + '47.webp' },
  48: { name: 'Rytíř holí', image: TAROT_IMAGE_BASE + '48.webp' },
  49: { name: 'Královna holí', image: TAROT_IMAGE_BASE + '49.webp' },
  50: { name: 'Král holí', image: TAROT_IMAGE_BASE + '50.webp' },
  51: { name: 'Eso mečů', image: TAROT_IMAGE_BASE + '51.webp' },
  52: { name: 'Dvojka mečů', image: TAROT_IMAGE_BASE + '52.webp' },
  53: { name: 'Trojka mečů', image: TAROT_IMAGE_BASE + '53.webp' },
  54: { name: 'Čtyřka mečů', image: TAROT_IMAGE_BASE + '54.webp' },
  55: { name: 'Pětka mečů', image: TAROT_IMAGE_BASE + '55.webp' },
  56: { name: 'Šestka mečů', image: TAROT_IMAGE_BASE + '56.webp' },
  57: { name: 'Sedmička mečů', image: TAROT_IMAGE_BASE + '57.webp' },
  58: { name: 'Osmička mečů', image: TAROT_IMAGE_BASE + '58.webp' },
  59: { name: 'Devítka mečů', image: TAROT_IMAGE_BASE + '59.webp' },
  60: { name: 'Desítka mečů', image: TAROT_IMAGE_BASE + '60.webp' },
  61: { name: 'Páže mečů', image: TAROT_IMAGE_BASE + '61.webp' },
  62: { name: 'Rytíř mečů', image: TAROT_IMAGE_BASE + '62.webp' },
  63: { name: 'Královna mečů', image: TAROT_IMAGE_BASE + '63.webp' },
  64: { name: 'Král mečů', image: TAROT_IMAGE_BASE + '64.webp' },
  65: { name: 'Eso pentaklů', image: TAROT_IMAGE_BASE + '65.webp' },
  66: { name: 'Dvojka pentaklů', image: TAROT_IMAGE_BASE + '66.webp' },
  67: { name: 'Trojka pentaklů', image: TAROT_IMAGE_BASE + '67.webp' },
  68: { name: 'Čtyřka pentaklů', image: TAROT_IMAGE_BASE + '68.webp' },
  69: { name: 'Pětka pentaklů', image: TAROT_IMAGE_BASE + '69.webp' },
  70: { name: 'Šestka pentaklů', image: TAROT_IMAGE_BASE + '70.webp' },
  71: { name: 'Sedmička pentaklů', image: TAROT_IMAGE_BASE + '71.webp' },
  72: { name: 'Osmička pentaklů', image: TAROT_IMAGE_BASE + '72.webp' },
  73: { name: 'Devítka pentaklů', image: TAROT_IMAGE_BASE + '73.webp' },
  74: { name: 'Desítka pentaklů', image: TAROT_IMAGE_BASE + '74.webp' },
  75: { name: 'Páže pentaklů', image: TAROT_IMAGE_BASE + '75.webp' },
  76: { name: 'Rytíř pentaklů', image: TAROT_IMAGE_BASE + '76.webp' },
  77: { name: 'Královna pentaklů', image: TAROT_IMAGE_BASE + '77.webp' },
  78: { name: 'Král pentaklů', image: TAROT_IMAGE_BASE + '78.webp' },
};

// One registry for everything that differs per deck.
const DECKS = {
  health: { name: 'Karty zdraví', spreadLabel: '✦ Karty zdraví ✦', chipIcon: '💊', fallbackIcon: '🃏', cardClass: null, backClass: null, data: CARD_DATA },
  magic: { name: 'Kouzelné mapy', spreadLabel: '✦ Kouzelné mapy ✦', chipIcon: '🗺️', fallbackIcon: '🗺️', cardClass: 'magic-card', backClass: 'magic-back', data: MAGIC_MAP_DATA },
  tarot: { name: 'Tarot', spreadLabel: '✦ Tarot ✦', chipIcon: '🔮', fallbackIcon: '🔮', cardClass: 'tarot-card', backClass: 'tarot-back', data: TAROT_DATA },
};

/** Deck settings for a marker's deck; old markers without a deck are health cards. */
function deckOf(deckType) {
  return DECKS[deckType] || DECKS.health;
}

/** Decks offered by a [DECK_OFFER:...] marker in an assistant message, or null. */
function parseDeckOffer(text) {
  DECK_OFFER_REGEX.lastIndex = 0;
  const match = DECK_OFFER_REGEX.exec(text || '');
  DECK_OFFER_REGEX.lastIndex = 0;
  if (!match) return null;
  const decks = [...new Set(match[1].split(',').map(d => d.trim()).filter(d => DECKS[d]))];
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
    chip.textContent = `${DECKS[key].chipIcon} ${DECKS[key].name}`;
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
  let { data: { session } } = await supabaseClient.auth.getSession();
  if (session?.access_token) return session.access_token;
  const { data: refreshed } = await supabaseClient.auth.refreshSession();
  return refreshed?.session?.access_token || null;
}

let chatInitialized = false;

async function initAuth() {
  // Check URL hash for Supabase auth errors (expired links, invalid OTP, etc.)
  checkUrlHashErrors();

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session && !chatInitialized) {
    showChat(session.user);
    chatInitialized = true;
  } else {
    showAuthScreen();
  }

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && session) {
      // User clicked the password reset link in their email
      showPasswordResetModal();
      return;
    }
    if (event === 'SIGNED_IN' && session && !chatInitialized) {
      showChat(session.user);
      chatInitialized = true;
    } else if (event === 'SIGNED_OUT') {
      chatInitialized = false;
      showAuthScreen();
    }
    // TOKEN_REFRESHED and repeat SIGNED_IN events are ignored
  });
}
/**
 * Parse Supabase error params from URL hash and display a user-friendly Czech message.
 * Supabase redirects with hash fragments like:
 *   #error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired
 */
function checkUrlHashErrors() {
  const hash = window.location.hash;
  if (!hash || !hash.includes('error=')) return;

  const params = new URLSearchParams(hash.substring(1));
  const errorCode = params.get('error_code') || params.get('error') || '';

  const ERROR_MESSAGES = {
    'otp_expired': 'Odkaz pro obnovení hesla vypršel. Požádejte prosím o nový.',
    'access_denied': 'Přístup zamítnut. Odkaz je neplatný nebo již byl použit.',
    'otp_disabled': 'Odkaz je neplatný. Požádejte prosím o nový.',
    'validation_failed': 'Odkaz je neplatný. Požádejte prosím o nový.',
  };

  const message = ERROR_MESSAGES[errorCode] || 'Odkaz je neplatný nebo vypršel. Zkuste to prosím znovu.';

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

async function handleLogin() {
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const errorEl = document.getElementById('authError');
  errorEl.textContent = '';

  if (!email || !password) {
    errorEl.textContent = 'Vyplňte email a heslo.';
    return;
  }

  setAuthLoading(true);
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  setAuthLoading(false);

  if (error) {
    errorEl.textContent = 'Neplatné přihlašovací údaje.';
  }
}

async function handleRegister() {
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
    errorEl.textContent = 'Vyplňte prosím své křestní jméno.';
    return;
  }
  if (!email || !password) {
    errorEl.textContent = 'Vyplňte email a heslo.';
    return;
  }
  if (password.length < 6) {
    errorEl.textContent = 'Heslo musí mít alespoň 6 znaků.';
    return;
  }
  if (password !== passwordConfirm) {
    errorEl.textContent = 'Hesla se neshodují.';
    return;
  }
  let dob = '';
  if (!dobRaw) {
    errorEl.textContent = 'Vyplňte prosím datum narození.';
    return;
  }
  const m = dobRaw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) {
    errorEl.textContent = 'Datum narození musí být ve formátu dd/mm/yyyy.';
    return;
  }
  dob = `${m[3]}-${m[2]}-${m[1]}`;
  if (!gdprConsent) {
    errorEl.textContent = 'Pro zpracování data narození je nutný souhlas s GDPR.';
    return;
  }

  setAuthLoading(true);
  const displayName = lastName ? `${firstName} ${lastName}` : firstName;
  const { data, error } = await supabaseClient.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: window.location.origin + window.location.pathname,
      data: {
        display_name: displayName,
        first_name: firstName,
        last_name: lastName || null,
        date_of_birth: dob || null,
      },
    },
  });
  setAuthLoading(false);

  console.log('SignUp result:', { data, error });

  if (error) {
    console.error('Registration error:', error.message, error.status, error);
    if (error.message?.includes('already registered') || error.message?.includes('already been registered')) {
      errorEl.textContent = 'Tento email je již zaregistrován. Zkuste se přihlásit.';
    } else if (error.message?.includes('rate limit') || error.status === 429) {
      errorEl.textContent = 'Příliš mnoho pokusů. Zkuste to za chvíli.';
    } else if (error.message?.includes('email') && error.message?.includes('not authorized')) {
      errorEl.textContent = 'Tento email nelze použít pro registraci.';
    } else {
      errorEl.textContent = `Registrace selhala: ${error.message || 'Neznámá chyba'}`;
    }
  } else if (data?.user?.identities?.length === 0) {
    errorEl.textContent = 'Tento email je již zaregistrován. Zkuste se přihlásit.';
  } else {
    errorEl.style.color = '#22c55e';
    errorEl.textContent = 'Registrace úspěšná! Zkontrolujte email pro potvrzení.';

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
    document.getElementById('registerBtn').textContent = '✓ Registrováno';
  }
}

async function handleLogout() {
  await supabaseClient.auth.signOut();
}

async function handleForgotPassword() {
  const email = document.getElementById('authEmail').value.trim();
  const errorEl = document.getElementById('authError');
  const forgotBtn = document.querySelector('[onclick="handleForgotPassword()"]');
  if (!email) {
    errorEl.textContent = 'Zadejte email pro obnovení hesla.';
    return;
  }
  // Disable button immediately to prevent multiple clicks
  if (forgotBtn) {
    forgotBtn.disabled = true;
    forgotBtn.textContent = 'Odesílám...';
  }
  errorEl.textContent = '';
  errorEl.style.color = '';
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + window.location.pathname,
  });
  if (!error) {
    errorEl.style.color = '#22c55e';
    errorEl.textContent = 'Odkaz pro obnovení hesla byl odeslán na váš email.';
    // Keep button disabled for 30s to prevent spam
    setTimeout(() => {
      if (forgotBtn) {
        forgotBtn.disabled = false;
        forgotBtn.textContent = 'Zapomněli jste heslo?';
      }
    }, 30000);
  } else {
    errorEl.textContent = 'Nepodařilo se odeslat odkaz.';
    if (forgotBtn) {
      forgotBtn.disabled = false;
      forgotBtn.textContent = 'Zapomněli jste heslo?';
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
      <h3 style="margin-bottom:1rem;text-align:center">&#128273; Nastavte si nov&eacute; heslo</h3>
      <input type="password" class="auth-input" id="newPassword" placeholder="Nov&eacute; heslo" autocomplete="new-password" style="margin-bottom:.6rem">
      <input type="password" class="auth-input" id="newPasswordConfirm" placeholder="Zopakujte nov&eacute; heslo" autocomplete="new-password" style="margin-bottom:.8rem">
      <button type="button" class="btn-enter" onclick="submitNewPassword()" id="resetSubmitBtn">Nastavit nov&eacute; heslo</button>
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
    errorEl.textContent = 'Heslo mus\u00ed m\u00edt alespo\u0148 6 znak\u016f.';
    return;
  }
  if (password !== confirm) {
    errorEl.textContent = 'Hesla se neshoduj\u00ed.';
    return;
  }

  btn.disabled = true;
  const { error } = await supabaseClient.auth.updateUser({ password });
  btn.disabled = false;

  if (!error) {
    errorEl.style.color = '#22c55e';
    errorEl.textContent = 'Heslo bylo \u00fasp\u011b\u0161n\u011b zm\u011bn\u011bno!';
    setTimeout(() => {
      const modal = document.getElementById('passwordResetModal');
      if (modal) modal.remove();
      if (window.location.hash) {
        history.replaceState(null, '', window.location.pathname);
      }
    }, 1500);
  } else {
    errorEl.textContent = 'Nepoda\u0159ilo se zm\u011bnit heslo: ' + (error.message || 'Nezn\u00e1m\u00e1 chyba');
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
  registerBtn.textContent = 'Registrovat se';
  errorEl.textContent = '';
  errorEl.style.color = '';

  const isRegister = registerFields.classList.toggle('hidden');

  if (!isRegister) {
    loginBtn.classList.add('hidden');
    registerBtn.classList.remove('hidden');
    confirmField.classList.remove('hidden');
    toggleLink.textContent = 'Již máte účet? Přihlásit se';
  } else {
    loginBtn.classList.remove('hidden');
    registerBtn.classList.add('hidden');
    confirmField.classList.add('hidden');
    confirmField.value = '';
    toggleLink.textContent = 'Nemáte účet? Registrovat se';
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
    userNameEl.setAttribute('aria-label', `Nastavení soukromí a měření — ${user.email}`);
  }

  // Admin detection
  isAdmin = user.app_metadata?.role === 'admin';
  const adminLink = document.getElementById('adminLink');
  if (adminLink) {
    adminLink.classList.toggle('hidden', !isAdmin);
  }
  // 1 Kč test purchase — lets us exercise the live payment and conversion-tracking
  // chain without a 390 Kč charge. The backend rejects it for non-admins regardless.
  const testCard = document.getElementById('testPackageCard');
  if (testCard) {
    testCard.classList.toggle('hidden', !isAdmin);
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
    titleSpan.textContent = conv.title || 'Nová konzultace';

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
    updateTitleBar(data.conversation?.title || 'Nová konzultace');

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
  updateTitleBar('Nová konzultace');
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
  btn.innerHTML = '🔊 Přehrát hlasem';
  btn.onclick = async () => {
    btn.disabled = true;
    btn.textContent = '⏳ Generuji...';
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
      <h3>Vítejte u AI Zdenky</h3>
      <p>Jsem AI asistentka inspirovaná Zdenkou Filipovou. Mohu vám nabídnout osobní vedení, inspiraci a podporu pro každodenní život.</p>

      <div class="welcome-section">
        <div class="welcome-section-title">🔮 Zeptejte se na cokoliv</div>
        <div class="suggestions">
          <div class="suggestion" onclick="sendSuggestion(this)">Jak mohu změnit svůj život?</div>
          <div class="suggestion" onclick="sendSuggestion(this)">Potřebuji radu ohledně vztahu</div>
          <div class="suggestion" onclick="sendSuggestion(this)">Hledám směr, kudy dál</div>
          <div class="suggestion" onclick="sendSuggestion(this)">Jak najít vnitřní klid?</div>
        </div>
      </div>

      <div class="welcome-section">
        <div class="welcome-section-title">🃏 Kartové výklady</div>
        <div class="suggestions card-suggestions">
          <div class="suggestion suggestion-card" data-deck="magic" onclick="sendSuggestion(this)">🗺️ Vylož mi kouzelné mapy</div>
          <div class="suggestion suggestion-card" data-deck="tarot" onclick="sendSuggestion(this)">🔮 Vylož mi tarot</div>
          <div class="suggestion suggestion-card" data-deck="health" onclick="sendSuggestion(this)">💊 Vylož mi karty zdraví</div>
          <div class="suggestion suggestion-card" onclick="sendSuggestion(this)">🃏 Vylož mi karty</div>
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
      if (el) el.textContent = '💎 Kredity: —';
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
  arrow.innerHTML = '<div class="arrow-icon">☝️</div><div class="arrow-label">Klikn\u011bte sem</div>';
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

// Prices mirrored from the backend (purchase.js CREDIT_PACKAGES / subscription.js
// SUBSCRIPTION_TIERS) purely so begin_checkout can carry a value. The amount actually
// reported as revenue is always the one Stripe charged, read server-side.
const CHECKOUT_PRICES_CZK = {
  small: 390, medium: 890, large: 1990,
  svetlo: 550, cesta: 1490, zmena: 2800,
  test: 20, // admin-only verification purchase — kept here so begin_checkout fires for it too
};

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
    window.open('soukromi.html', '_blank');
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

window.addEventListener('aiz-consent-change', (e) => {
  syncConsentToServer(e.detail && e.detail.granted, e.detail && e.detail.decidedAt);
});

/** Identifiers + consent flag sent alongside a checkout request. */
function checkoutTracking() {
  try {
    return window.aizConsent ? window.aizConsent.readTrackingIds() : { consent: false };
  } catch (e) {
    return { consent: false };
  }
}

/** Fires the "started checkout" event on both platforms. Silent without consent. */
function trackBeginCheckout(itemId) {
  const value = CHECKOUT_PRICES_CZK[itemId];
  if (!value) return;
  if (window.aizTrack) {
    window.aizTrack.ga('begin_checkout', {
      currency: 'CZK',
      value,
      affiliation: 'aizdenka.com',
      items: [{ item_id: itemId, price: value, quantity: 1, affiliation: 'aizdenka.com' }],
    });
    window.aizTrack.meta('InitiateCheckout', {
      currency: 'CZK',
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
  const status = document.getElementById('purchaseStatus');
  const cards = document.querySelectorAll('.package-card');

  // Disable all cards during redirect
  cards.forEach(card => card.style.pointerEvents = 'none');
  if (status) {
    status.classList.remove('hidden');
    status.textContent = '⏳ Přesměrování na platbu...';
    status.className = 'purchase-status';
  }

  const token = await getAccessToken();
  if (!token) {
    if (status) { status.textContent = '❌ Přihlášení vypršelo.'; status.classList.add('error'); }
    cards.forEach(card => card.style.pointerEvents = '');
    return;
  }

  trackBeginCheckout(packageId);

  try {
    const response = await fetch(`${API_BASE}/api/purchase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ packageId, tracking: checkoutTracking() }),
    });

    const data = await response.json();

    if (!response.ok) {
      if (status) { status.textContent = `❌ ${data.error || 'Nákup se nezdařil.'}`; status.classList.add('error'); }
      cards.forEach(card => card.style.pointerEvents = '');
      return;
    }

    // Redirect to Stripe Checkout
    if (data.checkoutUrl) {
      sessionStorage.setItem('prePurchaseBalance', String(sessionStats.creditBalance));
      window.location.href = data.checkoutUrl;
    } else {
      if (status) { status.textContent = '❌ Chyba: chybí odkaz na platbu.'; status.classList.add('error'); }
      cards.forEach(card => card.style.pointerEvents = '');
    }

  } catch (error) {
    console.error('Purchase error:', error);
    if (status) { status.textContent = '❌ Chyba připojení.'; status.classList.add('error'); }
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
    showPurchaseToast('⏳ Zpracovávám platbu...', 'processing');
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
          showPurchaseToast(`✅ Přidáno ${added} kreditů! Děkujeme za nákup.`, 'success');
        } else {
          showPurchaseToast('✅ Platba přijata! Kredity budou přidány za okamžik.', 'success');
        }
      }
    }, 2000);
  } else if (purchaseResult === 'cancelled') {
    showPurchaseToast('Platba byla zrušena.', 'cancelled');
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
    showPurchaseToast('⏳ Zpracovávám předplatné...', 'processing');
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
          showPurchaseToast(`✅ Předplatné aktivováno! Přidáno ${added} kreditů.`, 'success');
        } else {
          showPurchaseToast('✅ Předplatné aktivováno! Kredity budou přidány za okamžik.', 'success');
        }
      }
    }, 2500);
  } else if (subResult === 'cancelled') {
    showPurchaseToast('Objednávka předplatného byla zrušena.', 'cancelled');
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

// Close modal on overlay click
document.addEventListener('click', (event) => {
  const modal = document.getElementById('purchaseModal');
  if (event.target === modal) closePurchaseModal();
});

// ============ SUBSCRIPTIONS ============
let cachedSubscription = null;

const TIER_LABELS = {
  svetlo: '⭐ Světlo',
  cesta: '⭐ Cesta',
  zmena: '👑 Změna',
};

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
  } catch (err) {
    console.error('Subscription fetch error:', err);
  }
}

function updateSubscriptionBadge() {
  const badge = document.getElementById('subscriptionBadge');
  if (!badge) return;

  if (cachedSubscription && cachedSubscription.status === 'active') {
    badge.textContent = TIER_LABELS[cachedSubscription.tier] || '⭐ Předplatné';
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
    if (tierEl) tierEl.textContent = TIER_LABELS[cachedSubscription.tier] || cachedSubscription.tier;

    // Build status + renewal info
    if (statusEl) {
      const periodEnd = cachedSubscription.current_period_end
        ? new Date(cachedSubscription.current_period_end).toLocaleDateString('cs-CZ')
        : '';

      if (cachedSubscription.cancel_at_period_end) {
        statusEl.textContent = `Zrušeno`;
        statusEl.className = 'active-sub-status canceling';
        // Add detail about when it expires
        let detailEl = document.getElementById('activeSubDetail');
        if (!detailEl) {
          detailEl = document.createElement('span');
          detailEl.id = 'activeSubDetail';
          detailEl.className = 'active-sub-detail';
          statusEl.parentElement.appendChild(detailEl);
        }
        detailEl.textContent = periodEnd ? `Platné do ${periodEnd}` : '';
      } else if (cachedSubscription.status === 'past_due') {
        statusEl.textContent = 'Platba po splatnosti';
        statusEl.className = 'active-sub-status past-due';
        removeSubDetail();
      } else {
        statusEl.textContent = 'Aktivní';
        statusEl.className = 'active-sub-status active';
        // Show next renewal date
        let detailEl = document.getElementById('activeSubDetail');
        if (!detailEl) {
          detailEl = document.createElement('span');
          detailEl.id = 'activeSubDetail';
          detailEl.className = 'active-sub-detail';
          statusEl.parentElement.appendChild(detailEl);
        }
        detailEl.textContent = periodEnd ? `Další obnova: ${periodEnd}` : '';
      }
    }


    if (subtitle) {
      if (cachedSubscription.cancel_at_period_end) {
        subtitle.textContent = 'P\u0159edplatn\u00e9 bylo zru\u0161eno. Klikn\u011bte na \u00farove\u0148 pro obnoven\u00ed.';
      } else {
        subtitle.textContent = 'Klikn\u011bte na jinou \u00farove\u0148 pro zm\u011bnu p\u0159edplatn\u00e9ho.';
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
      currentCard.classList.add('current-tier');
      currentCard.style.pointerEvents = 'none';
    }
  } else {
    banner.classList.add('hidden');
    removeSubDetail();
    if (subtitle) subtitle.textContent = 'Získejte kredity levněji s měsíčním předplatným';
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
  // If user already has an active subscription, do a tier change instead
  if (cachedSubscription && (cachedSubscription.status === 'active' || cachedSubscription.status === 'past_due')) {
    return await changeTier(tier);
  }

  const status = document.getElementById('purchaseStatus');
  if (status) {
    status.classList.remove('hidden');
    status.textContent = '⏳ Přesměrování na platbu...';
    status.className = 'purchase-status';
  }

  const token = await getAccessToken();
  if (!token) {
    if (status) { status.textContent = '❌ Přihlášení vypršelo.'; status.classList.add('error'); }
    return;
  }

  trackBeginCheckout(tier);

  try {
    const response = await fetch(`${API_BASE}/api/subscription`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'subscribe', tier, tracking: checkoutTracking() }),
    });

    const data = await response.json();

    if (!response.ok) {
      if (status) { status.textContent = `❌ ${data.error || 'Nákup se nezdařil.'}`; status.classList.add('error'); }
      return;
    }

    if (data.checkoutUrl) {
      sessionStorage.setItem('prePurchaseBalance', String(sessionStats.creditBalance));
      window.location.href = data.checkoutUrl;
    } else {
      if (status) { status.textContent = '❌ Chyba: chybí odkaz na platbu.'; status.classList.add('error'); }
    }
  } catch (error) {
    console.error('Subscribe error:', error);
    if (status) { status.textContent = '❌ Chyba připojení.'; status.classList.add('error'); }
  }
}

async function changeTier(newTier) {
  const tierLabels = { basic: 'Z\u00e1kladn\u00ed', guide: 'Pr\u016fvodce', master: 'Mistr' };
  const tierLabel = tierLabels[newTier] || newTier;

  if (!confirm(`Chcete zm\u011bnit p\u0159edplatn\u00e9 na \u00farove\u0148 \u201e${tierLabel}\u201c? Zm\u011bna se projev\u00ed okam\u017eit\u011b.`)) {
    return;
  }

  const status = document.getElementById('purchaseStatus');
  if (status) {
    status.classList.remove('hidden');
    status.textContent = '\u23f3 M\u011bn\u00edm p\u0159edplatn\u00e9...';
    status.className = 'purchase-status';
  }

  const token = await getAccessToken();
  if (!token) {
    if (status) { status.textContent = '\u274c P\u0159ihl\u00e1\u0161en\u00ed vypr\u0161elo.'; status.classList.add('error'); }
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/api/subscription`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'change_tier', tier: newTier }),
    });

    const data = await response.json();

    if (!response.ok) {
      if (status) { status.textContent = `\u274c ${data.error || 'Zm\u011bna se nezda\u0159ila.'}`; status.classList.add('error'); }
      return;
    }

    // Success - refresh subscription data and show toast
    if (status) { status.classList.add('hidden'); }
    showPurchaseToast(`\u2705 ${data.message || 'P\u0159edplatn\u00e9 zm\u011bn\u011bno!'}`, 'success');
    await loadSubscription();
    closePurchaseModal();
  } catch (error) {
    console.error('Change tier error:', error);
    if (status) { status.textContent = '\u274c Chyba p\u0159ipojen\u00ed.'; status.classList.add('error'); }
  }
}

async function openBillingPortal() {
  const status = document.getElementById('purchaseStatus');
  if (status) {
    status.classList.remove('hidden');
    status.textContent = '⏳ Otevírám správu předplatného...';
    status.className = 'purchase-status';
  }

  const token = await getAccessToken();
  if (!token) {
    if (status) { status.textContent = '❌ Přihlášení vypršelo.'; status.classList.add('error'); }
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/api/subscription`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'portal' }),
    });

    const data = await response.json();

    if (!response.ok) {
      if (status) { status.textContent = `❌ ${data.error || 'Nepodařilo se otevřít správu.'}`; status.classList.add('error'); }
      return;
    }

    if (data.portalUrl) {
      window.location.href = data.portalUrl;
    }
  } catch (error) {
    console.error('Portal error:', error);
    if (status) { status.textContent = '❌ Chyba připojení.'; status.classList.add('error'); }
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
// A deck button or chip sends its text plus a structured deck. The deck applies only while the
// input still holds exactly that text (it survives the first-message mode dialog).
let pendingSuggestionDeck = null;
let lastRequestDeck = null;

function sendSuggestion(element) {
  document.getElementById('chatInput').value = element.textContent;
  const deck = element.dataset ? element.dataset.deck : null;
  pendingSuggestionDeck = deck && DECKS[deck] ? { deck, text: element.textContent.trim() } : null;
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
      spreadLabel.textContent = deckOf(deckType).spreadLabel;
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
  posLabel.textContent = CARD_POSITIONS[positionIndex] || '';
  card.appendChild(posLabel);

  const inner = document.createElement('div');
  inner.className = 'card-inner';

  // Front face (shown after flip)
  const front = document.createElement('div');
  front.className = 'card-front';

  // Pick correct data source based on deck type
  const cardData = deck.data[cardId] || null;

  if (cardData && cardData.image) {
    const img = document.createElement('img');
    img.src = cardData.image;
    img.alt = cardName;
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
  fallbackName.textContent = cardName;
  fallback.appendChild(fallbackIcon);
  fallback.appendChild(fallbackName);
  if (cardData && cardData.placeholder) {
    // A card whose picture has not been delivered yet: say so instead of showing a bare back.
    const note = document.createElement('div');
    note.className = 'card-fallback-note';
    note.textContent = cardData.placeholder;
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
    typingDiv.innerHTML = '<div class="audio-loading"><div class="spinner"></div> AI Zdenka odpovídá...</div>';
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

  const requestDeck = retryCount > 0
    ? lastRequestDeck
    : (pendingSuggestionDeck && pendingSuggestionDeck.text === userText ? pendingSuggestionDeck.deck : null);
  pendingSuggestionDeck = null;
  lastRequestDeck = requestDeck;
  const deckField = requestDeck ? { deck: requestDeck } : {};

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
    addMessage('assistant', '❌ Přihlášení vypršelo. Obnovte stránku.');
    isGenerating = false;
    document.getElementById('sendBtn').disabled = false;
    return;
  }
  // Client-side credit pre-check (server is the authority, this avoids wasted requests)
  if (sessionStats.creditBalance !== null) {
    const requiredCredits = responseMode === 'audio' ? 5 : 1;
    if (sessionStats.creditBalance < requiredCredits) {
      hideTyping();
      addMessage('assistant', '✨ Milá duše, AI Zdenka by vám ráda odpověděla, ale vaše kredity právě došly. Doplňte si je a můžeme pokračovat v naší společné cestě. 💎');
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
          body: JSON.stringify({ messages: conversationHistory, conversation_id: currentConversationId, responseMode, ...deckField }),
        });
        if (retryResponse.ok) {
          response = retryResponse;
        } else {
          addMessage('assistant', '❌ Přihlášení vypršelo. Obnovte stránku a přihlaste se znovu.');
          isGenerating = false;
          document.getElementById('sendBtn').disabled = false;
          return;
        }
      } else {
        addMessage('assistant', '❌ Přihlášení vypršelo. Obnovte stránku a přihlaste se znovu.');
        isGenerating = false;
        document.getElementById('sendBtn').disabled = false;
        return;
      }
    }

    if (response.status === 429) {
      const errData = await response.json().catch(() => ({}));
      addMessage('assistant', errData.error || '⏳ Překročili jste limit zpráv. Zkuste to za chvíli.');
      isGenerating = false;
      document.getElementById('sendBtn').disabled = false;
      return;
    }

    if (response.status === 402) {
      await response.json().catch(() => ({}));
      addMessage('assistant', '✨ Milá duše, AI Zdenka by vám ráda odpověděla, ale vaše kredity právě došly. Doplňte si je a můžeme pokračovat v naší společné cestě. 💎');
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
        addMessage('assistant', '\u2728 Mil\u00e1 du\u0161e, AI Zdenka by v\u00e1m r\u00e1da odpov\u011bd\u011bla, ale va\u0161e kredity pr\u00e1v\u011b do\u0161ly. Dopl\u0148te si je a m\u016f\u017eeme pokra\u010dovat v na\u0161\u00ed spole\u010dn\u00e9 cest\u011b. \ud83d\udc8e');
        isGenerating = false;
        document.getElementById('sendBtn').disabled = false;
        setTimeout(() => showCreditArrowHint(), 800);
        return;
      }
      addMessage('assistant', errData.error || 'Omlouv\u00e1m se, n\u011bco se pokazilo.');
      isGenerating = false;
      document.getElementById('sendBtn').disabled = false;
      return;
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      addMessage('assistant', errData.error || 'Omlouvám se, něco se pokazilo.');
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
    let segmentBlobs = [];       // completed segment blobs for sequential playback
    let ttsStreaming = false;
    let currentSegmentAudio = null;
    let segmentPlayIndex = 0;
    let ttsFullyDone = false;

    function playNextSegment() {
      if (segmentPlayIndex >= segmentBlobs.length) {
        // All segments played — show merged player if TTS is done
        if (ttsFullyDone) showMergedPlayer();
        return;
      }
      const blob = segmentBlobs[segmentPlayIndex++];
      currentSegmentAudio = new Audio(URL.createObjectURL(blob));
      currentSegmentAudio.onended = () => playNextSegment();
      currentSegmentAudio.play().catch(() => {});
    }

    function showMergedPlayer() {
      if (!messageDiv || allAudioChunks.length === 0) return;
      // Stop any currently playing segment
      if (currentSegmentAudio) {
        currentSegmentAudio.onended = null;
        currentSegmentAudio.pause();
        currentSegmentAudio = null;
      }
      const fullBlob = new Blob(allAudioChunks, { type: 'audio/mpeg' });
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
          // Stop spinning, show the warm Czech message, keep any partial text, and resync the
          // (server-refunded) credit balance.
          if (parsed.type === 'error') {
            serverError = true;
            const m = parsed.message || '✨ Spojení se Zdenkou je teď slabší — zkuste to prosím za okamžik. Nic vám nebylo strženo. 🙏';
            if (responseMode === 'audio' && messageDiv) {
              const ac = messageDiv.querySelector('[id^="audioContainer"]');
              if (ac) ac.innerHTML = `<div class="audio-loading" style="color:#b4884d">${m}</div>`;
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
              if (ac) ac.innerHTML = '<div class="audio-loading"><div class="spinner"></div> AI Zdenka odpovídá...</div>';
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
              const segBlob = new Blob(audioChunks, { type: 'audio/mpeg' });
              segmentBlobs.push(segBlob);
              audioChunks = [];
              // Auto-play first segment immediately (background, no visible player)
              if (segmentBlobs.length === 1) {
                messageDiv?.classList.add('voice-only');
                messageDiv?.classList.add('audio-ready');
                playNextSegment();
              }
            }
            continue;
          }
          if (parsed.type === 'tts_done') {
            ttsStreaming = false;
            ttsFullyDone = true;
            // Flush any remaining chunks as final segment
            if (audioChunks.length > 0) {
              segmentBlobs.push(new Blob(audioChunks, { type: 'audio/mpeg' }));
              audioChunks = [];
              if (segmentBlobs.length === 1) {
                messageDiv?.classList.add('voice-only');
                messageDiv?.classList.add('audio-ready');
                playNextSegment();
              }
            }
            // If all segments already played, show final merged player now
            if (segmentPlayIndex >= segmentBlobs.length) showMergedPlayer();
            continue;
          }
          if (parsed.type === 'tts_error') {
            ttsStreaming = false;
            ttsAttempted = true;
            if (messageDiv) {
              const ac = messageDiv.querySelector('[id^="audioContainer"]');
              // Voice failed but the text answer is shown above. Backend refunds the voice credit.
              if (ac) ac.innerHTML = '<div class="audio-loading" style="color:#b4884d">✨ Hlas se teď nepodařilo přivolat — text najdete výše. Za hlas vám nic nebylo strženo. 🙏</div>';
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
                if (ac) ac.innerHTML = '<div class="audio-loading"><div class="spinner"></div> AI Zdenka odpovídá...</div>';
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
                if (/^\[DECK_OFFER:[a-z,\s]+\]$/.test(candidate)) {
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
                    spreadLabel.textContent = deckOf(matchDeck).spreadLabel;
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
      typewriterAppend(cardMarkerBuffer.replace(DECK_OFFER_REGEX, ''));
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
    // Without this the "AI Zdenka odpovídá..." spinner would rotate forever.
    if (responseMode === 'audio' && messageDiv && ttsStreaming && !serverError
        && allAudioChunks.length === 0 && segmentBlobs.length === 0) {
      const ac = messageDiv.querySelector('[id^="audioContainer"]');
      if (ac) ac.innerHTML = '<div class="audio-loading" style="color:#b4884d">✨ Spojení se Zdenkou se přerušilo — zkuste to prosím za okamžik. Nic vám nebylo strženo. 🙏</div>';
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
        costDiv.innerHTML = `<span>🔤 ${totalTokens.toLocaleString('cs-CZ')} tokenů</span>`;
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
    const friendly = '✨ Spojení se Zdenkou je teď slabší — zkuste to prosím za okamžik. Nic vám nebylo strženo. 🙏';
    if (responseMode === 'audio' && messageDiv) {
      // Keep any partial text; just replace the spinner in the audio container.
      const ac = messageDiv.querySelector('[id^="audioContainer"]');
      if (ac) ac.innerHTML = `<div class="audio-loading" style="color:#b4884d">${friendly}</div>`;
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
  container.innerHTML = '<div class="audio-loading"><div class="spinner"></div> AI Zdenka odpovídá...</div>';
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
      container.innerHTML = '<div class="audio-loading" style="color:#f59e0b">⏳ Limit hlasových odpovědí překročen</div>';
      return;
    }

    if (response.status === 402) {
      container.innerHTML = '<div class="audio-loading" style="color:#f59e0b">💎 Nedostatek kreditů pro hlasovou odpověď (5 kreditů)</div>';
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
      container.innerHTML = '<div class="audio-loading" style="color:#ef4444">❌ Hlasová odpověď není dostupná</div>';
      return;
    }

    const audioBlob = await response.blob();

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
    container.innerHTML = '<div class="audio-loading" style="color:#ef4444">❌ Chyba při generování hlasu</div>';
  }
}

async function loadStoredAudio(container, audioPath) {
  container.innerHTML = '<div class="audio-loading"><div class="spinner"></div> Načítám audio...</div>';
  const token = await getAccessToken();
  try {
    const res = await fetch(`${API_BASE}/api/tts-url?path=${encodeURIComponent(audioPath)}`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!res.ok) {
      container.innerHTML = '<div class="audio-loading" style="color:#999">🔊 Audio již není dostupné</div>';
      return;
    }
    const { url } = await res.json();
    const audio = new Audio(url);
    renderAudioPlayer(container, audio);
    const messageDiv = container.closest('.message');
    if (messageDiv) messageDiv.classList.add('audio-ready');
  } catch (err) {
    console.error('Stored audio load error:', err);
    container.innerHTML = '<div class="audio-loading" style="color:#999">🔊 Chyba při načítání audia</div>';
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

// ============ INIT ============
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

initAuth();

document.getElementById('authDob')?.addEventListener('input', function(e) {
  let v = this.value.replace(/\D/g, '');
  if (v.length > 8) v = v.slice(0, 8);
  if (v.length >= 5) v = v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4);
  else if (v.length >= 3) v = v.slice(0, 2) + '/' + v.slice(2);
  this.value = v;
});
