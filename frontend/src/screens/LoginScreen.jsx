import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Lock, Mic, PhoneCall, Volume2 } from "lucide-react";
import { BrandLogo } from "../components/BrandLogo.jsx";
import { useT } from "../i18n/translations.js";
import { apiFetch } from "../utils/api.js";
import {
  extractSpokenDigitsClient,
  speakText,
  startVoiceCapture,
  stopSpeaking
} from "../utils/speech.js";

const DEMO_ACCOUNTS = [
  { label: "Ramesh · Worker (AP)", phone: "9848012345", role: "worker", state: "AP" },
  { label: "Srinivas · Worker (TS)", phone: "9848054321", role: "worker", state: "TS" },
  { label: "Sri Sai Infra · Employer", phone: "9849011223", role: "employer", state: "AP" },
  { label: "Deccan Builders · Employer", phone: "9849044556", role: "employer", state: "TS" }
];

const GUIDE_PROMPT = {
  te: {
    text: "నమస్కారం! కార్మిక సేవకు స్వాగతం. మీరు కార్మికుడు లేదా యజమాని ఎంచుకొని, మీ పది అంకెల ఫోన్ నంబర్ చెప్పండి లేదా టైప్ చేయండి.",
    spokenText:
      "నమస్కారం! కార్మిక సేవకు స్వాగతం. మీరు కార్మికుడు లేదా యజమాని ఎంచుకొని, మీ పది అంకెల ఫోన్ నంబర్ చెప్పండి లేదా టైప్ చేయండి."
  },
  en: {
    text: "Welcome to Karmika Seva. Choose Worker or Employer login, then speak or type your 10-digit mobile number to receive your OTP.",
    spokenText:
      "Welcome to Karmika Seva. Choose Worker or Employer login, then speak or type your 10 digit mobile number to receive your OTP."
  },
  tenglish: {
    text: "Namaskaram! Karmika Seva ki welcome. Worker leda Employer select chesi, mee 10-digit mobile number cheppandi leda type cheyandi.",
    spokenText:
      "నమస్కారం! కార్మిక సేవకు వెల్కమ్. వర్కర్ లేదా ఎంప్లాయర్ సెలెక్ట్ చేసి, మీ పది అంకెల ఫోన్ నంబర్ చెప్పండి లేదా టైప్ చేయండి."
  }
};

