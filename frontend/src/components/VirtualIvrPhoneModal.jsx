import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Mic,
  Phone,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  Volume2,
  X
} from "lucide-react";
import { apiFetch } from "../utils/api.js";
import { playDtmfTone, speakText, startVoiceCapture, stopSpeaking } from "../utils/speech.js";
import { useBodyScrollLock } from "../utils/useBodyScrollLock.js";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
const VIRTUAL_NUMBER = "040-4890-7382";

export function VirtualIvrPhoneModal({
  isOpen,
  user,
  onClose,
  language,
  onComplaintCreated,
  onDataChanged
}) {
  const [callState, setCallState] = useState("idle"); // idle | dialing | connected
  const [menuMode, setMenuMode] = useState("MAIN"); // MAIN | JOBS
  const [jobIndex, setJobIndex] = useState(0);
  const [totalJobs, setTotalJobs] = useState(0);
  const [currentJob, setCurrentJob] = useState(null);
  const [existingApp, setExistingApp] = useState(null);
  const [acceptedJobBanner, setAcceptedJobBanner] = useState(null);

  const [callerPhone, setCallerPhone] = useState(user?.phone || "");
  const [screenTitle, setScreenTitle] = useState("Nokia 105 · AP/TS Basic Phone");
  const [screenText, setScreenText] = useState(
    `Tap "Dial Missed Call" to simulate dialing ${VIRTUAL_NUMBER} at ₹0 balance.`
  );
  const [lastAction, setLastAction] = useState(null);
  const [customIssue, setCustomIssue] = useState("Nenu pani chesina dabbulu ivvaledu");
  const [listening, setListening] = useState(false);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (user?.phone) {
      setCallerPhone(user.phone);
    }
  }, [user?.phone]);

  if (!isOpen) return null;

  async function handleMissedCall() {
    playDtmfTone("1", 120);
    setCallState("dialing");
    setMenuMode("MAIN");
    setJobIndex(0);
    setTotalJobs(0);
    setCurrentJob(null);
    setExistingApp(null);
    setAcceptedJobBanner(null);
    setScreenTitle(`Calling ${VIRTUAL_NUMBER}...`);
    setScreenText(
      "Auto-disconnecting after 1 ring (₹0.00 charged) -> Free Karmika Seva Callback incoming..."
    );

    try {
      const res = await apiFetch("/api/ivr/simulate", {
        method: "POST",
        body: { step: "missed_call", callerPhone, language }
      });

      setTimeout(() => {
        setCallState("connected");
        setMenuMode("MAIN");
        setScreenTitle("Connected · Karmika Seva Telugu IVR");
        setScreenText(
          "1: AP/TS Jobs | 2: Record Complaint | 3: BOCW Schemes | 9: 108 Accident"
        );
        speakText(res.spokenPrompt, language, { spokenText: res.spokenText });
      }, 900);
    } catch (err) {
      setCallState("idle");
      setScreenText(err.message);
    }
  }

  async function handleKeyPress(digit) {
    playDtmfTone(digit);
    if (callState !== "connected") return;

    setScreenTitle(`Pressed [${digit}] · Processing...`);
    try {
      const res = await apiFetch("/api/ivr/simulate", {
        method: "POST",
        body: {
          step: "dtmf",
          menuMode,
          jobIndex,
          digit,
          callerPhone,
          transcript: customIssue,
          language
        }
      });

      setLastAction(res);
      if (res.nextMenuMode) setMenuMode(res.nextMenuMode);
      if (res.jobIndex !== undefined) setJobIndex(res.jobIndex);
      if (res.totalJobs !== undefined) setTotalJobs(res.totalJobs);
      setCurrentJob(res.currentJob || null);
      setExistingApp(res.existingApplication || null);

      if (res.createdComplaint) {
        setScreenTitle(`Logged ${res.createdComplaint.id} [Via IVR]`);
        setAcceptedJobBanner(null);
        await onComplaintCreated?.(res.createdComplaint);
        await onDataChanged?.();
      } else if (res.action === "IVR_JOB_ACCEPTED" && res.currentJob) {
        setScreenTitle(
          res.alreadyApplied
            ? `Job ${res.jobIndex + 1}/${res.totalJobs} · Status`
            : `Accepted Job ${res.jobIndex + 1}/${res.totalJobs}!`
        );
        setAcceptedJobBanner({
          job: res.currentJob,
          app: res.existingApplication,
          alreadyApplied: res.alreadyApplied
        });
        await onDataChanged?.();
      } else if (res.nextMenuMode === "JOBS" && res.currentJob) {
        setScreenTitle(
          `Job ${(res.jobIndex ?? 0) + 1}/${res.totalJobs} · ${res.currentJob.city} ₹${res.currentJob.dailyPay}/d`
        );
        setAcceptedJobBanner(null);
      } else if (res.action === "BACK_TO_MAIN") {
        setScreenTitle("Main Menu · Karmika Seva IVR");
        setAcceptedJobBanner(null);
      } else {
        setScreenTitle(`IVR Option [${digit}]`);
      }

      setScreenText(
        res.nextMenuMode === "JOBS" && res.currentJob && res.action !== "IVR_JOB_ACCEPTED"
          ? `${res.currentJob.title} (${res.currentJob.city} · ₹${res.currentJob.dailyPay}/d). 1:Accept | 2:Next | 3:Repeat | 0:Menu`
          : res.spokenPrompt
      );
      speakText(res.spokenPrompt, language, { spokenText: res.spokenText });
    } catch (err) {
      setScreenText(err.message);
    }
  }

  function handleVoiceIvrRecord() {
    setListening(true);
    startVoiceCapture({
      language,
      onStatusChange: (st) => {
        if (st === "idle") setListening(false);
      },
      onResult: async (transcript) => {
        setCustomIssue(transcript);
        if (callState === "connected") {
          const res = await apiFetch("/api/ivr/simulate", {
            method: "POST",
            body: {
              step: "voice_complaint",
              menuMode: "MAIN",
              digit: "2",
              callerPhone,
              transcript,
              language
            }
          });
          setLastAction(res);
          setMenuMode("MAIN");
          setCurrentJob(null);
          setScreenTitle(`Logged ${res.createdComplaint?.id} [Via IVR]`);
          setScreenText(res.spokenPrompt);
          speakText(res.spokenPrompt, language, { spokenText: res.spokenText });
          if (res.createdComplaint) {
            await onComplaintCreated?.(res.createdComplaint);
            await onDataChanged?.();
          }
        }
      },
      onError: (msg) => {
        setListening(false);
        setScreenText(msg);
      }
    });
  }

  function handleEndCall() {
    stopSpeaking();
    setCallState("idle");
    setMenuMode("MAIN");
    setJobIndex(0);
    setTotalJobs(0);
    setCurrentJob(null);
    setExistingApp(null);
    setAcceptedJobBanner(null);
    setScreenTitle("Call Ended · ₹0.00 Balance Used");
    setScreenText("All applications and tickets from this call are live on Karmika Seva.");
  }

  function getKeyHint(k) {
    if (menuMode === "JOBS") {
      if (k === "1") return "ACCEPT";
      if (k === "2" || k === "#") return "NEXT";
      if (k === "3" || k === "*") return "REPEAT";
      if (k === "0") return "MENU";
      if (k === "9") return "108";
      return "";
    }
    if (k === "1") return "JOBS";
    if (k === "2") return "ISSUE";
    if (k === "3") return "BOCW";
    if (k === "9") return "108";
    return "";
  }

  const nextJobNumber = totalJobs > 0 ? ((jobIndex + 1) % totalJobs) + 1 : 2;

  return (
    <div
      data-modal-scroll="true"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
    >
      <div className="bg-surface-container-lowest border border-outline-variant rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl grid md:grid-cols-[260px_1fr] gap-5 items-center relative">
        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            onClose();
          }}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface hover:bg-surface-variant"
          aria-label="Close IVR simulator"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left: Virtual Nokia / JioPhone Keypad Handset */}
        <div className="bg-[#1B221D] text-white rounded-[2rem] p-4 shadow-xl border-4 border-[#2F3A32] mx-auto w-full max-w-[260px]">
          <div className="w-14 h-1.5 bg-[#3B473E] rounded-full mx-auto mb-3" />

          {/* Green Monochrome LCD Screen */}
          <div className="bg-[#CBE3B6] text-[#122614] rounded-xl p-3 min-h-[132px] border-2 border-[#314435] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider border-b border-[#122614]/20 pb-1">
                <span>AP/TS GSM</span>
                <span>₹0.00 Bal</span>
              </div>
              <p className="text-xs font-extrabold mt-1.5 leading-snug">{screenTitle}</p>
              <p className="text-[11px] font-medium mt-1 leading-snug line-clamp-4">{screenText}</p>
            </div>
            <div className="text-[10px] font-bold flex justify-between pt-1.5 border-t border-[#122614]/15 mt-2">
              <span>
                {callState !== "connected"
                  ? "MENU"
                  : menuMode === "JOBS"
                  ? `JOBS ${jobIndex + 1}/${totalJobs}`
                  : "MAIN MENU"}
              </span>
              <span>{VIRTUAL_NUMBER}</span>
            </div>
          </div>

          {/* Call / Hangup Row */}
          <div className="grid grid-cols-2 gap-2 my-3">
            <button
              type="button"
              onClick={handleMissedCall}
              className="py-2 rounded-lg bg-[#00522E] hover:bg-[#1E6B43] text-white text-xs font-bold flex items-center justify-center gap-1"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Dial / Call
            </button>
            <button
              type="button"
              onClick={handleEndCall}
              className="py-2 rounded-lg bg-[#BA1A1A] hover:opacity-90 text-white text-xs font-bold flex items-center justify-center gap-1"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              Hang Up
            </button>
          </div>

          {/* Physical T9 Keypad */}
          <div className="grid grid-cols-3 gap-1.5">
            {KEYS.map((k) => {
              const hint = getKeyHint(k);
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleKeyPress(k)}
                  className="py-2 rounded-lg bg-[#2C3630] hover:bg-[#3A473F] active:scale-95 text-center transition border border-white/10"
                >
                  <div className="text-sm font-extrabold leading-none">{k}</div>
                  <div className="text-[8px] font-bold text-[#CBE3B6] mt-0.5 min-h-[10px]">
                    {hint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Context-Aware Controls (Main Menu vs Interactive Job Browser) */}
        <div className="space-y-3.5 pr-1">
          <div>
            <span className="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container text-[11px] font-bold">
              Virtual Helpline · {VIRTUAL_NUMBER}
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-on-surface mt-2">
              Free Missed-Call Callback IVR (Zero Internet)
            </h2>
            <p className="text-xs text-on-surface-variant mt-1">
              Workers step through nearby jobs, press <strong>1</strong> to accept &amp; apply by
              phone, press <strong>2</strong> for the next job, or press <strong>9</strong> for
              108 emergencies.
            </p>
          </div>

          {/* Caller Phone + Voice Recording Box */}
          <div className="bg-surface-container-low rounded-2xl p-3 border border-outline-variant/60 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[11px] font-bold text-on-surface-variant">
                Caller Keypad Phone Number
              </label>
              <button
                type="button"
                onClick={() => setCallerPhone("9848012345")}
                className="text-[10px] font-bold text-primary underline"
              >
                Fill Demo Phone
              </button>
            </div>
            <input
              type="tel"
              value={callerPhone}
              placeholder="Enter 10-digit caller phone"
              onChange={(e) => setCallerPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-1.5 text-sm font-bold text-on-surface"
            />
            {menuMode !== "JOBS" && (
              <>
                <label className="block text-[11px] font-bold text-on-surface-variant pt-1">
                  Spoken Issue (when pressing Key 2 on Main Menu)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customIssue}
                    onChange={(e) => setCustomIssue(e.target.value)}
                    className="flex-1 bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-1.5 text-xs font-semibold text-on-surface"
                  />
                  <button
                    type="button"
                    onClick={handleVoiceIvrRecord}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 ${
                      listening
                        ? "bg-secondary text-on-secondary"
                        : "bg-secondary-container text-on-secondary-container"
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    {listening ? "Listening" : "Speak"}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Active IVR Job Card + Accept/Next Submenu */}
          {menuMode === "JOBS" && currentJob ? (
            <div className="space-y-2.5">
              <div className="p-3.5 rounded-2xl bg-surface-container-low border border-primary/30 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-extrabold">
                    Job {jobIndex + 1} of {totalJobs}
                  </span>
                  <span className="text-sm font-extrabold text-secondary">
                    ₹{currentJob.dailyPay}/day
                  </span>
                </div>
                <p className="text-sm font-extrabold text-on-surface">{currentJob.title}</p>
                <p className="text-xs text-on-surface-variant">
                  {currentJob.employerName} · {currentJob.location}
                </p>
                <p className="text-[11px] font-semibold text-on-surface">
                  {currentJob.workDetails}
                </p>
                {existingApp && (
                  <p className="text-[11px] font-extrabold text-primary pt-0.5">
                    Status: {existingApp.status}
                    {existingApp.checkInPin ? ` · Shift PIN ${existingApp.checkInPin}` : ""}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleKeyPress("1")}
                  className="px-3 py-2.5 rounded-xl bg-primary text-on-primary font-bold flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  [1] Accept / Apply Job
                </button>
                <button
                  type="button"
                  onClick={() => handleKeyPress("2")}
                  className="px-3 py-2.5 rounded-xl bg-secondary text-on-secondary font-bold flex items-center justify-center gap-1"
                >
                  <span>[2] Next Job ({nextJobNumber}/{totalJobs})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleKeyPress("3")}
                  className="px-3 py-2 rounded-xl bg-surface-container border border-outline-variant font-bold text-on-surface flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  [3] Repeat Job
                </button>
                <button
                  type="button"
                  onClick={() => handleKeyPress("0")}
                  className="px-3 py-2 rounded-xl bg-surface-container border border-outline-variant font-bold text-on-surface"
                >
                  [0] Back to Main Menu
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={handleMissedCall}
                className="px-3 py-2.5 rounded-xl bg-primary text-on-primary font-bold flex items-center justify-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                1. Dial Missed Call
              </button>
              <button
                type="button"
                disabled={callState !== "connected"}
                onClick={() => handleKeyPress("1")}
                className="px-3 py-2.5 rounded-xl bg-surface-container border border-outline-variant font-bold text-on-surface disabled:opacity-45"
              >
                Press [1] Browse Jobs
              </button>
              <button
                type="button"
                disabled={callState !== "connected"}
                onClick={() => handleKeyPress("2")}
                className="px-3 py-2.5 rounded-xl bg-secondary text-on-secondary font-bold disabled:opacity-45"
              >
                Press [2] File Complaint
              </button>
              <button
                type="button"
                disabled={callState !== "connected"}
                onClick={() => handleKeyPress("9")}
                className="px-3 py-2.5 rounded-xl bg-error-container text-on-error-container font-bold disabled:opacity-45"
              >
                Press [9] Urgent 108 Alert
              </button>
            </div>
          )}

          {acceptedJobBanner && (
            <div className="p-3 rounded-xl bg-primary-fixed border border-primary/25 text-xs text-primary font-bold flex items-center justify-between gap-2">
              <span>
                {acceptedJobBanner.alreadyApplied
                  ? `Contract Status: ${acceptedJobBanner.job.title} (${acceptedJobBanner.app?.status})`
                  : `Live Job Application Sent: ${acceptedJobBanner.job.title} [Via IVR]`}
              </span>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            </div>
          )}

          {lastAction?.createdComplaint && (
            <div className="p-3 rounded-xl bg-primary-fixed border border-primary/25 text-xs text-primary font-bold flex items-center justify-between gap-2">
              <span>
                Live DB Ticket Created: {lastAction.createdComplaint.id} ({lastAction.createdComplaint.channel})
              </span>
              <Volume2 className="w-4 h-4 shrink-0" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
