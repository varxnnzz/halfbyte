import { loadDb } from "../db/store.js";
import {
  CATEGORY_LABELS,
  extractSpokenDigits,
  matchCityFromText,
  matchTradeFromText
} from "./numberParser.js";

export function hasSarvamKey() {
  return Boolean(process.env.SARVAM_API_KEY && process.env.SARVAM_API_KEY.trim().length > 8);
}

function getSarvamLangCode(lang) {
  if (lang === "en") return "en-IN";
  return "te-IN";
}

function trilingualResponse(lang, { te, en, tenglish, tenglishSpoken }) {
  if (lang === "te") {
    return { reply: te, spokenText: te };
  }
  if (lang === "tenglish") {
    return { reply: tenglish, spokenText: tenglishSpoken || te };
  }
  return { reply: en, spokenText: en };
}

function jobSummaryTe(j) {
  const cityInfo = matchCityFromText(j.city);
  const tradeInfo = matchTradeFromText(`${j.trade} ${j.title}`);
  const cityTe = cityInfo?.cityTe || j.city;
  const tradeTe = tradeInfo?.tradeTe || j.trade;
  return `${cityTe} లో ${tradeTe} పని, రోజుకు ${j.dailyPay} రూపాయలు`;
}

function detectRoleAndStateHint(text = "") {
  const lower = String(text).toLowerCase();
  let detectedRole = null;
  if (/యజమాని|కాంట్రాక్టర్|సూపర్|employer|contractor|owner|mesthri/i.test(text)) {
    detectedRole = "employer";
  } else if (/కార్మికు|కూలీ|పనివా|worker|labour|labor|mason|helper/i.test(text)) {
    detectedRole = "worker";
  }

  let detectedState = null;
  if (/తెలంగాణ|telangana|hyderabad|warangal|హైదరాబాద్|వరంగల్/i.test(lower)) {
    detectedState = "TS";
  } else if (/ఆంధ్ర|andhra|vijayawada|vizag|guntur|విజయవాడ|విశాఖ|గుంటూరు/i.test(lower)) {
    detectedState = "AP";
  }
  return { detectedRole, detectedState };
}

/**
 * Splits long TTS utterances into <= 180-char word/sentence segments for chunked synthesis.
 */