export function LoginScreen({
  language,
  onLoginSuccess,
  onOpenIvr,
  externalVoiceFill,
  onOtpSentChange
}) {
  const t = useT(language);
  const [role, setRole] = useState("worker");
  const [selectedState, setSelectedState] = useState("AP");
  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [listeningField, setListeningField] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const micCaptureRef = useRef(null);

  useEffect(() => {
    return () => {
      if (micCaptureRef.current) micCaptureRef.current();
    };
  }, []);

  useEffect(() => {
    if (!externalVoiceFill) return;
    const nextRole = externalVoiceFill.role || role;
    const nextState = externalVoiceFill.state || selectedState;
    if (externalVoiceFill.role) setRole(externalVoiceFill.role);
    if (externalVoiceFill.state) setSelectedState(externalVoiceFill.state);

    if (externalVoiceFill.phone) {
      setPhone(externalVoiceFill.phone);
      handleSendOtp(externalVoiceFill.phone, nextRole, nextState);
    } else if (externalVoiceFill.partialPhone) {
      setPhone(externalVoiceFill.partialPhone);
      setStatusMsg(
        language === "te"
          ? `వినిపించిన అంకెలు: ${externalVoiceFill.partialPhone} — దయచేసి మొత్తం 10 అంకెలు చెప్పండి.`
          : `Heard ${externalVoiceFill.partialPhone} — speak all 10 mobile digits clearly.`
      );
    } else if (externalVoiceFill.otp && otpSent) {
      setOtp(externalVoiceFill.otp);
      handleVerifyOtp(externalVoiceFill.otp, phone, nextRole, nextState);
    }
  }, [externalVoiceFill]);

  async function handleSendOtp(overridePhone, overrideRole, overrideState) {
    const targetPhone = typeof overridePhone === "string" ? overridePhone : phone;
    const targetRole = overrideRole || role;
    const targetState = overrideState || selectedState;
    setErrorMsg("");
    setStatusMsg("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/send-otp", {
        method: "POST",
        body: { phone: targetPhone, role: targetRole, state: targetState }
      });
      setOtpSent(true);
      onOtpSentChange?.(true);
      setOtp(res.demoOtp || "1234");
      setStatusMsg(t.login.otpSentHint);
      const spoken = res.spokenPrompt?.[language] || res.spokenPrompt?.te;
      speakText(spoken, language, {
        spokenText: language === "tenglish" ? res.spokenPrompt?.tenglish : spoken
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(overrideOtp, overridePhone, overrideRole, overrideState) {
    const code = typeof overrideOtp === "string" ? overrideOtp : otp;
    const targetPhone = overridePhone || phone;
    const targetRole = overrideRole || role;
    const targetState = overrideState || selectedState;
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/verify-otp", {
        method: "POST",
        body: { phone: targetPhone, otp: code, role: targetRole, state: targetState }
      });
      onLoginSuccess(res.user);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickDemo(account) {
    setRole(account.role);
    setSelectedState(account.state);
    setPhone(account.phone);
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/verify-otp", {
        method: "POST",
        body: {
          phone: account.phone,
          otp: "1234",
          role: account.role,
          state: account.state
        }
      });
      onLoginSuccess(res.user);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleVoicePhone() {
    if (listeningField && micCaptureRef.current) {
      micCaptureRef.current.submitNow?.();
      return;
    }

    stopSpeaking();
    setErrorMsg("");
    setInterimText("");
    setListeningField(true);
    micCaptureRef.current = startVoiceCapture({
      language,
      onInterim: (live) => setInterimText(live),
      onStatusChange: (st) => {
        if (st === "idle") {
          setListeningField(false);
          micCaptureRef.current = null;
        }
      },
      onResult: async (transcript) => {
        setInterimText("");
        const localDigits = extractSpokenDigitsClient(transcript);
        try {
          const agentRes = await apiFetch("/api/voice/agent", {
            method: "POST",
            body: {
              utterance: transcript,
              language,
              role,
              isAuthenticated: false,
              loginStep: otpSent ? "otp" : "phone",
              autoExecute: false
            }
          });

          const nextRole = agentRes.slots?.role || role;
          const nextState = agentRes.slots?.state || selectedState;
          if (agentRes.slots?.role) setRole(nextRole);
          if (agentRes.slots?.state) setSelectedState(nextState);

          if (agentRes.action === "FILL_PHONE_AND_SEND_OTP" && agentRes.slots?.phone) {
            setPhone(agentRes.slots.phone);
            await handleSendOtp(agentRes.slots.phone, nextRole, nextState);
            return;
          }
          if (agentRes.action === "VERIFY_OTP_LOGIN" && agentRes.slots?.otp && otpSent) {
            setOtp(agentRes.slots.otp);
            await handleVerifyOtp(agentRes.slots.otp, phone, nextRole, nextState);
            return;
          }
          if (agentRes.slots?.partialPhone) {
            setPhone(agentRes.slots.partialPhone);
          } else if (localDigits.length > 0 && localDigits.length <= 10) {
            setPhone(localDigits);
          }

          setStatusMsg(agentRes.reply);
          await speakText(agentRes.reply, language, { spokenText: agentRes.spokenText });
        } catch {
          if (localDigits.length === 10) {
            setPhone(localDigits);
            await handleSendOtp(localDigits);
          } else {
            setStatusMsg(`Heard: "${transcript}"`);
          }
        }
      },
      onError: (msg) => {
        setListeningField(false);
        setInterimText("");
        micCaptureRef.current = null;
        setErrorMsg(msg);
      }
    });
  }

  function handleListenPrompt() {
    const guide = GUIDE_PROMPT[language] || GUIDE_PROMPT.en;
    speakText(guide.text, language, { spokenText: guide.spokenText });
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-8 pb-28">
      <div className="w-full max-w-md space-y-4">
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-3xl p-5 sm:p-7 shadow-sm">
          <div className="flex items-start justify-between gap-3 mb-4">
            <BrandLogo hero subtitle={t.brandSubtitle} />
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-primary-fixed text-primary text-[11px] font-bold shrink-0">
              <Lock className="w-3 h-3" />
              Pre-Login Gate
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-extrabold text-on-surface leading-snug">
            {t.login.headline}
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">{t.login.subhead}</p>

          {/* Worker vs Employer Toggle (keeps user's phone input clean) */}
          <div className="grid grid-cols-2 gap-1.5 bg-surface-container-low p-1 rounded-2xl border border-outline-variant/50 mt-5">
            {[
              { id: "worker", label: t.login.workerTab },
              { id: "employer", label: t.login.employerTab }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setRole(tab.id);
                  setOtpSent(false);
                  onOtpSentChange?.(false);
                }}
                className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition ${
                  role === tab.id
                    ? "bg-primary text-on-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* State selector (AP / TS exclusive) */}
          <div className="flex items-center justify-between gap-2 mt-4">
            <span className="text-xs font-bold text-on-surface">{t.login.selectState}</span>
            <div className="flex items-center gap-2">
              {[
                { code: "AP", label: "Andhra Pradesh" },
                { code: "TS", label: "Telangana" }
              ].map((st) => (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => setSelectedState(st.code)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                    selectedState === st.code
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container-lowest text-on-surface border-outline-variant"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Phone & Voice Controls */}
          <div className="mt-4 bg-surface-container-low/70 border border-outline-variant/60 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-on-surface">Mobile Number Login</span>
              <button
                type="button"
                onClick={handleListenPrompt}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container text-xs font-bold hover:opacity-90"
              >
                <Volume2 className="w-3.5 h-3.5" />
                {t.login.listenTelugu}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                {t.login.phoneLabel}
              </label>
              <div className="flex gap-2">
                <div className="flex items-center flex-1 bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2.5 focus-within:border-primary">
                  <span className="text-sm font-bold text-on-surface-variant mr-2">+91</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="Enter 10-digit mobile number"
                    className="w-full bg-transparent text-base font-bold text-on-surface outline-none placeholder:text-xs placeholder:font-medium placeholder:text-on-surface-variant/60"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleVoicePhone}
                  className={`inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold shrink-0 border transition ${
                    listeningField
                      ? "bg-secondary text-on-secondary border-secondary voice-pill-pulse"
                      : "bg-secondary-container text-on-secondary-container border-secondary/20"
                  }`}
                >
                  <Mic className="w-4 h-4" />
                  <span className="hidden sm:inline">
                    {listeningField ? "Listening..." : t.login.speakNumber}
                  </span>
                </button>
              </div>
              {listeningField && (
                <p className="text-[11px] font-bold text-secondary mt-1.5">
                  {interimText
                    ? `Heard: "${interimText}"`
                    : "Listening — speak your 10 digits or say Worker/Employer (tap mic again to finish)"}
                </p>
              )}
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-xl p-3 flex items-start gap-2.5">
              <Volume2 className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-on-surface">{t.login.voiceAssistTitle}</p>
                <p className="text-[11px] text-on-surface-variant mt-0.5">{t.login.voiceAssistBody}</p>
              </div>
            </div>

            {otpSent && (
              <div>
                <label className="block text-xs font-bold text-primary mb-1">
                  4-Digit OTP (SMS / Voice Call)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="1234"
                  className="w-full bg-surface-container-lowest border-2 border-primary rounded-xl px-3.5 py-2.5 text-center tracking-[0.4em] text-lg font-extrabold text-on-surface outline-none"
                />
              </div>
            )}

            {statusMsg && (
              <p className="text-xs font-semibold text-primary bg-primary-fixed px-3 py-2 rounded-xl">
                {statusMsg}
              </p>
            )}
            {errorMsg && (
              <p className="text-xs font-semibold text-on-error-container bg-error-container px-3 py-2 rounded-xl">
                {errorMsg}
              </p>
            )}

            {!otpSent ? (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSendOtp()}
                className="w-full py-3 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-bold text-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
              >
                <span>{t.login.sendOtp}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleVerifyOtp()}
                className="w-full py-3 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-bold text-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
              >
                <span>{t.login.verifyOtp}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-[11px] text-center text-on-surface-variant mt-3 flex items-center justify-center gap-1">
            <Lock className="w-3 h-3 text-primary" />
            {t.login.privacyBadge}
          </p>
        </div>

        {/* Free Callback Virtual IVR Launcher Card */}
        <button
          type="button"
          onClick={onOpenIvr}
          className="w-full text-left bg-surface-container-lowest border border-outline-variant/80 hover:border-secondary rounded-2xl p-4 flex items-center justify-between gap-3 transition shadow-sm"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-secondary-container text-secondary flex items-center justify-center shrink-0">
              <PhoneCall className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-on-surface">{t.login.ivrTitle}</p>
              <p className="text-xs font-semibold text-secondary">{t.login.ivrSubtitle}</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0" />
        </button>

        {/* 1-Tap Judge Demo Accounts */}
        <div className="bg-surface-container-low border border-outline-variant/60 rounded-2xl p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-2">
            {t.login.quickDemoTitle}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.phone}
                type="button"
                onClick={() => handleQuickDemo(acc)}
                className="text-left px-2.5 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/70 hover:border-primary text-xs font-bold text-on-surface transition"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
