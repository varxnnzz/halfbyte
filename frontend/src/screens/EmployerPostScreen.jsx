import React, { useEffect, useState } from "react";
import { CheckCircle2, MapPin, Mic, PlusCircle, UserCheck } from "lucide-react";
import { WorksiteMap } from "../components/WorksiteMap.jsx";
import { useT } from "../i18n/translations.js";
import { apiFetch } from "../utils/api.js";
import { startVoiceCapture, speakText } from "../utils/speech.js";

const AP_TS_CITY_COORDS = {
  Vijayawada: { state: "AP", lat: 16.4971, lng: 80.6525 },
  Visakhapatnam: { state: "AP", lat: 17.6905, lng: 83.2089 },
  Guntur: { state: "AP", lat: 16.3067, lng: 80.4365 },
  Hyderabad: { state: "TS", lat: 17.4849, lng: 78.3916 },
  Warangal: { state: "TS", lat: 18.0072, lng: 79.5584 }
};

export function EmployerPostScreen({
  user,
  language,
  jobs,
  applications,
  externalVoiceJobPrefill,
  onDataChanged
}) {
  const t = useT(language);
  const [city, setCity] = useState("Vijayawada");
  const [selectedState, setSelectedState] = useState(user.state || "AP");
  const [coords, setCoords] = useState(AP_TS_CITY_COORDS.Vijayawada);
  const [title, setTitle] = useState("RCC Centering & Shuttering");
  const [trade, setTrade] = useState("Centering");
  const [location, setLocation] = useState("Benz Circle, near NTR Metro Pillar 14, Vijayawada");
  const [dailyPay, setDailyPay] = useState("1200");
  const [payoutSchedule, setPayoutSchedule] = useState("Daily 6:00 PM Cash / UPI");
  const [workDetails, setWorkDetails] = useState("4 Centering Workers · 8 AM–5 PM · 6 days");
  const [qualifications, setQualifications] = useState("2+ yrs slab centering, helmet & safety boots");
  const [workersNeeded, setWorkersNeeded] = useState("4");
  const [submitting, setSubmitting] = useState(false);
  const [listening, setListening] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!externalVoiceJobPrefill) return;
    if (externalVoiceJobPrefill.city) setCity(externalVoiceJobPrefill.city);
    if (externalVoiceJobPrefill.state) setSelectedState(externalVoiceJobPrefill.state);
    if (externalVoiceJobPrefill.lat && externalVoiceJobPrefill.lng) {
      setCoords({
        state: externalVoiceJobPrefill.state || "AP",
        lat: externalVoiceJobPrefill.lat,
        lng: externalVoiceJobPrefill.lng
      });
    }
    if (externalVoiceJobPrefill.dailyPay) setDailyPay(String(externalVoiceJobPrefill.dailyPay));
    if (externalVoiceJobPrefill.workersNeeded) {
      setWorkersNeeded(String(externalVoiceJobPrefill.workersNeeded));
    }
    if (externalVoiceJobPrefill.workDetails) {
      setWorkDetails(externalVoiceJobPrefill.workDetails);
    }
  }, [externalVoiceJobPrefill]);

  const myJobs = jobs.filter((j) => j.employerId === user.id);
  const myApps = applications.filter((a) => a.employerId === user.id);

  function handleCitySelect(nextCity) {
    setCity(nextCity);
    const meta = AP_TS_CITY_COORDS[nextCity];
    if (meta) {
      setSelectedState(meta.state);
      setCoords(meta);
    }
  }

  function handleDictateJob() {
    setErrorMsg("");
    setListening(true);
    startVoiceCapture({
      language,
      onStatusChange: (s) => s === "idle" && setListening(false),
      onResult: async (transcript) => {
        try {
          const res = await apiFetch("/api/voice/agent", {
            method: "POST",
            body: { utterance: transcript, language, role: "employer", userId: user.id }
          });
          if (res.slots?.city) handleCitySelect(res.slots.city);
          if (res.slots?.dailyPay) setDailyPay(String(res.slots.dailyPay));
          if (res.slots?.workersNeeded) setWorkersNeeded(String(res.slots.workersNeeded));
          setWorkDetails(transcript);
          setStatusMsg(`Voice filled work details: "${transcript}"`);
          speakText(res.reply, language, { spokenText: res.spokenText });
        } catch (err) {
          setWorkDetails(transcript);
        }
      },
      onError: (msg) => {
        setListening(false);
        setErrorMsg(msg);
      }
    });
  }

  async function handleSubmitJob(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/jobs", {
        method: "POST",
        body: {
          employerId: user.id,
          title,
          trade,
          state: selectedState,
          city,
          location,
          lat: coords.lat,
          lng: coords.lng,
          dailyPay: Number(dailyPay),
          payoutSchedule,
          workDetails,
          qualifications,
          workersNeeded: Number(workersNeeded)
        }
      });
      setStatusMsg(`Pinned "${res.job.title}" in ${res.job.city} at ₹${res.job.dailyPay}/day!`);
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleHireApplicant(appId) {
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await apiFetch(`/api/applications/${appId}/hire`, { method: "PATCH" });
      setStatusMsg(
        `Worker hired! Share 4-digit Shift Check-In PIN ${res.application.checkInPin} at the worksite gate.`
      );
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 pb-36 lg:pb-10 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-on-surface">{t.jobs.employerTitle}</h1>
          <p className="text-xs text-on-surface-variant">
            Pin exact AP/TS worksites with upfront daily pay, work details, and required qualifications.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDictateJob}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0 ${
            listening ? "bg-primary text-on-primary" : "bg-secondary text-on-secondary"
          }`}
        >
          <Mic className="w-4 h-4" />
          {listening ? "Listening..." : t.jobs.dictateJob}
        </button>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-primary-fixed border border-primary/25 text-xs sm:text-sm font-bold text-primary">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-error-container text-xs sm:text-sm font-bold text-on-error-container">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr_330px] gap-4 items-start">
        {/* Left: Interactive Pin Map (Desktop) / Tap-to-Pin City Box (Mobile) */}
        <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-secondary" />
              Pin Worksite Location
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-primary text-[11px] font-bold">
              {selectedState}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {["AP", "TS"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() =>
                  handleCitySelect(st === "AP" ? "Vijayawada" : "Hyderabad")
                }
                className={`py-1.5 rounded-xl text-xs font-bold border ${
                  selectedState === st
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-container-low text-on-surface-variant border-outline-variant"
                }`}
              >
                {st === "AP" ? "Andhra Pradesh" : "Telangana"}
              </button>
            ))}
          </div>

          <select
            value={city}
            onChange={(e) => handleCitySelect(e.target.value)}
            className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-sm font-bold text-on-surface"
          >
            {Object.keys(AP_TS_CITY_COORDS).map((c) => (
              <option key={c} value={c}>
                {c} ({AP_TS_CITY_COORDS[c].state})
              </option>
            ))}
          </select>

          <div className="h-[240px] sm:h-[280px] lg:h-[300px]">
            <WorksiteMap
              jobs={myJobs}
              pinMode={true}
              pinnedCoords={coords}
              center={[coords.lat, coords.lng]}
              zoom={11}
              onPinLocation={(pt) => setCoords((prev) => ({ ...prev, ...pt }))}
            />
          </div>

          <div className="bg-surface-container-low border border-dashed border-primary/50 rounded-xl p-3 text-center">
            <p className="text-xs font-bold text-on-surface">
              Pinned Coordinates: {coords.lat}° N, {coords.lng}° E
            </p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              Tap anywhere on the map or select an AP/TS hub above
            </p>
          </div>
        </div>

        {/* Center: 4 Required Job Details Form */}
        <form
          onSubmit={handleSubmitJob}
          className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-outline-variant/40 pb-2">
            <h2 className="text-base font-extrabold text-on-surface">4 Required Job Details</h2>
            <span className="text-[11px] font-semibold text-on-surface-variant">
              All 4 sections visible to workers
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-extrabold text-primary mb-1">
                JOB TITLE
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-primary mb-1">
                TRADE CATEGORY
              </label>
              <select
                value={trade}
                onChange={(e) => setTrade(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-sm font-semibold"
              >
                {["Centering", "Masonry", "Electrical", "Loading", "Plumbing"].map((tr) => (
                  <option key={tr} value={tr}>
                    {tr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-primary mb-1">
              1. WHERE THE WORK IS (SITE ADDRESS &amp; LANDMARK)
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-sm font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
            <div>
              <label className="block text-[11px] font-extrabold text-primary mb-1">
                2. WHAT THE WORK IS &amp; TIMINGS
              </label>
              <input
                type="text"
                required
                value={workDetails}
                onChange={(e) => setWorkDetails(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-primary mb-1">WORKERS</label>
              <input
                type="number"
                min={1}
                max={100}
                value={workersNeeded}
                onChange={(e) => setWorkersNeeded(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-extrabold text-secondary mb-1">
                3. DAILY PAY (₹ / DAY)
              </label>
              <input
                type="number"
                min={300}
                required
                value={dailyPay}
                onChange={(e) => setDailyPay(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-sm font-extrabold text-secondary"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-secondary mb-1">
                PAYOUT SCHEDULE
              </label>
              <input
                type="text"
                required
                value={payoutSchedule}
                onChange={(e) => setPayoutSchedule(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-sm font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-primary mb-1">
              4. QUALIFICATIONS &amp; TOOLS REQUIRED
            </label>
            <input
              type="text"
              required
              value={qualifications}
              onChange={(e) => setQualifications(e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-sm font-semibold"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-bold text-sm inline-flex items-center justify-center gap-2 transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{submitting ? "Posting..." : t.jobs.postJobBtn}</span>
          </button>
        </form>

        {/* Right: Active Pins + Incoming Applicants (Hire -> Shift PIN) */}
        <div className="space-y-4">
          <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-on-surface">Active Posted Pins</h2>
              <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-primary text-[11px] font-bold">
                {myJobs.length} Live
              </span>
            </div>
            {myJobs.map((j) => (
              <div
                key={j.id}
                className="p-2.5 rounded-xl bg-surface-container-low flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-on-surface truncate">{j.title}</p>
                  <p className="text-[11px] text-on-surface-variant truncate">
                    {j.city} · {j.openings} openings
                  </p>
                </div>
                <span className="font-extrabold text-primary shrink-0">₹{j.dailyPay}/day</span>
              </div>
            ))}
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-primary" />
                {t.jobs.incomingApplicants}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-[11px] font-bold">
                {myApps.length}
              </span>
            </div>

            {myApps.length === 0 && (
              <p className="text-xs text-on-surface-variant">No applicants on your sites yet.</p>
            )}

            {myApps.map((app) => (
              <div
                key={app.id}
                className="rounded-xl border border-outline-variant/70 bg-surface-container-low p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-on-surface">{app.workerName}</p>
                    <p className="text-[11px] text-on-surface-variant">
                      {app.jobTitle} · ★ {app.workerReliability}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {app.channel === "IVR Keypad" && (
                      <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-primary text-[10px] font-bold">
                        Via IVR
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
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
                  <div className="flex items-center justify-between text-[11px] font-bold text-primary bg-surface-container-lowest rounded-lg px-2.5 py-1.5">
                    <span>Gate Shift PIN: {app.checkInPin}</span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {app.checkedInShifts?.length || 0} Check-Ins
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleHireApplicant(app.id)}
                    className="w-full py-2 rounded-lg bg-primary hover:bg-primary-container text-on-primary text-xs font-bold"
                  >
                    {t.jobs.hireBtn}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
