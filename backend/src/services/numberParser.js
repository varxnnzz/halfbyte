// Shared AP & Telangana spoken number words, city/trade aliases (Telugu script, Tenglish, English)

const TELUGU_DIGIT_MAP = {
  "౦": "0",
  "౧": "1",
  "౨": "2",
  "౩": "3",
  "౪": "4",
  "౫": "5",
  "౬": "6",
  "౭": "7",
  "౮": "8",
  "౯": "9"
};

const WORD_TO_DIGIT = {
  // English words
  zero: "0",
  oh: "0",
  o: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  // Romanized Telugu words (Tenglish)
  sunna: "0",
  okati: "1",
  oka: "1",
  okkat: "1",
  rendu: "2",
  moodu: "3",
  mudu: "3",
  naalugu: "4",
  nalugu: "4",
  aidu: "5",
  ayidu: "5",
  aaru: "6",
  aru: "6",
  edu: "7",
  yedu: "7",
  enimidi: "8",
  enimidhi: "8",
  tommidi: "9",
  thommidi: "9",
  // Telugu script words
  "సున్నా": "0",
  "సున్న": "0",
  "జీరో": "0",
  "ఒకటి": "1",
  "ఒక్కటి": "1",
  "ఒక": "1",
  "రెండు": "2",
  "మూడు": "3",
  "నాలుగు": "4",
  "ఐదు": "5",
  "ఆరు": "6",
  "ఏడు": "7",
  "ఎనిమిది": "8",
  "ఎనిమిదీ": "8",
  "తొమ్మిది": "9"
};

const MULTIPLIERS = {
  double: 2,
  "డబుల్": 2,
  triple: 3,
  "ట్రిపుల్": 3
};

/**
 * Extracts phone/OTP digits from raw digits, Telugu numerals (౦-౯),
 * Telugu words (తొమ్మిది ఎనిమిది...), Tenglish words, and English words (including double/triple).
 */
export function extractSpokenDigits(rawText = "") {
  let text = String(rawText || "");
  for (const [teDigit, asciiDigit] of Object.entries(TELUGU_DIGIT_MAP)) {
    text = text.replaceAll(teDigit, asciiDigit);
  }

  // Tokenize preserving numeric sequences alongside Telugu & Latin words
  const tokens = text
    .toLowerCase()
    .replace(/[-,+().:/]/g, " ")
    .match(/[0-9]+|[a-z]+|[\u0c00-\u0c7f]+/gi);

  if (!tokens) return "";

  let out = "";
  let repeatNext = 1;

  for (const rawTok of tokens) {
    const tok = rawTok.trim();
    if (!tok) continue;

    if (MULTIPLIERS[tok]) {
      repeatNext = MULTIPLIERS[tok];
      continue;
    }

    if (/^\d+$/.test(tok)) {
      out += tok;
      repeatNext = 1;
      continue;
    }

    if (WORD_TO_DIGIT[tok] !== undefined) {
      out += WORD_TO_DIGIT[tok].repeat(repeatNext);
      repeatNext = 1;
      continue;
    }

    repeatNext = 1;
  }

  return out;
}

export const CITY_ALIASES = [
  {
    city: "Vijayawada",
    cityTe: "విజయవాడ",
    state: "AP",
    lat: 16.4971,
    lng: 80.6525,
    patterns: ["vijayawada", "benz circle", "విజయవాడ", "బెంజ్ సర్కిల్"]
  },
  {
    city: "Hyderabad",
    cityTe: "హైదరాబాద్",
    state: "TS",
    lat: 17.4486,
    lng: 78.3908,
    patterns: [
      "hyderabad",
      "madhapur",
      "kukatpally",
      "gachibowli",
      "హైదరాబాద్",
      "మాదాపూర్",
      "కూకట్",
      "గచ్చిబౌలి"
    ]
  },
  {
    city: "Visakhapatnam",
    cityTe: "విశాఖపట్నం",
    state: "AP",
    lat: 17.6905,
    lng: 83.2089,
    patterns: ["visakhapatnam", "vizag", "gajuwaka", "విశాఖపట్నం", "వైజాగ్", "గాజువాక"]
  },
  {
    city: "Warangal",
    cityTe: "వరంగల్",
    state: "TS",
    lat: 18.0072,
    lng: 79.5584,
    patterns: ["warangal", "hanamkonda", "వరంగల్", "హనుమకొండ"]
  },
  {
    city: "Guntur",
    cityTe: "గుంటూరు",
    state: "AP",
    lat: 16.3067,
    lng: 80.4365,
    patterns: ["guntur", "గుంటూరు"]
  }
];

export const TRADE_ALIASES = [
  {
    trade: "Centering",
    tradeTe: "సెంటరింగ్ మరియు రాడ్ బెండింగ్",
    patterns: ["centering", "shuttering", "bar bending", "సెంటరింగ్", "షట్టరింగ్", "రాడ్"]
  },
  {
    trade: "Masonry",
    tradeTe: "తాపీ మరియు మేస్త్రీ పని",
    patterns: ["masonry", "mason", "brick", "tile", "plaster", "తాపీ", "మేస్త్రీ", "ఇటుక", "టైల్"]
  },
  {
    trade: "Electrical",
    tradeTe: "ఎలక్ట్రికల్ పని",
    patterns: ["electrical", "wiring", "conduit", "ఎలక్ట్రికల్", "వైరింగ్"]
  },
  {
    trade: "Loading",
    tradeTe: "లోడింగ్ మరియు హెల్పర్ పని",
    patterns: ["loading", "helper", "cement", "లోడింగ్", "హెల్పర్", "సిమెంట్"]
  },
  {
    trade: "Plumbing",
    tradeTe: "ప్లంబింగ్ పని",
    patterns: ["plumbing", "pipe", "ప్లంబింగ్"]
  }
];

export const CATEGORY_LABELS = {
  "Unpaid Wages": { te: "రాని జీతం", en: "Unpaid Wages", tenglish: "Unpaid Wages" },
  "Unsafe Worksite": {
    te: "ప్రమాదకరమైన పని ప్రదేశం",
    en: "Unsafe Worksite",
    tenglish: "Unsafe Worksite"
  },
  "Wage Cut": { te: "జీతం కోత", en: "Wage Cut", tenglish: "Wage Cut" },
  "Workplace Accident": {
    te: "పనిలో ప్రమాదం",
    en: "Workplace Accident",
    tenglish: "Workplace Accident"
  },
  "Confirmed No-Show": {
    te: "పనికి రాకపోవడం",
    en: "Confirmed No-Show",
    tenglish: "Confirmed No-Show"
  }
};

export function matchCityFromText(text = "") {
  const lower = String(text).toLowerCase();
  return CITY_ALIASES.find((c) => c.patterns.some((p) => lower.includes(p))) || null;
}

export function matchTradeFromText(text = "") {
  const lower = String(text).toLowerCase();
  return TRADE_ALIASES.find((tr) => tr.patterns.some((p) => lower.includes(p))) || null;
}
