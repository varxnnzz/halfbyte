import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Mic,
  PhoneCall,
  Send,
  ShieldAlert,
  ShieldCheck,
  Volume2
} from "lucide-react";
import { useT } from "../i18n/translations.js";
import { apiFetch } from "../utils/api.js";
import { speakText, startVoiceCapture } from "../utils/speech.js";

const WORKER_CATEGORIES = [
  "Unpaid Wages",
  "Unsafe Worksite",
  "Wage Cut",
  "Workplace Accident",
  "Harassment",
  "General Grievance"
];

const EMPLOYER_CATEGORIES = [
  "Confirmed No-Show",
  "Walked Off Mid-Shift",
  "Wage Advance Not Worked",
  "Tool/Material Damage",
  "Safety Gear Refusal"
];

function badgeTone(badge) {
  switch (badge) {
    case "HIGH_CONFIDENCE":
      return "bg-primary-fixed text-primary border-primary/25";
    case "FLAGGED_UNVERIFIED":
      return "bg-error-container text-on-error-container border-error/25";
    default:
      return "bg-secondary-container text-on-secondary-container border-secondary/25";
  }
}

export function ComplaintsScreen({
  user,
  language,
  complaints,
  applications,
  usersList,
  onDataChanged
}) {
  const t = useT(language);
  const isEmployer = user.role === "employer";
  const categories = isEmployer ? EMPLOYER_CATEGORIES : WORKER_CATEGORIES;

  // Eligible Hired Contracts linking user <-> counterparty (Layer 1 Hire-Link Gate)
  const eligibleContracts = useMemo(() => {
    return applications.filter((a) =>
      isEmployer
        ? a.employerId === user.id && (a.status === "HIRED" || a.status === "COMPLETED")
        : a.workerId === user.id && (a.status === "HIRED" || a.status === "COMPLETED")
    );
  }, [applications, isEmployer, user.id]);

  const counterparties = useMemo(() => {
    return usersList.filter((u) => u.role !== user.role);
  }, [usersList, user.role]);

  const [category, setCategory] = useState(categories[0]);
  const [selectedContractId, setSelectedContractId] = useState(eligibleContracts[0]?.id || "");
  const [walkInTargetId, setWalkInTargetId] = useState(counterparties[0]?.id || "");
  const [location, setLocation] = useState(
    eligibleContracts[0]?.jobLocation || `${user.city || "Hyderabad"}, ${user.state || "TS"}`
  );
  const [amountOwed, setAmountOwed] = useState(isEmployer ? "0" : "1350");
  const [proofRef, setProofRef] = useState("");
  const [description, setDescription] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [staffTriageMode, setStaffTriageMode] = useState(false);
  const [directionFilter, setDirectionFilter] = useState("ALL");
  const [replyOpenId, setReplyOpenId] = useState(null);
  const [replyStatement, setReplyStatement] = useState("");
  const [replyProofRef, setReplyProofRef] = useState("");
  const [listening, setListening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setCategory(categories[0]);
    setSelectedContractId(eligibleContracts[0]?.id || "");
    setWalkInTargetId(counterparties[0]?.id || "");
    setAmountOwed(isEmployer ? "0" : "1350");
    setLocation(eligibleContracts[0]?.jobLocation || `${user.city || "Hyderabad"}, ${user.state || "TS"}`);
  }, [user.id]);

  useEffect(() => {
    if (!selectedContractId && eligibleContracts[0]?.id) {
      setSelectedContractId(eligibleContracts[0].id);
    }
    if (!walkInTargetId && counterparties[0]?.id) {
      setWalkInTargetId(counterparties[0].id);
    }
  }, [eligibleContracts, counterparties, selectedContractId, walkInTargetId]);

  const isSafetyCategory = category === "Unsafe Worksite" || category === "Workplace Accident";
  const chosenContract = eligibleContracts.find((c) => c.id === selectedContractId) || null;
  const resolvedAgainstId = chosenContract
    ? isEmployer
      ? chosenContract.workerId
      : chosenContract.employerId
    : walkInTargetId;

  function handleVoiceRecord() {
    setErrorMsg("");
    setListening(true);
    startVoiceCapture({
      language,
      onStatusChange: (s) => s === "idle" && setListening(false),
      onResult: async (transcript) => {
        setDescription(transcript);
        try {
          const res = await apiFetch("/api/voice/agent", {
            method: "POST",
            body: {
              utterance: transcript,
              language,
              role: user.role,
              userId: user.id,
              autoExecute: false
            }
          });
          if (res.slots?.category && categories.includes(res.slots.category)) {
            setCategory(res.slots.category);
          }
          if (res.slots?.urgent) setUrgent(true);
          if (res.slots?.amountOwed && !isEmployer) {
            setAmountOwed(String(res.slots.amountOwed));
          }
          speakText(res.reply, language, { spokenText: res.spokenText });
        } catch {
          if (/unsafe|scaffold|accident|108|భద్రత/i.test(transcript)) {
            setCategory("Unsafe Worksite");
            setUrgent(true);
          }
        }
      },
      onError: (msg) => {
        setListening(false);
        setErrorMsg(msg);
      }
    });
  }

  async function handleSubmitComplaint(e) {
    e.preventDefault();
    setErrorMsg("");
    setFeedbackMsg("");
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/complaints", {
        method: "POST",
        body: {
          filedByUserId: user.id,
          againstUserId: resolvedAgainstId,
          linkedApplicationId: chosenContract?.id || null,
          category,
          urgent: urgent || isSafetyCategory,
          amountOwed: Number(amountOwed) || 0,
          channel: "Web Form",
          description,
          location,
          proofRef
        }
      });
      setDescription("");
      setProofRef("");
      setFeedbackMsg(
        `Ticket ${res.complaint.id} logged (${res.complaint.legitimacy.badge}). Notice: zero instant score penalty until Helpdesk verification.`
      );
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitCounterReply(complaintId) {
    setErrorMsg("");
    setFeedbackMsg("");
    try {
      const c = complaints.find((item) => item.id === complaintId);
      await apiFetch(`/api/complaints/${complaintId}/reply`, {
        method: "POST",
        body: {
          respondentUserId: c?.againstUserId || user.id,
          statement: replyStatement,
          proofRef: replyProofRef
        }
      });
      setReplyOpenId(null);
      setReplyStatement("");
      setReplyProofRef("");
      setFeedbackMsg(
        `Counter-proof attached to ${complaintId}. Legitimacy status updated for Helpdesk review.`
      );
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleTriage(complaintId, action) {
    setErrorMsg("");
    setFeedbackMsg("");
    try {
      const res = await apiFetch(`/api/complaints/${complaintId}/triage`, {
        method: "PATCH",
        body: { action }
      });
      setFeedbackMsg(
        `Staff triage applied to ${complaintId}: status -> ${res.complaint.status}. Trust scores updated accordingly.`
      );
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  const visibleComplaints = complaints.filter((c) => {
    if (directionFilter !== "ALL" && c.direction !== directionFilter) return false;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 pb-36 lg:pb-10 space-y-4">
      {/* Top 108 Medical Emergency Strip */}
      <div className="bg-error-container border border-error/30 rounded-2xl p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <span className="w-9 h-9 rounded-full bg-error text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </span>
          <div>
            <p className="text-sm font-extrabold text-on-error-container">
              {t.complaints.emergencyBanner}
            </p>
            <p className="text-xs text-on-error-container/90">{t.complaints.emergencySub}</p>
          </div>
        </div>
        <a
          href="tel:108"
          onClick={() =>
            speakText(
              language === "en"
                ? "For medical emergencies on site, call 108 ambulance immediately."
                : "అత్యవసర వైద్య సహాయం కోసం వెంటనే 108 కు కాల్ చేయండి.",
              language
            )
          }
          className="px-4 py-2 rounded-full bg-error text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 hover:opacity-90"
        >
          <PhoneCall className="w-3.5 h-3.5" />
          {t.complaints.call108}
        </a>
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

      <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-4 items-start">
        {/* Left: Mutual Two-Way Legitimate Complaint Form */}
        <form
          onSubmit={handleSubmitComplaint}
          className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-on-surface">
                {isEmployer ? t.complaints.formTitleEmployer : t.complaints.formTitleWorker}
              </h1>
              <p className="text-xs text-on-surface-variant">
                Protected by our 4-Layer Mutual Legitimacy Gate (Hire Link + Shift PINs + Right-to-Reply).
              </p>
            </div>
            <button
              type="button"
              onClick={handleVoiceRecord}
              className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                listening ? "bg-primary text-on-primary" : "bg-secondary text-on-secondary"
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              {listening ? "Listening..." : t.complaints.recordVoice}
            </button>
          </div>

          {/* Issue Category Chips */}
          <div>
            <label className="block text-[11px] font-extrabold text-on-surface-variant mb-1.5">
              1. SELECT ISSUE CATEGORY
            </label>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    if (cat === "Unsafe Worksite" || cat === "Workplace Accident") {
                      setUrgent(true);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                    category === cat
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-container-low text-on-surface border-outline-variant"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Layer 1 Verified Hire-Link Selector */}
          <div>
            <label className="block text-[11px] font-extrabold text-primary mb-1">
              2. VERIFIED HIRE CONTRACT &amp; ATTENDANCE PROOF
            </label>
            {eligibleContracts.length > 0 ? (
              <select
                value={selectedContractId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedContractId(id);
                  const found = eligibleContracts.find((c) => c.id === id);
                  if (found?.jobLocation) setLocation(found.jobLocation);
                }}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-xs font-bold text-on-surface"
              >
                {eligibleContracts.map((app) => (
                  <option key={app.id} value={app.id}>
                    {isEmployer ? app.workerName : app.employerName} · {app.jobTitle} (
                    {app.checkedInShifts?.length || 0} Shift Check-Ins)
                  </option>
                ))}
                {!isEmployer && isSafetyCategory && (
                  <option value="">Walk-In Safety Hazard (No Contract Lock)</option>
                )}
              </select>
            ) : (
              <div className="space-y-2">
                <div className="p-2.5 rounded-xl bg-secondary-container/60 text-[11px] font-bold text-on-secondary-container">
                  No hired contracts yet. Wage/no-show complaints require a Hired job link; only Urgent Safety / 108 hazards can be logged without one.
                </div>
                <select
                  value={walkInTargetId}
                  onChange={(e) => setWalkInTargetId(e.target.value)}
                  className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-xs font-bold"
                >
                  {counterparties.map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      {cp.name} ({cp.city})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                AP / TS Worksite Landmark
              </label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                {isEmployer ? "Proof Ref / Gate Note" : "Disputed Amount (₹) / Proof"}
              </label>
              <input
                type={isEmployer ? "text" : "number"}
                value={isEmployer ? proofRef : amountOwed}
                onChange={(e) =>
                  isEmployer ? setProofRef(e.target.value) : setAmountOwed(e.target.value)
                }
                placeholder={isEmployer ? "PIN / Photo Ref" : "1350"}
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-xs font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
              3. Describe What Happened (Telugu, English, or Tenglish)
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isEmployer
                  ? "e.g., Worker confirmed 8 AM shift but failed to check in on site..."
                  : "e.g., Nenu 3 rojulu pani chesanu, balance ₹1,350 ivvaledu..."
              }
              className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2 text-xs font-medium"
            />
          </div>

          <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/60 cursor-pointer">
            <span className="text-xs font-bold text-on-surface">{t.complaints.markUrgent}</span>
            <input
              type="checkbox"
              checked={urgent || isSafetyCategory}
              onChange={(e) => setUrgent(e.target.checked)}
              className="w-4 h-4 accent-error"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-bold text-sm inline-flex items-center justify-center gap-2 transition"
          >
            <Send className="w-4 h-4" />
            {submitting ? "Submitting..." : t.complaints.submitComplaint}
          </button>
        </form>

        {/* Right: Active Two-Way Complaints + Counter-Proof + Helpdesk Staff Triage */}
        <div className="space-y-3">
          <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-on-surface">
                {t.complaints.trackerTitle} ({visibleComplaints.length})
              </h2>
              <p className="text-[11px] text-on-surface-variant">{t.complaints.staffHint}</p>
            </div>
            <button
              type="button"
              onClick={() => setStaffTriageMode((v) => !v)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 shrink-0 transition ${
                staffTriageMode
                  ? "bg-primary text-on-primary border-primary"
                  : "bg-surface-container-low text-on-surface border-outline-variant"
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              {t.complaints.staffToggle}: {staffTriageMode ? "ON" : "OFF"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "ALL", label: "All Two-Way Cases" },
              { id: "WORKER_TO_EMPLOYER", label: "Worker -> Employer" },
              { id: "EMPLOYER_TO_WORKER", label: "Employer -> Worker" }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDirectionFilter(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                  directionFilter === tab.id
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-container-lowest text-on-surface-variant border-outline-variant"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {visibleComplaints.map((c) => (
            <div
              key={c.id}
              className="bg-surface-container-lowest border border-outline-variant/80 rounded-2xl p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-extrabold text-on-surface-variant">#{c.id}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      c.direction === "EMPLOYER_TO_WORKER"
                        ? "bg-secondary-container text-on-secondary-container"
                        : "bg-primary-fixed text-primary"
                    }`}
                  >
                    {c.direction === "EMPLOYER_TO_WORKER"
                      ? "Employer -> Worker"
                      : "Worker -> Employer"}
                  </span>
                  {c.urgent && (
                    <span className="px-2 py-0.5 rounded-full bg-error text-white text-[10px] font-extrabold">
                      URGENT
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-[10px] font-bold">
                    {c.channel}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      c.status === "Resolved"
                        ? "bg-primary text-on-primary"
                        : c.status === "Dismissed"
                        ? "bg-error-container text-on-error-container"
                        : "bg-secondary-container text-on-secondary-container"
                    }`}
                  >
                    {c.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const catTeMap = {
                        "Unpaid Wages": "రాని జీతం",
                        "Unsafe Worksite": "ప్రమాదకరమైన పని ప్రదేశం",
                        "Wage Cut": "జీతం కోత",
                        "Workplace Accident": "పనిలో ప్రమాదం",
                        "Confirmed No-Show": "పనికి రాకపోవడం"
                      };
                      const statusTeMap = {
                        Open: "ఓపెన్ లో ఉంది",
                        "Under Review": "పరిశీలనలో ఉంది",
                        Resolved: "పరిష్కారమైంది",
                        Dismissed: "తిరస్కరించబడింది"
                      };
                      const displaySpeech =
                        language === "te"
                          ? `ఫిర్యాదు నంబర్ ${c.id}. ${catTeMap[c.category] || c.category}. స్థితి ${statusTeMap[c.status] || c.status}. ${c.amountOwed > 0 ? `బకాయి ${c.amountOwed} రూపాయలు.` : ""}`
                          : language === "tenglish"
                          ? `Complaint ${c.id}. ${c.category}. Status ${c.status}. ${c.description}`
                          : `${c.category} complaint ${c.id}. Status ${c.status}. ${c.description}`;
                      const spokenText =
                        language === "tenglish"
                          ? `కంప్లైంట్ ${c.id}. ${catTeMap[c.category] || c.category}. స్టేటస్ ${statusTeMap[c.status] || c.status}.`
                          : displaySpeech;
                      speakText(displaySpeech, language, { spokenText });
                    }}
                    className="w-7 h-7 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center"
                    aria-label="Read complaint aloud"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-extrabold text-on-surface">
                  {c.category}
                  {c.amountOwed > 0 ? ` · ₹${c.amountOwed}` : ""} — {c.againstName}
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Filed by <strong>{c.filedByName}</strong> · {c.location}
                </p>
                <p className="text-xs text-on-surface mt-1.5">{c.description}</p>
              </div>

              {/* Automated Legitimacy Confidence Banner */}
              <div
                className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${badgeTone(
                  c.legitimacy?.badge
                )}`}
              >
                <div className="flex items-center justify-between gap-2 font-extrabold">
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    {c.legitimacy?.label}
                  </span>
                  {c.legitimacy?.scoreImpactHeld && (
                    <span className="underline">Trust Score Protected Pending Review</span>
                  )}
                </div>
                <p className="opacity-90">
                  <strong>Evidence:</strong> {c.proofType}
                </p>
              </div>

              {c.coordinatorNote && (
                <p className="text-[11px] bg-surface-container-low rounded-lg px-3 py-2 text-on-surface-variant">
                  <strong>Helpdesk Note:</strong> {c.coordinatorNote}
                </p>
              )}

              {c.counterReply && (
                <div className="text-[11px] bg-primary-fixed/50 border border-primary/20 rounded-lg px-3 py-2 text-on-surface">
                  <strong>Counter-Reply ({c.counterReply.respondentName}):</strong>{" "}
                  {c.counterReply.statement}
                  {c.counterReply.proofRef ? ` [Ref: ${c.counterReply.proofRef}]` : ""}
                </div>
              )}

              {/* Counter-Party Right-to-Reply & Staff Triage Controls */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!c.triageOutcome && (
                  <button
                    type="button"
                    onClick={() => setReplyOpenId(replyOpenId === c.id ? null : c.id)}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-bold text-on-surface hover:bg-surface-container"
                  >
                    {c.counterReply ? "Update Counter-Proof" : "Respond / Submit UPI UTR or Proof"}
                  </button>
                )}

                {staffTriageMode && !c.triageOutcome && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleTriage(c.id, "under_review")}
                      className="px-3 py-1.5 rounded-lg bg-secondary-container text-on-secondary-container text-xs font-bold"
                    >
                      Mark Under Review
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriage(c.id, "resolve_upheld")}
                      className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-bold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verify &amp; Uphold
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriage(c.id, "dismiss_false")}
                      className="px-3 py-1.5 rounded-lg bg-error text-white text-xs font-bold"
                    >
                      Dismiss False Claim
                    </button>
                  </>
                )}
              </div>

              {replyOpenId === c.id && (
                <div className="bg-surface-container-low rounded-xl p-3 space-y-2 border border-outline-variant/60">
                  <input
                    type="text"
                    value={replyStatement}
                    onChange={(e) => setReplyStatement(e.target.value)}
                    placeholder="Counter-statement (e.g., Paid ₹1,350 via PhonePe UPI, or worker had transport emergency)"
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-1.5 text-xs"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyProofRef}
                      onChange={(e) => setReplyProofRef(e.target.value)}
                      placeholder="UPI UTR / Receipt Ref (min 8 chars, e.g., UTR40982371)"
                      className="flex-1 bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleSubmitCounterReply(c.id)}
                      className="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-bold"
                    >
                      Submit Proof
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
