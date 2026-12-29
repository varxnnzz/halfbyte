import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  Mic,
  PhoneCall,
  Send,
  ShieldCheck,
  UserCheck,
  Volume2,
  X
} from "lucide-react";
import { useT } from "../i18n/translations.js";
import { apiFetch } from "../utils/api.js";
import { speakText, startVoiceCapture, stopSpeaking } from "../utils/speech.js";
import { useBodyScrollLock } from "../utils/useBodyScrollLock.js";

const GREETING_BY_LANG = {
  te: {
    text: "నమస్కారం! నేను కార్మిక సేవ AI వాయిస్ సహాయకుడిని. తెలుగులో మాట్లాడండి — లాగిన్, పనులు, ఫిర్యాదులు లేదా పథకాల గురించి సహాయం చేస్తాను.",
    spokenText:
      "నమస్కారం! నేను కార్మిక సేవ AI వాయిస్ సహాయకుడిని. తెలుగులో మాట్లాడండి — లాగిన్, పనులు, ఫిర్యాదులు లేదా పథకాల గురించి సహాయం చేస్తాను."
  },
  en: {
    text: "Namaskaram! I am Karmika Seva AI Voice Assistant. Speak in English for help with login, jobs, complaints, or welfare schemes.",
    spokenText:
      "Namaskaram! I am Karmika Seva AI Voice Assistant. Speak in English for help with login, jobs, complaints, or welfare schemes."
  },
  tenglish: {
    text: "Namaskaram! Nenu Karmika Seva AI Voice Assistant ni. Tenglish lo maatladandi — login, panulu, complaints mariyu schemes gurinchi help chestanu.",
    spokenText:
      "నమస్కారం! నేను కార్మిక సేవ AI వాయిస్ అసిస్టెంట్‌ని. టెంగ్లిష్‌లో మాట్లాడండి — లాగిన్, పనులు, కంప్లైంట్స్ మరియు స్కీమ్స్ గురించి హెల్ప్ చేస్తాను."
  }
};

const LOGIN_GUIDE_BY_LANG = {
  te: {
    text: "లాగిన్ సహాయం: మీరు కార్మికుడా లేక యజమానా చెప్పి, మీ 10 అంకెల ఫోన్ నంబర్ చెప్పండి (ఉదా: తొమ్మిది ఎనిమిది నాలుగు ఎనిమిది...). ఇప్పుడు వింటున్నాను!",
    spokenText:
      "లాగిన్ సహాయం: మీరు కార్మికుడా లేక యజమానా చెప్పి, మీ పది అంకెల ఫోన్ నంబర్ చెప్పండి. ఇప్పుడు మాట్లాడండి."
  },
  en: {
    text: "Voice Login Guide: Tell me if you are a Worker or Employer and speak your 10-digit mobile number clearly. Listening now!",
    spokenText:
      "Voice Login Guide: Tell me if you are a Worker or Employer, then speak your 10 digit mobile number clearly. Listening now."
  },
  tenglish: {
    text: "Voice Login Guide: Meeru Worker aa Employer aa cheppi, mee 10-digit phone number cheppandi. Ippudu maatladandi!",
    spokenText:
      "వాయిస్ లాగిన్ గైడ్: మీరు వర్కరా ఎంప్లాయరా చెప్పి, మీ పది అంకెల ఫోన్ నంబర్ చెప్పండి. ఇప్పుడు మాట్లాడండి."
  }
};

const TILES_BY_LANG = {
  te: {
    login: "మాట్లాడి లాగిన్ సహాయం",
    jobs: "సమీప AP/TS పనులు",
    complaint: "ఫిర్యాదు చెప్పండి",
    schemes: "పథకాలు వినండి"
  },
  en: {
    login: "Voice Login Guide",
    jobs: "Nearby AP/TS Jobs",
    complaint: "Speak Complaint",
    schemes: "Hear Schemes"
  },
  tenglish: {
    login: "Voice Login Help",
    jobs: "Nearby AP/TS Panulu",
    complaint: "Complaint Cheppandi",
    schemes: "Schemes Vinandi"
  }
};

