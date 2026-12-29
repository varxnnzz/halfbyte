import React, { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, MapPin, Mic, Search, ShieldCheck, Volume2 } from "lucide-react";
import { WorksiteMap } from "../components/WorksiteMap.jsx";
import { useT } from "../i18n/translations.js";
import { apiFetch } from "../utils/api.js";
import { speakText, startVoiceCapture } from "../utils/speech.js";

const AP_TS_CITIES = ["All", "Vijayawada", "Hyderabad", "Visakhapatnam", "Warangal", "Guntur"];
const TRADES = ["All", "Centering", "Masonry", "Electrical", "Loading"];

export function WorkerJobsScreen({
  user,
  language,
  jobs,
  applications,
  initialFilter,
  onDataChanged
}) {
  const t = useT(language);
  const [cityFilter, setCityFilter] = useState(initialFilter?.city || "All");
  const [tradeFilter, setTradeFilter] = useState(initialFilter?.trade || "All");
  const [query, setQuery] = useState("");
  const [selectedJob, setSelectedJob] = useState(null);
  const [listening, setListening] = useState(false);
  const [applyingId, setApplyingId] = useState(null);
  const [pinInputs, setPinInputs] = useState({});
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (initialFilter?.city) setCityFilter(initialFilter.city);
    if (initialFilter?.trade) setTradeFilter(initialFilter.trade);
  }, [initialFilter]);

  const filteredJobs = jobs.filter((job) => {
    if (cityFilter !== "All" && job.city.toLowerCase() !== cityFilter.toLowerCase()) {
      return false;
    }
    if (
      tradeFilter !== "All" &&
      !`${job.trade} ${job.title}`.toLowerCase().includes(tradeFilter.toLowerCase())
    ) {
      return false;
    }
    if (query.trim()) {
      const needle = query.toLowerCase();
      const hay = `${job.title} ${job.city} ${job.location} ${job.workDetails} ${job.qualifications}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  const activeJob =
    filteredJobs.find((j) => j.id === selectedJob?.id) || filteredJobs[0] || null;

  const workerApps = applications.filter((a) => a.workerId === user.id);

  function readJobAloud(job) {
    if (!job) return;
    const cityTeMap = {
      Vijayawada: "విజయవాడ",
      Hyderabad: "హైదరాబాద్",
      Visakhapatnam: "విశాఖపట్నం",
      Warangal: "వరంగల్",
      Guntur: "గుంటూరు"
    };
    const tradeTeMap = {
      Centering: "సెంటరింగ్ మరియు రాడ్ బెండింగ్",
      Masonry: "తాపీ మరియు మేస్త్రీ",
      Electrical: "ఎలక్ట్రికల్",
      Loading: "లోడింగ్ మరియు హెల్పర్",
      Plumbing: "ప్లంబింగ్"
    };
    const cityTe = cityTeMap[job.city] || job.city;
    const tradeTe = tradeTeMap[job.trade] || job.trade;

    const text =
      language === "te"
        ? `${cityTe} లో ${tradeTe} పని ఉంది. రోజు కూలి ${job.dailyPay} రూపాయలు. యజమాని: ${job.employerName}. సాయంత్రం చెల్లింపు ఉంటుంది.`
        : language === "tenglish"
        ? `${job.city} lo ${job.title} pani undi. Roju kooli ₹${job.dailyPay}. Place: ${job.location}.`
        : `${job.title} at ${job.location}. Pay is ₹${job.dailyPay} per day (${job.payoutSchedule}). Work: ${job.workDetails}. Qualifications: ${job.qualifications}.`;

    const spokenText =
      language === "tenglish"
        ? `${cityTe} లో ${tradeTe} పని ఉంది. రోజు కూలి ${job.dailyPay} రూపాయలు.`
        : text;

    speakText(text, language, { spokenText });
  }

  function handleVoiceSearch() {
    setListening(true);
    startVoiceCapture({
      language,
      onStatusChange: (s) => s === "idle" && setListening(false),
      onResult: async (transcript) => {
        try {
          const agentRes = await apiFetch("/api/voice/agent", {
            method: "POST",
            body: { utterance: transcript, language, role: "worker", userId: user.id, autoExecute: false }
          });
          if (agentRes.slots?.city) setCityFilter(agentRes.slots.city);
          if (agentRes.slots?.trade) setTradeFilter(agentRes.slots.trade);
          setQuery(agentRes.slots?.city || agentRes.slots?.trade ? "" : transcript);
          speakText(agentRes.reply, language, { spokenText: agentRes.spokenText });
        } catch {
          setQuery(transcript);
        }
      },
      onError: (msg) => {
        setListening(false);
        setErrorMsg(msg);
      }
    });
  }

  async function handleApply(jobId) {
    setErrorMsg("");
    setFeedbackMsg("");
    setApplyingId(jobId);
    try {
      const res = await apiFetch(`/api/jobs/${jobId}/apply`, {
        method: "POST",
        body: { workerId: user.id }
      });
      setFeedbackMsg(
        res.alreadyApplied
          ? "Already applied to this worksite. Check My Hired Shifts below."
          : "Applied successfully! The employer can now see your profile and issue your 4-digit Shift Check-In PIN."
      );
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setApplyingId(null);
    }
  }

  async function handleShiftCheckIn(app) {
    setErrorMsg("");
    setFeedbackMsg("");
    const pinToUse = pinInputs[app.id] ?? app.checkInPin ?? "";
    try {
      const res = await apiFetch(`/api/applications/${app.id}/checkin`, {
        method: "POST",
        body: { pin: pinToUse }
      });
      setFeedbackMsg(
        `Shift checked in for ${app.jobTitle}! Total verified shifts: ${res.application.checkedInShifts.length}.`
      );
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 pb-36 lg:pb-10 space-y-4">
      {/* Top Filter & Voice Search Bar */}
      <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h1 className="text-lg sm:text-xl font-extrabold text-on-surface">{t.jobs.workerTitle}</h1>
          <div className="flex gap-2 flex-1 md:max-w-md">
            <div className="flex items-center flex-1 bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2">
              <Search className="w-4 h-4 text-on-surface-variant mr-2 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.jobs.speakSearch}
                className="w-full bg-transparent text-sm text-on-surface outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleVoiceSearch}
              className={`px-3.5 py-2 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition ${
                listening
                  ? "bg-secondary text-on-secondary"
                  : "bg-secondary-container text-on-secondary-container"
              }`}
            >
              <Mic className="w-4 h-4" />
              <span className="hidden sm:inline">{listening ? "Listening..." : "Speak"}</span>
            </button>
          </div>
        </div>

        {/* City & Trade Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {AP_TS_CITIES.map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => setCityFilter(city)}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                cityFilter === city
                  ? "bg-primary text-on-primary border-primary"
                  : "bg-surface-container-lowest text-on-surface-variant border-outline-variant"
              }`}
            >
              {city === "All" ? "All AP & TS" : city}
            </button>
          ))}
          <span className="text-outline-variant hidden sm:inline">|</span>
          {TRADES.map((trade) => (
            <button
              key={trade}
              type="button"
              onClick={() => setTradeFilter(trade)}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                tradeFilter === trade
                  ? "bg-secondary text-on-secondary border-secondary"
                  : "bg-surface-container-low text-on-surface-variant border-outline-variant/70"
              }`}
            >
              {trade === "All" ? "All Trades" : trade}
            </button>
          ))}
        </div>
      </div>

      {feedbackMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-primary-fixed border border-primary/25 text-xs sm:text-sm font-bold text-primary">
          {feedbackMsg}
        </div>
      )}
      {errorMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-error-container text-xs sm:text-sm font-bold text-on-error-container">
          {errorMsg}
        </div>
      )}

      {/* Desktop 3-Column Hybrid Layout / Mobile Card Flow */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr_350px] gap-4 items-start">
        {/* Column 1: Nearby Worksites Cards */}
        <div className="space-y-3 order-2 lg:order-1">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-on-surface">
              {t.jobs.nearbyList} ({filteredJobs.length})
            </h2>
            <span className="text-[11px] font-semibold text-on-surface-variant">Sorted by pay</span>
          </div>

          {filteredJobs.map((job) => {
            const isSelected = activeJob?.id === job.id;
            const myApp = workerApps.find((a) => a.jobId === job.id);
            return (
              <div
                key={job.id}
                onClick={() => setSelectedJob(job)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && setSelectedJob(job)}
                className={`rounded-2xl p-4 border transition cursor-pointer bg-surface-container-lowest ${
                  isSelected
                    ? "border-2 border-primary shadow-sm"
                    : "border-outline-variant/80 hover:border-primary/50"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-on-surface">{job.title}</h3>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {job.employerName} · {job.city}, {job.state}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-primary text-on-primary text-xs font-extrabold shrink-0">
                    ₹{job.dailyPay}/day
                  </span>
                </div>

                {/* Mobile inline 4-field details so mobile never needs a side pane */}
                <div className="lg:hidden mt-3 bg-surface-container-low rounded-xl p-3 space-y-1.5 text-xs text-on-surface">
                  <p>
                    <strong>1. Where:</strong> {job.location}
                  </p>
                  <p>
                    <strong>2. Daily Pay:</strong> ₹{job.dailyPay}/day · {job.payoutSchedule}
                  </p>
                  <p>
                    <strong>3. What Work:</strong> {job.workDetails}
                  </p>
                  <p>
                    <strong>4. Qualifications:</strong> {job.qualifications}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-primary inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {job.employerOnTimePayScore}% On-Time Pay
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        readJobAloud(job);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container text-[11px] font-bold"
                    >
                      <Volume2 className="w-3 h-3" />
                      {t.jobs.readAloud}
                    </button>
                    <button
                      type="button"
                      disabled={applyingId === job.id || Boolean(myApp)}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleApply(job.id);
                      }}
                      className={`lg:hidden px-3 py-1 rounded-full text-[11px] font-bold ${
                        myApp
                          ? "bg-primary-fixed text-primary"
                          : "bg-primary text-on-primary"
                      }`}
                    >
                      {myApp ? myApp.status : "Apply"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Column 2: Interactive Leaflet AP/TS Worksite Map (Visible on both Mobile & Desktop) */}
        <div className="order-1 lg:order-2 space-y-2 bg-surface-container-lowest lg:bg-transparent border border-outline-variant/80 lg:border-0 rounded-2xl p-2.5 lg:p-0">
          <div className="lg:hidden flex items-center justify-between px-1">
            <span className="text-xs font-extrabold text-on-surface flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
              AP &amp; TS Live Worksite Map
            </span>
            <span className="text-[11px] font-bold text-secondary shrink-0">
              {filteredJobs.length} sites pinned
            </span>
          </div>

          <div className="h-[280px] sm:h-[360px] lg:h-[540px]">
            <WorksiteMap
              jobs={filteredJobs}
              selectedJobId={activeJob?.id}
              onSelectJob={(job) => setSelectedJob(job)}
            />
          </div>

          {activeJob && (
            <div className="lg:hidden rounded-xl bg-surface-container-low border border-outline-variant/70 px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-on-surface truncate">{activeJob.title}</p>
                <p className="text-[11px] font-bold text-primary truncate">
                  {activeJob.city}, {activeJob.state} · ₹{activeJob.dailyPay}/day
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => readJobAloud(activeJob)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container text-[11px] font-bold"
                  aria-label="Listen to selected job"
                >
                  <Volume2 className="w-3 h-3" />
                </button>
                {(() => {
                  const myApp = workerApps.find((a) => a.jobId === activeJob.id);
                  return (
                    <button
                      type="button"
                      disabled={applyingId === activeJob.id || Boolean(myApp)}
                      onClick={() => handleApply(activeJob.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                        myApp ? "bg-primary-fixed text-primary" : "bg-primary text-on-primary"
                      }`}
                    >
                      {myApp ? myApp.status : "Apply"}
                    </button>
                  );
                })()}
              </div>
            </div>
          )}
        </div>

        {/* Column 3: Desktop Structured 4-Section Selected Job Details + Apply */}
        <div className="hidden lg:block order-3 bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-5 space-y-3.5 sticky top-20">
          {activeJob ? (
            <>
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-primary-fixed text-primary text-[11px] font-bold">
                  Verified Worksite · {activeJob.openings} Openings
                </span>
                <span className="text-xs font-bold text-secondary">
                  {activeJob.employerOnTimePayScore}% Pay Score
                </span>
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-on-surface">{activeJob.title}</h2>
                <p className="text-xs text-on-surface-variant">
                  Posted by {activeJob.employerName} · Supervisor: {activeJob.supervisorName}
                </p>
              </div>

              <div className="bg-surface-container-low rounded-xl p-3 space-y-1">
                <p className="text-[11px] font-extrabold text-primary">{t.jobs.whereLabel}</p>
                <p className="text-sm font-bold text-on-surface">{activeJob.location}</p>
              </div>

              <div className="bg-secondary-container/45 rounded-xl p-3 space-y-1">
                <p className="text-[11px] font-extrabold text-secondary">{t.jobs.payLabel}</p>
                <p className="text-lg font-extrabold text-secondary">₹{activeJob.dailyPay} / day</p>
                <p className="text-xs text-on-surface-variant">{activeJob.payoutSchedule}</p>
              </div>

              <div className="bg-surface-container-low rounded-xl p-3 space-y-1">
                <p className="text-[11px] font-extrabold text-primary">{t.jobs.workLabel}</p>
                <p className="text-sm font-semibold text-on-surface">{activeJob.workDetails}</p>
              </div>

              <div className="bg-surface-container-low rounded-xl p-3 space-y-1">
                <p className="text-[11px] font-extrabold text-primary">{t.jobs.qualLabel}</p>
                <p className="text-xs font-semibold text-on-surface">{activeJob.qualifications}</p>
              </div>

              {(() => {
                const app = workerApps.find((a) => a.jobId === activeJob.id);
                return (
                  <button
                    type="button"
                    disabled={applyingId === activeJob.id || Boolean(app)}
                    onClick={() => handleApply(activeJob.id)}
                    className={`w-full py-3 rounded-xl font-bold text-sm transition ${
                      app
                        ? "bg-primary-fixed text-primary border border-primary/30"
                        : "bg-primary hover:bg-primary-container text-on-primary"
                    }`}
                  >
                    {app ? `${app.status}${app.checkInPin ? ` · Shift PIN ${app.checkInPin}` : ""}` : t.jobs.applyBtn}
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={() => readJobAloud(activeJob)}
                className="w-full py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest hover:bg-surface-container text-xs font-bold text-primary inline-flex items-center justify-center gap-1.5"
              >
                <Volume2 className="w-4 h-4" />
                Listen in Telugu / Voice ({t.jobs.readAloud})
              </button>
            </>
          ) : (
            <p className="text-sm text-on-surface-variant">No jobs match this filter.</p>
          )}
        </div>
      </div>

      {/* Hired Contracts & Daily 4-Digit Shift Check-In (Attendance Proof for Legitimacy) */}
      <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-extrabold text-on-surface flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-primary" />
              My Active Worksite Contracts &amp; 4-Digit Shift Check-In
            </h2>
            <p className="text-xs text-on-surface-variant">
              Daily PIN check-ins build verifiable attendance proof against unpaid wages or false no-show disputes.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-primary-fixed text-primary text-xs font-bold">
            {workerApps.length} Active / Applied
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {workerApps.map((app) => (
            <div
              key={app.id}
              className="rounded-xl border border-outline-variant/70 bg-surface-container-low p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-on-surface">{app.jobTitle}</p>
                  <p className="text-xs text-on-surface-variant">
                    {app.employerName} · ₹{app.dailyPay}/day
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {app.channel === "IVR Keypad" && (
                    <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-[10px] font-bold">
                      Via IVR
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      app.status === "HIRED"
                        ? "bg-primary text-on-primary"
                        : "bg-secondary-container text-on-secondary-container"
                    }`}
                  >
                    {app.status}
                  </span>
                </div>
              </div>

              {app.status === "HIRED" ? (
                <>
                  <div className="flex items-center justify-between text-xs bg-surface-container-lowest rounded-lg px-2.5 py-1.5 border border-outline-variant/50">
                    <span className="font-semibold text-on-surface-variant">
                      Site PIN: <strong className="text-on-surface">{app.checkInPin}</strong>
                    </span>
                    <span className="font-bold text-primary inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {app.checkedInShifts?.length || 0}{" "}
                      {(app.checkedInShifts?.length || 0) === 1 ? "Shift" : "Shifts"} Logged
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={4}
                      value={pinInputs[app.id] ?? app.checkInPin ?? ""}
                      onChange={(e) =>
                        setPinInputs((prev) => ({
                          ...prev,
                          [app.id]: e.target.value.replace(/\D/g, "").slice(0, 4)
                        }))
                      }
                      placeholder="4-digit PIN"
                      className="w-24 bg-surface-container-lowest border border-outline-variant rounded-lg px-2.5 py-1.5 text-xs font-bold text-center"
                    />
                    <button
                      type="button"
                      onClick={() => handleShiftCheckIn(app)}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-container text-on-primary text-xs font-bold"
                    >
                      Verify PIN &amp; Check In Today
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-on-surface-variant">
                  Waiting for {app.employerName} to approve Hire &amp; issue your 4-digit Shift Check-In PIN.
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
