import React, { useEffect, useState } from "react";
import { Building2, CheckCircle2, Mic, ShieldCheck, Star, UserCheck, Volume2 } from "lucide-react";
import { useT } from "../i18n/translations.js";
import { apiFetch } from "../utils/api.js";
import { extractSpokenDigitsClient, speakText, startVoiceCapture } from "../utils/speech.js";

export function ProfilesScreen({ user, language, usersList, onDataChanged }) {
  const t = useT(language);
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(user.name || "");
  const [cityInput, setCityInput] = useState(user.city || "");
  const [wageInput, setWageInput] = useState(String(user.expectedDailyWage || 1100));
  const [listening, setListening] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    setNameInput(user.name || "");
    setCityInput(user.city || "");
    setWageInput(String(user.expectedDailyWage || 1100));
    setEditing(false);
  }, [user.id, user.name, user.city, user.expectedDailyWage]);

  const workers = usersList.filter((u) => u.role === "worker");
  const employers = usersList.filter((u) => u.role === "employer");

  const featuredWorker = user.role === "worker" ? user : workers[0];
  const featuredEmployer = user.role === "employer" ? user : employers[0];

  function handleVoiceEdit() {
    setListening(true);
    startVoiceCapture({
      language,
      onStatusChange: (s) => s === "idle" && setListening(false),
      onResult: async (transcript) => {
        const digits = extractSpokenDigitsClient(transcript);
        const wageMatch = transcript.match(/\b(\d{3,4})\b/) || (digits.length >= 3 && digits.length <= 4 ? [digits, digits] : null);
        if (wageMatch && user.role === "worker") {
          setWageInput(wageMatch[1]);
        }
        setCityInput((prev) =>
          /vijayawada|విజయవాడ/i.test(transcript)
            ? "Vijayawada"
            : /hyderabad|హైదరాబాద్/i.test(transcript)
            ? "Hyderabad"
            : /vizag|visakhapatnam|విశాఖ/i.test(transcript)
            ? "Visakhapatnam"
            : /warangal|వరంగల్/i.test(transcript)
            ? "Warangal"
            : prev
        );
        setEditing(true);
        setMsg(`Voice captured: "${transcript}". Review & save below.`);
      },
      onError: (err) => {
        setListening(false);
        setMsg(err);
      }
    });
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    try {
      await apiFetch(`/api/profiles/${user.id}`, {
        method: "PATCH",
        body: {
          name: nameInput,
          city: cityInput,
          expectedDailyWage: Number(wageInput)
        }
      });
      setEditing(false);
      setMsg("Profile updated live!");
      await onDataChanged();
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 pb-36 lg:pb-10 space-y-4">
      <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-on-surface">{t.profiles.title}</h1>
          <p className="text-xs text-on-surface-variant">{t.profiles.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleVoiceEdit}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 shrink-0 ${
            listening ? "bg-primary text-on-primary" : "bg-secondary text-on-secondary"
          }`}
        >
          <Mic className="w-4 h-4" />
          {t.profiles.speakEdit}
        </button>
      </div>

      {msg && (
        <div className="px-4 py-2.5 rounded-xl bg-primary-fixed border border-primary/25 text-xs font-bold text-primary">
          {msg}
        </div>
      )}

      {editing && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-surface-container-lowest border border-primary/40 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-bold mb-1">Display Name</label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1">AP / TS City</label>
            <input
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-xs font-bold"
            />
          </div>
          {user.role === "worker" && (
            <div>
              <label className="block text-[11px] font-bold mb-1">Expected Pay (₹/day)</label>
              <input
                type="number"
                value={wageInput}
                onChange={(e) => setWageInput(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-xs font-bold"
              />
            </div>
          )}
          <button
            type="submit"
            className="py-2 px-4 rounded-xl bg-primary text-on-primary text-xs font-bold"
          >
            Save Profile
          </button>
        </form>
      )}

      {/* Side-by-Side Personalized Worker & Employer Accountability Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {featuredWorker && (
          <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-primary text-on-primary flex items-center justify-center shrink-0">
                  <UserCheck className="w-6 h-6" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-on-surface">{featuredWorker.name}</h2>
                    <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-primary text-[10px] font-bold">
                      Verified Worker
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    {featuredWorker.city}, {featuredWorker.state} · Mobile: +91 {featuredWorker.phone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const text =
                    language === "te"
                      ? `కార్మికుడు ${featuredWorker.name}, ${featuredWorker.city}. రోజువారీ కూలి ${featuredWorker.expectedDailyWage} రూపాయలు. హాజరు శాతం ${featuredWorker.attendanceRate} శాతం.`
                      : language === "tenglish"
                      ? `${featuredWorker.name}, ${featuredWorker.city}. Daily wage ₹${featuredWorker.expectedDailyWage}. Attendance ${featuredWorker.attendanceRate}%.`
                      : `${featuredWorker.name}, ${featuredWorker.city}. Expected wage rupees ${featuredWorker.expectedDailyWage} per day. Attendance ${featuredWorker.attendanceRate} percent.`;
                  const spoken =
                    language === "tenglish"
                      ? `${featuredWorker.name}, రోజు కూలి ${featuredWorker.expectedDailyWage} రూపాయలు. అటెండెన్స్ ${featuredWorker.attendanceRate} శాతం.`
                      : text;
                  speakText(text, language, { spokenText: spoken });
                }}
                className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center"
                aria-label="Read worker profile aloud"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-surface-container-low rounded-xl p-3">
                <p className="text-[11px] font-semibold text-on-surface-variant">Expected Wage</p>
                <p className="text-base font-extrabold text-primary mt-0.5">
                  ₹{featuredWorker.expectedDailyWage}/d
                </p>
              </div>
              <div className="bg-surface-container-low rounded-xl p-3">
                <p className="text-[11px] font-semibold text-on-surface-variant">Reliability</p>
                <p className="text-base font-extrabold text-on-surface mt-0.5 flex items-center gap-1">
                  {featuredWorker.reliabilityScore}
                  <Star className="w-3.5 h-3.5 fill-secondary text-secondary" />
                </p>
              </div>
              <div className="bg-surface-container-low rounded-xl p-3">
                <p className="text-[11px] font-semibold text-on-surface-variant">Attendance</p>
                <p className="text-base font-extrabold text-primary mt-0.5">
                  {featuredWorker.attendanceRate}%
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-on-surface mb-1.5">Verified Skills &amp; Gear</p>
              <div className="flex flex-wrap gap-1.5">
                {(featuredWorker.trades || []).map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-full bg-primary-fixed text-primary text-xs font-bold inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between text-xs">
              <span className="font-semibold text-on-surface-variant">
                Completed Jobs: <strong className="text-on-surface">{featuredWorker.completedJobsCount}</strong>
              </span>
              <span className="font-bold text-primary">
                False Claims: {featuredWorker.falseClaimsCount || 0}
              </span>
            </div>

            {user.role === "worker" && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="text-xs font-bold text-primary underline"
              >
                {editing ? "Close Edit Form" : "Edit My Details"}
              </button>
            )}
          </div>
        )}

        {featuredEmployer && (
          <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-secondary text-on-secondary flex items-center justify-center shrink-0">
                  <Building2 className="w-6 h-6" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-on-surface">{featuredEmployer.name}</h2>
                    <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-[10px] font-bold">
                      Verified Employer
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Supervisor: {featuredEmployer.supervisorName} · {featuredEmployer.city}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const text =
                      language === "te"
                        ? `${featuredEmployer.name}. సమయానికి జీతం చెల్లింపు స్కోరు ${featuredEmployer.onTimePayScore} శాతం. ${featuredEmployer.workersHiredCount} మంది కార్మికులను నియమించారు.`
                        : `${featuredEmployer.name}. On-time pay score ${featuredEmployer.onTimePayScore} percent. Hired ${featuredEmployer.workersHiredCount} workers across ${featuredEmployer.activeSitesCount} active sites.`;
                    speakText(text, language);
                  }}
                  className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center"
                  aria-label="Read employer trust profile aloud"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <span className="px-2.5 py-1 rounded-full bg-primary-fixed text-primary text-xs font-bold">
                  Live Trust Score
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-surface-container-low rounded-xl p-3">
                <p className="text-[11px] font-semibold text-on-surface-variant">On-Time Pay</p>
                <p className="text-lg font-extrabold text-primary mt-0.5">
                  {featuredEmployer.onTimePayScore}%
                </p>
              </div>
              <div className="bg-surface-container-low rounded-xl p-3">
                <p className="text-[11px] font-semibold text-on-surface-variant">Workers Hired</p>
                <p className="text-lg font-extrabold text-on-surface mt-0.5">
                  {featuredEmployer.workersHiredCount}
                </p>
              </div>
              <div className="bg-surface-container-low rounded-xl p-3">
                <p className="text-[11px] font-semibold text-on-surface-variant">Active Sites</p>
                <p className="text-lg font-extrabold text-secondary mt-0.5">
                  {featuredEmployer.activeSitesCount}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/60 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-on-surface">
                <ShieldCheck className="w-4 h-4 text-primary" />
                Complaint Resolution: {featuredEmployer.resolvedDisputesCount}/
                {featuredEmployer.totalDisputesCount} settled · False Claims:{" "}
                {featuredEmployer.falseClaimsCount || 0}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-bold">
                {featuredEmployer.onTimePayScore >= 90 ? "High Trust" : "Under Watch"}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Directory of All AP & TS Employers & Contractors Accountability */}
      <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4">
        <h3 className="text-sm font-extrabold text-on-surface mb-3">
          All AP &amp; TS Verified Employers &amp; Workers Trust Directory
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {usersList.map((u) => (
            <div
              key={u.id}
              className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/60 flex items-center justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-extrabold text-on-surface">{u.name}</p>
                <p className="text-on-surface-variant">
                  {u.role.toUpperCase()} · {u.city} ({u.state})
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-primary-fixed text-primary font-extrabold shrink-0">
                {u.role === "employer"
                  ? `${u.onTimePayScore}% Pay`
                  : `★ ${u.reliabilityScore}`}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