const CHIPS_BY_LANG = {
  te: {
    loggedOut: [
      "నాకు లాగిన్ అవ్వడం రాదు",
      "నేను కార్మికుడిని",
      "తొమ్మిది ఎనిమిది నాలుగు ఎనిమిది సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు",
      "BOCW కార్డు పత్రాలు ఏంటి?"
    ],
    loggedIn: [
      "నేను పని చేసిన డబ్బులు ఇవ్వలేదు",
      "విజయవాడలో సెంటరింగ్ పని ఉందా?",
      "స్కాఫోల్డింగ్ లేదు, ప్రమాదకర స్థలం",
      "BOCW కార్డు పత్రాలు ఏంటి?",
      "పనిలో ప్రమాదం జరిగింది, సహాయం కావాలి"
    ]
  },
  en: {
    loggedOut: [
      "Help me login",
      "I am a worker in Telangana",
      "What documents for BOCW card?"
    ],
    loggedIn: [
      "I wasn't paid my wages for my work",
      "Any centering jobs in Vijayawada?",
      "Unsafe worksite missing scaffolding",
      "What documents for BOCW card?",
      "Accident happened on site, need help"
    ]
  },
  tenglish: {
    loggedOut: [
      "Naku login avvadam raadu",
      "Nenu worker ni Telangana",
      "BOCW card documents enti?"
    ],
    loggedIn: [
      "Nenu pani chesina dabbulu ivvaledu",
      "Vijayawada lo centering pani unda?",
      "Scaffolding ledu, unsafe worksite",
      "BOCW card documents enti?",
      "Site lo accident ayindi help"
    ]
  }
};