function chunkTextForTts(text, maxLen = 175) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks = [];
  let current = "";
  for (const word of clean.split(" ")) {
    if (current.length + word.length + 1 <= maxLen) {
      current = current ? `${current} ${word}` : word;
    } else {
      if (current) chunks.push(current);
      current = word.slice(0, maxLen);
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Deterministic AP & Telangana labour-domain intent + slot parser.
 * Understands Telugu script, Tenglish, and English across Login, Jobs, Complaints, 108 & Schemes.
 */
export function parseLabourUtterance({
  utterance = "",
  language = "te",
  role = "worker",
  isAuthenticated = true,
  loginStep = "phone"
}) {
  const text = String(utterance || "").trim();
  const lower = text.toLowerCase();
  const cityInfo = matchCityFromText(text);
  const tradeInfo = matchTradeFromText(text);
  const { detectedRole, detectedState } = detectRoleAndStateHint(text);

  // 1. Immediate 108 medical emergency detection (always highest priority)
  const isEmergency =
    /\b108\b|accident|injur|fell|collapse|bleed|blood|ambulance|gaayam|padipoya|ప్రమాదం|గాయం|రక్తం|పడిపోయ|అంబులెన్స్/i.test(
      text
    );
  if (isEmergency) {
    return {
      intent: "EMERGENCY_108",
      action: "TRIGGER_EMERGENCY_108",
      slots: {
        category: "Workplace Accident",
        urgent: true,
        location: cityInfo?.city || "AP / TS Site"
      },
      ...trilingualResponse(language, {
        te: "అత్యవసర ప్రమాదం! ముందుగా వెంటనే 108 అంబులెన్స్‌కు కాల్ చేయండి. నేను ఈ ఘటనను తక్షణ కేసుగా నమోదు చేస్తున్నాను.",
        en: "Emergency detected! Call 108 immediately for an ambulance. I am opening the Urgent Workplace Accident alert to log this case right away.",
        tenglish:
          "Urgent accident! Munduga ventane 108 ki call cheyandi. Nenu ee case ni URGENT ga record chestunnanu.",
        tenglishSpoken:
          "అర్జంట్ యాక్సిడెంట్! ముందుగా వెంటనే 108 కు కాల్ చేయండి. నేను ఈ కేసును అర్జంట్‌గా రికార్డు చేస్తున్నాను."
      })
    };
  }

  // 2. Spoken phone number & OTP parsing (supports Telugu words, English words, numerals)
  const digits = extractSpokenDigits(text);
  const looksLikeWageNotPhone = /dabbulu|wages|rupees|rs\.?|₹|రూపాయ/i.test(text);

  if (digits.length >= 10 && !looksLikeWageNotPhone) {
    const mobile10 = digits.slice(-10);
    return {
      intent: "VOICE_LOGIN_PHONE",
      action: "FILL_PHONE_AND_SEND_OTP",
      slots: {
        phone: mobile10,
        role: detectedRole || undefined,
        state: detectedState || undefined
      },
      ...trilingualResponse(language, {
        te: `మీ మొబైల్ నంబర్ ${mobile10} నమోదు చేశాను. ఇప్పుడు ఓటీపీ పంపుతున్నాను, దయచేసి 1 2 3 4 అని చెప్పండి లేదా స్క్రీన్ మీద నిర్ధారించండి.`,
        en: `Entered your mobile number ${mobile10}. Sending your 4-digit OTP now — speak your OTP or confirm on screen.`,
        tenglish: `Mee mobile number ${mobile10} enter chesanu. OTP pampistunnanu, 1 2 3 4 cheppandi leda screen meeda verify cheyandi.`,
        tenglishSpoken: `మీ మొబైల్ నంబర్ ${mobile10} ఎంటర్ చేశాను. ఓటీపీ పంపిస్తున్నాను, ఒకటి రెండు మూడు నాలుగు చెప్పండి లేదా వెరిఫై చేయండి.`
      })
    };
  }

  if (
    loginStep === "otp" &&
    !isAuthenticated &&
    ((digits.length === 4 && !looksLikeWageNotPhone) || /verify|confirm|నిర్ధారించు|లాగిన్/i.test(text))
  ) {
    const otp = digits.length === 4 ? digits : "1234";
    return {
      intent: "VOICE_LOGIN_OTP",
      action: "VERIFY_OTP_LOGIN",
      slots: { otp },
      ...trilingualResponse(language, {
        te: `ఓటీపీ ${otp} నిర్ధారిస్తున్నాను. కార్మిక సేవలోకి స్వాగతం!`,
        en: `Verifying OTP ${otp} and signing you into Karmika Seva.`,
        tenglish: `OTP ${otp} verify chestunnanu. Karmika Seva loki welcome!`,
        tenglishSpoken: `ఓటీపీ ${otp} వెరిఫై చేస్తున్నాను. కార్మిక సేవలోకి స్వాగతం!`
      })
    };
  }

  if (!isAuthenticated && digits.length > 0 && digits.length < 10 && !looksLikeWageNotPhone) {
    return {
      intent: "VOICE_LOGIN_PARTIAL",
      action: "FILL_PARTIAL_PHONE",
      slots: {
        partialPhone: digits,
        role: detectedRole || undefined,
        state: detectedState || undefined
      },
      ...trilingualResponse(language, {
        te: `మీ నంబర్ ${digits} (${digits.length} అంకెలు) మాత్రమే వినిపించాయి. దయచేసి మొత్తం 10 అంకెల ఫోన్ నంబర్ స్పష్టంగా చెప్పండి.`,
        en: `I heard ${digits.length} digits (${digits}). Please speak all 10 digits of your mobile number clearly.`,
        tenglish: `Naku ${digits.length} digits (${digits}) matrame vinipinchayi. Dayachesi motham 10 digits clear ga cheppandi.`,
        tenglishSpoken: `నాకు ${digits.length} అంకెలు ${digits} మాత్రమే వినిపించాయి. దయచేసి మొత్తం పది అంకెలు స్పష్టంగా చెప్పండి.`
      })
    };
  }

  // 3. Guided Login help / Role & State setup before login
  const asksAboutLogin =
    /login|sign ?in|otp|లాగిన్|నమోదు|ఎలా|సహాయం|help|చదవడం రాదు|chadavadam/i.test(text);
  if (!isAuthenticated && (asksAboutLogin || detectedRole || detectedState)) {
    if (detectedRole || detectedState) {
      return {
        intent: "VOICE_LOGIN_SETUP",
        action: "SET_LOGIN_ROLE_STATE",
        slots: { role: detectedRole || undefined, state: detectedState || undefined },
        ...trilingualResponse(language, {
          te: `సరే, ${detectedRole === "employer" ? "యజమాని" : "కార్మికుడు"} లాగిన్ ఎంచుకున్నాను. ఇప్పుడు మీ 10 అంకెల మొబైల్ నంబర్ చెప్పండి.`,
          en: `Selected ${detectedRole === "employer" ? "Employer" : "Worker"} login${
            detectedState ? ` for ${detectedState}` : ""
          }. Now speak your 10-digit mobile number to send your OTP.`,
          tenglish: `Sare, ${detectedRole === "employer" ? "Employer" : "Worker"} login select chesanu. Ippudu mee 10-digit phone number cheppandi.`,
          tenglishSpoken: `సరే, ${detectedRole === "employer" ? "యజమాని" : "కార్మికుడు"} లాగిన్ సెలెక్ట్ చేశాను. ఇప్పుడు మీ పది అంకెల ఫోన్ నంబర్ చెప్పండి.`
        })
      };
    }

    return {
      intent: "VOICE_LOGIN_HELP",
      action: "PROMPT_VOICE_LOGIN",
      slots: {},
      ...trilingualResponse(language, {
        te: "నేను మీకు లాగిన్ అవ్వడంలో సహాయం చేస్తాను. ముందుగా మీ 10 అంకెల ఫోన్ నంబర్ చెప్పండి, ఆ తర్వాత ఓటీపీ చెప్పి లోపలికి వెళ్లవచ్చు.",
        en: "I will help you sign in step by step. Speak your 10-digit mobile number first, and I will send and verify your OTP with you.",
        tenglish: "Nenu meeku login avvadaniki help chestanu. Mundu mee 10-digit phone number cheppandi, tarvata OTP cheppandi.",
        tenglishSpoken: "నేను మీకు లాగిన్ అవ్వడానికి సహాయం చేస్తాను. ముందుగా మీ పది అంకెల ఫోన్ నంబర్ చెప్పండి, తర్వాత ఓటీపీ చెప్పండి."
      })
    };
  }

  // 4. Welfare & Government Schemes info (grounded strictly in curated KB)
  const isSchemeQuery =
    /bocw|scheme|welfare|e-?shram|pension|maternity|document|passbook|aadhaar|card|పథక|సంక్షేమ|కార్డు|పెన్షన్|మీసేవ|పత్రాలు|కాగితాలు/i.test(
      text
    );
  if (isSchemeQuery) {
    const db = loadDb();
    let matched = db.schemes[0];
    if (/accident|hospital|ప్రమాద|ఆసుపత్రి/i.test(lower)) matched = db.schemes[1];
    else if (/maternity|school|child|ప్రసూతి|పిల్లల/i.test(lower)) matched = db.schemes[2];
    else if (/shram|pension|uan|పెన్షన్/i.test(lower)) matched = db.schemes[3];

    const teVoice = matched.voiceScript?.te || matched.voiceScriptTe;
    const enVoice =
      matched.voiceScript?.en ||
      `${matched.title.en} (${matched.benefitBadge}): ${matched.whoQualifies.en} Required documents: ${matched.docs.join(", ")}. Steps: ${matched.applySteps.en}`;
    const tenglishReply =
      matched.voiceScript?.tenglish ||
      `${matched.title.tenglish} (${matched.benefitBadge}): ${matched.whoQualifies.tenglish} Docs: ${matched.docs.join(", ")}. ${matched.applySteps.tenglish}`;

    return {
      intent: "SCHEME_GUIDANCE",
      action: isAuthenticated ? "SHOW_SCHEME_DETAILS" : "NONE",
      slots: { schemeId: matched.id, docs: matched.docs },
      ...trilingualResponse(language, {
        te: teVoice,
        en: enVoice,
        tenglish: tenglishReply,
        tenglishSpoken: teVoice
      })
    };
  }

  // 5. Employer voice job dictation
  const isEmployerPost =
    role === "employer" &&
    isAuthenticated &&
    (/post|need\s+\d+|workers|పని\s*పోస్ట్|మంది|కావాలి/i.test(lower) || Boolean(tradeInfo)) &&
    !/complaint|ivvaledu|dabbulu|no-?show|ఇవ్వలేదు|ఫిర్యాదు/i.test(lower);

  if (isEmployerPost) {
    const targetCity = cityInfo || {
      city: "Vijayawada",
      cityTe: "విజయవాడ",
      state: "AP",
      lat: 16.4971,
      lng: 80.6525
    };
    const wageMatch = text.match(/(?:₹|rs\.?\s*)?(\d{3,4})/i);
    const workersMatch = text.match(/(\d+)\s*(?:worker|mason|helper|people|mandi|మంది)/i);
    const payVal = wageMatch ? Number(wageMatch[1]) : 1100;

    return {
      intent: "EMPLOYER_POST_JOB",
      action: "PREFILL_EMPLOYER_JOB",
      slots: {
        city: targetCity.city,
        state: targetCity.state,
        lat: targetCity.lat,
        lng: targetCity.lng,
        dailyPay: payVal,
        workersNeeded: workersMatch ? Number(workersMatch[1]) : 4,
        workDetails: text
      },
      ...trilingualResponse(language, {
        te: `${targetCity.cityTe} లో రోజుకు ${payVal} రూపాయల పని వివరాలను ఫారమ్‌లో నింపాను. సరిచూసి పోస్ట్ చేయండి.`,
        en: `I filled your ${targetCity.city} job post at ₹${payVal}/day in the form. Review the map pin and tap Post Labour Job.`,
        tenglish: `${targetCity.city} lo ₹${payVal}/day job details form lo fill chesanu. Check chesi Post cheyandi.`,
        tenglishSpoken: `${targetCity.cityTe} లో రోజుకు ${payVal} రూపాయల జాబ్ డీటెయిల్స్ ఫారమ్‌లో ఫిల్ చేశాను. చెక్ చేసి పోస్ట్ చేయండి.`
      })
    };
  }

  // 6. Complaints (Unpaid wages, unsafe scaffolding, wage cut, employer no-show)
  const isComplaint =
    /ivvaledu|dabbulu|unpaid|not\s*paid|wages?|cut|salary|scaffold|unsafe|hazard|harass|no-?show|complaint|firyaad|జీతం|డబ్బు|ఇవ్వలేదు|ఫిర్యాదు|భద్రత|స్కాఫోల్డింగ్/i.test(
      text
    );
  if (isComplaint) {
    if (!isAuthenticated) {
      return {
        intent: "LOGIN_REQUIRED_FOR_COMPLAINT",
        action: "PROMPT_VOICE_LOGIN",
        slots: {},
        ...trilingualResponse(language, {
          te: "మీ ఫిర్యాదును నమోదు చేయడానికి ముందుగా మీ 10 అంకెల ఫోన్ నంబర్ చెప్పి లాగిన్ అవ్వండి.",
          en: "To file your complaint securely under your account, please speak your 10-digit mobile number to sign in first.",
          tenglish: "Mee complaint record cheyadaniki mundu mee 10-digit phone number cheppi login avvandi.",
          tenglishSpoken: "మీ కంప్లైంట్ రికార్డు చేయడానికి ముందు మీ పది అంకెల ఫోన్ నంబర్ చెప్పి లాగిన్ అవ్వండి."
        })
      };
    }

    const isUnsafe = /scaffold|unsafe|hazard|harness|helmet|భద్రత|ప్రమాదకర|స్కాఫోల్డింగ్/i.test(
      lower
    );
    const isNoShow = /no-?show|absent|didn'?t come|rale(du)?|రాలేదు/i.test(lower);
    const isWageCut = /cut|deduct|takkuva|కోత|తక్కువ/i.test(lower);
    const amountMatch =
      text.match(/(?:₹|rs\.?\s*)(\d{3,5})/i) ||
      text.match(/\b(\d{3,5})\s*(?:rupees|rs|dabbulu|రూపాయ)/i);
    const amountOwed = amountMatch ? Number(amountMatch[1]) : isUnsafe || isNoShow ? 0 : 1350;

    let category = "Unpaid Wages";
    if (role === "employer" && isNoShow) category = "Confirmed No-Show";
    else if (isUnsafe) category = "Unsafe Worksite";
    else if (isWageCut) category = "Wage Cut";

    const urgent = isUnsafe;
    const catTe = CATEGORY_LABELS[category]?.te || category;

    return {
      intent: "FILE_COMPLAINT",
      action: "AUTO_CREATE_COMPLAINT",
      slots: {
        category,
        urgent,
        amountOwed,
        city: cityInfo?.city || "Hyderabad",
        description: text
      },
      ...(urgent
        ? trilingualResponse(language, {
            te: "మీ భద్రతా సమస్యను తక్షణ ఫిర్యాదుగా నమోదు చేశాను. మా హెల్ప్‌డెస్క్ కోఆర్డినేటర్ వెంటనే సైట్‌కు కాల్ చేస్తారు.",
            en: "I flagged this unsafe worksite as URGENT and recorded a priority complaint for our helpdesk coordinator.",
            tenglish:
              "Mee unsafe site problem ni URGENT complaint ga log chesanu. Helpdesk coordinator ventane call chestaru.",
            tenglishSpoken:
              "మీ అన్‌సేఫ్ సైట్ ప్రాబ్లమ్‌ను అర్జంట్ కంప్లైంట్‌గా లాగ్ చేశాను. హెల్ప్‌డెస్క్ కోఆర్డినేటర్ వెంటనే కాల్ చేస్తారు."
          })
        : trilingualResponse(language, {
            te: `మీ ${catTe} ఫిర్యాదును (${amountOwed > 0 ? `${amountOwed} రూపాయల బకాయి, ` : ""}పని హాజరు ఆధారంతో) నమోదు చేశాను. ఫిర్యాదుల విభాగంలో వివరాలు చూడవచ్చు.`,
            en: `Recorded your ${category} complaint${amountOwed > 0 ? ` (₹${amountOwed})` : ""} with verified shift logs in Complaints Center.`,
            tenglish: `Mee "${category}" complaint record chesanu${amountOwed > 0 ? ` (₹${amountOwed})` : ""}. Complaints Center lo live status choodochu.`,
            tenglishSpoken: `మీ ${catTe} కంప్లైంట్ రికార్డు చేశాను${amountOwed > 0 ? `, ${amountOwed} రూపాయలు` : ""}. కంప్లైంట్స్ సెంటర్‌లో లైవ్ స్టేటస్ చూడవచ్చు.`
          }))
    };
  }

  // 7. Nearby AP/TS Job Search
  if (
    cityInfo ||
    tradeInfo ||
    /job|work|pani|find|deggar|nearby|mistri|mistry|కూలి|పని|ఎక్కడ|ఉందా|కావాలి/i.test(text)
  ) {
    if (!isAuthenticated) {
      return {
        intent: "LOGIN_REQUIRED_FOR_JOBS",
        action: "PROMPT_VOICE_LOGIN",
        slots: {},
        ...trilingualResponse(language, {
          te: "మీ దగ్గర ఉన్న పనులు చూడటానికి ముందుగా మీ 10 అంకెల మొబైల్ నంబర్ చెప్పి లాగిన్ అవ్వండి.",
          en: "Jobs stay private until sign-in. Speak your 10-digit mobile number and I will log you in right away.",
          tenglish: "Deggarlo unna panulu choodadaniki mundu mee 10-digit phone number cheppi login avvandi.",
          tenglishSpoken: "దగ్గరలో ఉన్న పనులు చూడటానికి ముందుగా మీ పది అంకెల ఫోన్ నంబర్ చెప్పి లాగిన్ అవ్వండి."
        })
      };
    }

    const db = loadDb();
    const filtered = db.jobs.filter((j) => {
      const cityOk = !cityInfo || j.city.toLowerCase() === cityInfo.city.toLowerCase();
      const tradeOk =
        !tradeInfo ||
        j.trade.toLowerCase().includes(tradeInfo.trade.toLowerCase()) ||
        j.title.toLowerCase().includes(tradeInfo.trade.toLowerCase());
      return cityOk && tradeOk;
    });
    const picks = (filtered.length > 0 ? filtered : db.jobs).slice(0, 3);
    const summaryEn = picks.map((j) => `${j.title} (${j.city} · ₹${j.dailyPay}/day)`).join(", ");
    const summaryTe = picks.map(jobSummaryTe).join(". ");

    return {
      intent: "FIND_JOBS",
      action: "NAVIGATE_AND_FILTER_JOBS",
      slots: {
        city: cityInfo?.city || "All",
        trade: tradeInfo?.trade || "All",
        matchedJobs: picks
      },
      ...trilingualResponse(language, {
        te: `మీ కోసం ${picks.length} పనులు దొరికాయి: ${summaryTe}. జాబ్ మ్యాప్‌లో పూర్తి వివరాలు చూడండి.`,
        en: `Found ${picks.length} verified worksite${picks.length === 1 ? "" : "s"}: ${summaryEn}. Opening them on Job Map now.`,
        tenglish: `${picks.length} nearby jobs dorikayi: ${summaryEn}. Jobs screen lo full details choodandi.`,
        tenglishSpoken: `మీ కోసం ${picks.length} జాబ్స్ దొరికాయి: ${summaryTe}.`
      })
    };
  }

  // 8. Friendly contextual help fallback
  const fallbackPrompt = !isAuthenticated
    ? {
        te: "నమస్కారం! లాగిన్ అవ్వడానికి మీ 10 అంకెల ఫోన్ నంబర్ చెప్పండి. ఉదాహరణకు 'నేను కార్మికుడిని' లేదా మీ మొబైల్ నంబర్ చెప్పండి.",
        en: "Namaskaram! To sign in, speak your 10-digit mobile number, or say if you are a Worker or Employer.",
        tenglish:
          "Namaskaram! Login avvadaniki mee 10-digit phone number cheppandi, leda Worker aa Employer aa cheppandi.",
        tenglishSpoken:
          "నమస్కారం! లాగిన్ అవ్వడానికి మీ పది అంకెల ఫోన్ నంబర్ చెప్పండి, లేదా కార్మికుడా యజమానా చెప్పండి."
      }
    : {
        te: "నమస్కారం! నేను మీ కార్మిక సేవ AI సహాయకుడిని. 'విజయవాడలో సెంటరింగ్ పని ఉందా?', 'నేను పని చేసిన డబ్బులు ఇవ్వలేదు', లేదా 'BOCW కార్డు పత్రాలు ఏంటి?' అని అడగండి.",
        en: "Namaskaram! Say 'Any centering jobs in Vijayawada?', 'Nenu pani chesina dabbulu ivvaledu', or 'What documents for BOCW card?'",
        tenglish:
          "Namaskaram! Meeru 'Vijayawada lo centering pani unda?', 'Nenu pani chesina dabbulu ivvaledu', leda 'BOCW card docs enti?' ani cheppandi.",
        tenglishSpoken:
          "నమస్కారం! మీరు విజయవాడలో సెంటరింగ్ పని ఉందా?, నేను పని చేసిన డబ్బులు ఇవ్వలేదు, లేదా కార్డు డాక్యుమెంట్స్ ఏంటి అని అడగండి."
      };

  return {
    intent: "GENERAL_HELP",
    action: !isAuthenticated ? "PROMPT_VOICE_LOGIN" : "NONE",
    slots: {},
    ...trilingualResponse(language, fallbackPrompt)
  };
}

/**
 * Calls Sarvam Saaras STT (`POST https://api.sarvam.ai/speech-to-text`) when SARVAM_API_KEY exists.
 */
export async function transcribeAudioBuffer({
  buffer,
  filename = "voice.webm",
  mimeType = "audio/webm",
  language = "te"
}) {
  if (!hasSarvamKey()) {
    return { ok: false, fallback: true, reason: "SARVAM_API_KEY not configured" };
  }

  const languageCode = getSarvamLangCode(language);
  const models = ["saaras:v4", "saaras:v3"];

  for (const model of models) {
    try {
      const form = new FormData();
      const blob = new Blob([buffer], { type: mimeType || "audio/webm" });
      form.append("file", blob, filename);
      form.append("model", model);
      form.append("language_code", languageCode);
      form.append("mode", "transcribe");

      const res = await fetch("https://api.sarvam.ai/speech-to-text", {
        method: "POST",
        headers: { "api-subscription-key": process.env.SARVAM_API_KEY.trim() },
        body: form,
        signal: AbortSignal.timeout(12000)
      });

      if (!res.ok) {
        if ((res.status === 400 || res.status === 422) && model === "saaras:v4") continue;
        return { ok: false, fallback: true, reason: `Sarvam STT HTTP ${res.status}` };
      }

      const data = await res.json();
      if (data?.transcript) {
        return {
          ok: true,
          transcript: data.transcript,
          languageCode: data.language_code || languageCode,
          provider: `sarvam-${model}`
        };
      }
    } catch (err) {
      return { ok: false, fallback: true, reason: err.message };
    }
  }
  return { ok: false, fallback: true, reason: "No transcript returned from Sarvam STT" };
}

/**
 * Guaranteed server-side neural Indic TTS (Sarvam Bulbul v3 primary -> Google Neural Indic MP3 fallback).
 * Ensures Telugu always speaks Telugu even when the user's Windows/macOS laptop lacks te-IN OS voices.
 */
export async function synthesizeSpeech({ text, spokenText, language = "te" }) {
  const voiceText = String(spokenText || text || "").trim().slice(0, 2200);
  if (!voiceText) {
    return { ok: false, fallback: true, reason: "Empty TTS text" };
  }

  const languageCode = getSarvamLangCode(language);

  // Tier 1: Sarvam AI Bulbul v3
  if (hasSarvamKey()) {
    try {
      const res = await fetch("https://api.sarvam.ai/text-to-speech", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-subscription-key": process.env.SARVAM_API_KEY.trim()
        },
        body: JSON.stringify({
          text: voiceText,
          target_language_code: languageCode,
          model: "bulbul:v3",
          speaker: "priya",
          pace: 0.96
        }),
        signal: AbortSignal.timeout(12000)
      });

      if (res.ok) {
        const data = await res.json();
        const audioBase64 = Array.isArray(data?.audios) ? data.audios[0] : null;
        if (audioBase64) {
          return {
            ok: true,
            audioBase64,
            mimeType: "audio/wav",
            languageCode,
            provider: "sarvam-bulbul:v3"
          };
        }
      }
    } catch {
      // Fall through to Tier 2 neural Indic TTS
    }
  }

  // Tier 2: Server Neural Indic TTS fallback (real te / en-IN audio stream)
  try {
    const tl = language === "en" ? "en-IN" : "te";
    const chunks = chunkTextForTts(voiceText, 175);
    const audioBuffers = [];

    for (const chunk of chunks) {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(
        chunk
      )}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36"
        },
        signal: AbortSignal.timeout(9000)
      });
      if (!res.ok) {
        throw new Error(`Indic TTS HTTP ${res.status}`);
      }
      const arr = await res.arrayBuffer();
      audioBuffers.push(Buffer.from(arr));
    }

    const combined = Buffer.concat(audioBuffers);
    if (combined.byteLength > 200) {
      return {
        ok: true,
        audioBase64: combined.toString("base64"),
        mimeType: "audio/mpeg",
        languageCode,
        provider: "server-indic-neural-tts"
      };
    }
  } catch (err) {
    return {
      ok: false,
      fallback: true,
      languageCode,
      reason: err.message
    };
  }

  return { ok: false, fallback: true, languageCode, reason: "TTS audio unavailable" };
}

