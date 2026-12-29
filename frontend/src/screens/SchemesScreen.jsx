import React, { useState } from "react";
import { Bookmark, CheckCircle2, Mic, Search, ShieldCheck, Volume2 } from "lucide-react";
import { useT } from "../i18n/translations.js";
import { apiFetch } from "../utils/api.js";
import { speakText, startVoiceCapture } from "../utils/speech.js";

export function SchemesScreen({ user, language, schemes, onDataChanged }) {
  const t = useT(language);
  const [stateFilter, setStateFilter] = useState("BOTH");
  const [query, setQuery] = useState("");
  const [listening, setListening] = useState(false);

  const savedIds = user.savedSchemes || [];

  const filtered = schemes.filter((s) => {
    if (stateFilter !== "BOTH" && s.stateScope !== "BOTH" && s.stateScope !== stateFilter) {
      return false;
    }
    if (query.trim()) {
      const needle = query.toLowerCase();
      const hay = [
        s.category,
        s.benefitBadge,
        s.title.en,
        s.title.te,
        s.title.tenglish,
        s.whoQualifies.en,
        s.whoQualifies.te,
        s.applySteps.en,
        s.applySteps.te,
        s.voiceScript?.te,
        ...(s.docs || [])
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  function handleVoiceSearch() {
    setListening(true);
    startVoiceCapture({
      language,
      onStatusChange: (s) => s === "idle" && setListening(false),
      onResult: (transcript) => setQuery(transcript),
      onError: () => setListening(false)
    });
  }

  async function handleToggleSave(schemeId) {
    try {
      await apiFetch(`/api/schemes/${schemeId}/save`, {
        method: "POST",
        body: { userId: user.id }
      });
      await onDataChanged();
    } catch {}
  }

  function localizedField(obj) {
    if (!obj) return "";
    return obj[language] || obj.en;
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 pb-36 lg:pb-10 space-y-4">
      <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-on-surface">{t.schemes.title}</h1>
            <p className="text-xs text-on-surface-variant">{t.schemes.subtitle}</p>
          </div>
          <div className="flex gap-2 flex-1 md:max-w-md">
            <div className="flex items-center flex-1 bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2">
              <Search className="w-4 h-4 text-on-surface-variant mr-2 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.schemes.searchPlaceholder}
                className="w-full bg-transparent text-xs sm:text-sm outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleVoiceSearch}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                listening
                  ? "bg-primary text-on-primary"
                  : "bg-secondary-container text-on-secondary-container"
              }`}
            >
              <Mic className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "BOTH", label: "AP & TS" },
            { id: "AP", label: "Andhra Pradesh" },
            { id: "TS", label: "Telangana" }
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStateFilter(st.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border ${
                stateFilter === st.id
                  ? "bg-primary text-on-primary border-primary"
                  : "bg-surface-container-low text-on-surface-variant border-outline-variant"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((s) => {
          const isSaved = savedIds.includes(s.id);
          return (
            <div
              key={s.id}
              className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-5 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-extrabold text-secondary tracking-wider">
                      {s.category} · {s.stateLabel}
                    </span>
                    <h2 className="text-base font-extrabold text-on-surface mt-0.5">
                      {localizedField(s.title)}
                    </h2>
                    <p className="text-xs text-on-surface-variant">{localizedField(s.subtitle)}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-primary-fixed text-primary text-xs font-extrabold shrink-0">
                    {s.benefitBadge}
                  </span>
                </div>

                <div className="bg-surface-container-low rounded-xl p-3 space-y-2 text-xs">
                  <p>
                    <strong className="text-primary">{t.schemes.whoQualifies}:</strong>{" "}
                    {localizedField(s.whoQualifies)}
                  </p>
                  <p>
                    <strong className="text-primary">{t.schemes.howToApply}:</strong>{" "}
                    {localizedField(s.applySteps)}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-bold text-on-surface-variant mb-1.5">
                    {t.schemes.docsLabel}:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(s.docs || []).map((doc) => (
                      <span
                        key={doc}
                        className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3 text-primary" />
                        {doc}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const text = s.voiceScript?.[language] || s.voiceScriptTe;
                    const spoken =
                      language === "tenglish"
                        ? s.voiceScript?.te || s.voiceScriptTe
                        : text;
                    speakText(text, language, { spokenText: spoken });
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-secondary-container hover:opacity-90 text-on-secondary-container text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4" />
                  {t.schemes.explainVoice}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleSave(s.id)}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 ${
                    isSaved
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container-lowest text-on-surface border-outline-variant"
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {isSaved ? "Saved" : "Save"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-center text-xs text-on-surface-variant flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-4 h-4 text-primary" />
        Independent verified information — apply directly at any AP/TS MeeSeva, Grama Sachivalayam, or CSC center.
      </p>
    </div>
  );
}