export function VoiceAssistantDrawer({
  user,
  loginStep = "phone",
  language,
  setLanguage,
  onExecuteAgentAction,
  onOpenIvr
}) {
  const t = useT(language);
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState("");
  const [input, setInput] = useState("");
  const captureRef = useRef(null);

  useBodyScrollLock(open);

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: GREETING_BY_LANG[language]?.text || GREETING_BY_LANG.te.text,
      spokenText: GREETING_BY_LANG[language]?.spokenText,
      provider: "Sarvam AI Ready"
    }
  ]);

  // Keep starter greeting synced when the user switches తెలుగు / English / Tenglish before chatting
  useEffect(() => {
    const g = GREETING_BY_LANG[language] || GREETING_BY_LANG.te;
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === "assistant") {
        return [{ ...prev[0], text: g.text, spokenText: g.spokenText }];
      }
      return prev;
    });
    if (open) {
      speakText(g.text, language, { spokenText: g.spokenText });
    }
  }, [language]);

  useEffect(() => {
    return () => {
      if (captureRef.current) captureRef.current();
    };
  }, []);

  async function sendUtterance(rawText) {
    const clean = String(rawText || "").trim();
    if (!clean) return;

    setInterimSpeech("");
    setMessages((prev) => [...prev, { role: "user", text: clean }]);
    setInput("");

    try {
      const res = await apiFetch("/api/voice/agent", {
        method: "POST",
        body: {
          utterance: clean,
          language,
          role: user?.role || "worker",
          userId: user?.id,
          isAuthenticated: Boolean(user),
          loginStep,
          autoExecute: true
        }
      });

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.reply,
          spokenText: res.spokenText,
          provider: res.provider,
          action: res.action,
          createdComplaint: res.createdComplaint
        }
      ]);

      await speakText(res.reply, language, { spokenText: res.spokenText });
      onExecuteAgentAction?.(res);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Error: ${err.message}`, provider: "system" }
      ]);
    }
  }

  function handleMicTap() {
    if (listening && captureRef.current) {
      captureRef.current.submitNow?.();
      return;
    }

    stopSpeaking();
    setInterimSpeech("");
    setListening(true);
    captureRef.current = startVoiceCapture({
      language,
      onInterim: (live) => setInterimSpeech(live),
      onStatusChange: (s) => {
        if (s === "idle") {
          setListening(false);
          captureRef.current = null;
        }
      },
      onResult: (transcript) => sendUtterance(transcript),
      onError: (msg) => {
        setListening(false);
        setInterimSpeech("");
        captureRef.current = null;
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: msg, provider: "mic-fallback" }
        ]);
      }
    });
  }

  async function handleGuidedVoiceLoginClick() {
    if (user) {
      const alreadyMsg =
        language === "te"
          ? `మీరు ఇప్పటికే ${user.name} (${user.role === "employer" ? "యజమాని" : "కార్మికుడు"}) గా లాగిన్ అయి ఉన్నారు.`
          : language === "tenglish"
          ? `Meeru already ${user.name} (${user.role}) ga login ayi unnaru.`
          : `You are already signed in as ${user.name} (${user.role}).`;
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: alreadyMsg, provider: "auth-guide" }
      ]);
      speakText(alreadyMsg, language);
      return;
    }

    const guide = LOGIN_GUIDE_BY_LANG[language] || LOGIN_GUIDE_BY_LANG.te;
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        text: guide.text,
        spokenText: guide.spokenText,
        provider: "guided-voice-login"
      }
    ]);
    await speakText(guide.text, language, { spokenText: guide.spokenText });
    if (!listening) {
      handleMicTap();
    }
  }

  const tiles = TILES_BY_LANG[language] || TILES_BY_LANG.en;
  const chipSet = CHIPS_BY_LANG[language] || CHIPS_BY_LANG.en;
  const demoChips = user ? chipSet.loggedIn : chipSet.loggedOut;

  return (
    <>
      {!open && (
        <div className="fixed right-4 bottom-20 lg:bottom-6 z-40 flex flex-col items-end gap-2">
          {!user && (
            <div className="bg-on-surface text-white text-[11px] font-bold px-3.5 py-1.5 rounded-full shadow-lg">
              {t.voice.tooltipText}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              const g = GREETING_BY_LANG[language] || GREETING_BY_LANG.te;
              speakText(g.text, language, { spokenText: g.spokenText });
            }}
            className="voice-pill-pulse bg-secondary hover:opacity-95 text-on-secondary rounded-full pl-3.5 pr-5 py-3 shadow-xl flex items-center gap-3 border-2 border-white/30 transition"
            aria-label="Open AI Voice Assistant"
          >
            <span className="w-8 h-8 rounded-full bg-white text-secondary flex items-center justify-center shrink-0">
              <Mic className="w-4 h-4" />
            </span>
            <span className="text-left leading-tight">
              <span className="block text-xs sm:text-sm font-extrabold">{t.voice.pillLabel}</span>
              <span className="block text-[10px] opacity-90 font-semibold">{t.voice.pillSub}</span>
            </span>
          </button>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-end sm:p-5 overscroll-contain">
          <div className="bg-surface-container-lowest w-full sm:max-w-md sm:rounded-3xl rounded-t-3xl border border-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="bg-secondary text-on-secondary px-4 py-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
                  <Mic className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold">{t.voice.sheetTitle}</h2>
                  <p className="text-[11px] opacity-90">
                    Active Voice: {language === "te" ? "తెలుగు (te-IN)" : language === "tenglish" ? "Tenglish (te-IN)" : "English (en-IN)"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  if (captureRef.current) captureRef.current();
                  setOpen(false);
                }}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
                aria-label="Close voice drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              data-modal-scroll="true"
              className="p-4 space-y-3 overflow-y-auto overscroll-contain flex-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1 bg-surface-container-low p-1 rounded-full border border-outline-variant/60">
                  {[
                    { code: "te", label: "తెలుగు" },
                    { code: "en", label: "English" },
                    { code: "tenglish", label: "Tenglish" }
                  ].map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setLanguage(opt.code)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        language === opt.code
                          ? "bg-primary text-on-primary"
                          : "text-on-surface-variant"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <a
                  href="tel:108"
                  onClick={() => sendUtterance(language === "te" ? "ప్రమాదం 108 సహాయం" : "Accident 108 emergency")}
                  className="px-3 py-1 rounded-full bg-error text-white text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <PhoneCall className="w-3 h-3" />
                  Call 108
                </a>
              </div>

              <div className="bg-surface-container-low border border-outline-variant/60 rounded-2xl p-4 text-center space-y-2">
                <button
                  type="button"
                  onClick={handleMicTap}
                  className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center text-white shadow-lg transition ${
                    listening
                      ? "bg-primary scale-105 voice-pill-pulse"
                      : "bg-secondary hover:opacity-95"
                  }`}
                  aria-label="Tap to Speak"
                >
                  <Mic className="w-7 h-7" />
                </button>
                <p className="text-sm font-extrabold text-on-surface">
                  {listening ? t.voice.listening : t.voice.tapToSpeak}
                </p>
                {listening && (
                  <p className="text-xs font-semibold text-primary">
                    {interimSpeech ? `“${interimSpeech}”` : "Tap mic again when done speaking"}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleGuidedVoiceLoginClick}
                  className="p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant hover:border-primary flex items-center gap-2 font-bold text-on-surface text-left"
                >
                  <UserCheck className="w-4 h-4 text-primary shrink-0" />
                  {tiles.login}
                </button>
                <button
                  type="button"
                  onClick={() => sendUtterance(chipSet.loggedIn[1])}
                  className="p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant hover:border-secondary flex items-center gap-2 font-bold text-on-surface text-left"
                >
                  <Briefcase className="w-4 h-4 text-secondary shrink-0" />
                  {tiles.jobs}
                </button>
                <button
                  type="button"
                  onClick={() => sendUtterance(chipSet.loggedIn[0])}
                  className="p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant hover:border-error flex items-center gap-2 font-bold text-on-surface text-left"
                >
                  <AlertTriangle className="w-4 h-4 text-error shrink-0" />
                  {tiles.complaint}
                </button>
                <button
                  type="button"
                  onClick={() => sendUtterance(chipSet.loggedIn[3])}
                  className="p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant hover:border-primary flex items-center gap-2 font-bold text-on-surface text-left"
                >
                  <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                  {tiles.schemes}
                </button>
              </div>

              <div
                data-modal-scroll="true"
                className="space-y-2 max-h-48 overflow-y-auto pr-1"
              >
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl p-3 text-xs space-y-1 ${
                      m.role === "user"
                        ? "bg-primary-fixed text-on-surface ml-8 font-semibold"
                        : "bg-surface-container-low border border-outline-variant/60 text-on-surface mr-4"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="leading-relaxed">{m.text}</p>
                      {m.role === "assistant" && (
                        <button
                          type="button"
                          onClick={() => speakText(m.text, language, { spokenText: m.spokenText })}
                          className="w-6 h-6 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0"
                          aria-label="Replay message audio"
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {m.createdComplaint && (
                      <div className="px-2.5 py-1 rounded-lg bg-primary text-on-primary text-[11px] font-bold">
                        Live Case Created: #{m.createdComplaint.id} ({m.createdComplaint.category})
                      </div>
                    )}
                    {m.provider && (
                      <p className="text-[10px] font-semibold text-on-surface-variant opacity-80">
                        Engine: {m.provider}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {demoChips.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => sendUtterance(phrase)}
                    className="px-2.5 py-1 rounded-full bg-secondary-container/70 text-on-secondary-container text-[11px] font-bold hover:opacity-90 text-left"
                  >
                    “{phrase}”
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenIvr();
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-secondary-container text-on-secondary-container text-xs font-extrabold flex items-center justify-center gap-2"
              >
                <PhoneCall className="w-4 h-4" />
                {t.voice.launchIvr}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendUtterance(input);
              }}
              className="p-3 border-t border-outline-variant/60 bg-surface-container-low flex gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  language === "te"
                    ? "తెలుగులో టైప్ చేయండి (లేదా ఫోన్ నంబర్)..."
                    : language === "tenglish"
                    ? "Tenglish lo type cheyandi..."
                    : "Type in English, Telugu, or Tenglish..."
                }
                className="flex-1 bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2 text-xs outline-none focus:border-primary"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-primary text-on-primary flex items-center justify-center"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