/**
 * Refines natural conversational wording with Sarvam-105B when configured,
 * preserving deterministic structured actions, login flows, and scheme KB facts.
 */
export async function interpretVoiceWithSarvam({
  utterance,
  language = "te",
  role = "worker",
  isAuthenticated = true,
  loginStep = "phone"
}) {
  const deterministic = parseLabourUtterance({
    utterance,
    language,
    role,
    isAuthenticated,
    loginStep
  });

  if (
    !hasSarvamKey() ||
    deterministic.intent === "EMERGENCY_108" ||
    deterministic.intent === "VOICE_LOGIN_PHONE" ||
    deterministic.intent === "VOICE_LOGIN_OTP"
  ) {
    return {
      ...deterministic,
      provider: hasSarvamKey() ? "sarvam-105b+guard" : "resilient-nlu-fallback",
      fallback: !hasSarvamKey()
    };
  }

  const langLabel =
    language === "te"
      ? "ONLY natural Telugu script (తెలుగు అక్షరాలలో మాత్రమే రాయండి, ఆంగ్ల పదాలు వద్దు)"
      : language === "tenglish"
      ? "natural AP/Telangana Tenglish (Telugu words written in English letters)"
      : "simple plain Indian English";

  const systemPrompt = [
    "You are Karmika Seva AI Voice Helpdesk for construction & daily-wage workers in Andhra Pradesh & Telangana.",
    `Respond in 1-2 short, warm, clear spoken sentences in ${langLabel}.`,
    `Confirmed platform action already matched: ${deterministic.intent}.`,
    `Confirmed facts from database (do NOT invent extra rules or amounts): ${deterministic.reply}`,
    "Output ONLY the spoken reply text with no markdown or JSON."
  ].join(" ");

  const endpoints = [
    "https://api.sarvam.ai/v2/chat/completions",
    "https://api.sarvam.ai/v1/chat/completions"
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-subscription-key": process.env.SARVAM_API_KEY.trim()
        },
        body: JSON.stringify({
          model: "sarvam-105b",
          temperature: 0.2,
          max_tokens: 180,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: String(utterance || "") }
          ]
        }),
        signal: AbortSignal.timeout(10000)
      });

      if (!res.ok) continue;
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content?.trim();
      if (content) {
        return {
          ...deterministic,
          reply: content,
          spokenText: language === "tenglish" ? deterministic.spokenText : content,
          provider: "sarvam-105b",
          fallback: false
        };
      }
    } catch {
      // Fall through cleanly
    }
  }

  return {
    ...deterministic,
    provider: "resilient-nlu-fallback",
    fallback: true
  };
}
