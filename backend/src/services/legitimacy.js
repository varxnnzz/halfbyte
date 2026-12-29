export const SAFETY_CATEGORIES = new Set(["Unsafe Worksite", "Workplace Accident"]);

export const WORKER_COMPLAINT_CATEGORIES = [
  "Unpaid Wages",
  "Unsafe Worksite",
  "Wage Cut",
  "Workplace Accident",
  "Harassment",
  "General Grievance"
];

export const EMPLOYER_COMPLAINT_CATEGORIES = [
  "Confirmed No-Show",
  "Walked Off Mid-Shift",
  "Wage Advance Not Worked",
  "Tool/Material Damage",
  "Safety Gear Refusal"
];

/**
 * Resolves a verified Hired or Completed job application linking worker and employer.
 */
export function findLinkedApplication(db, workerId, employerId, linkedApplicationId = null) {
  const validStatuses = new Set(["HIRED", "COMPLETED"]);
  if (linkedApplicationId) {
    const exact = db.applications.find(
      (a) =>
        a.id === linkedApplicationId &&
        a.workerId === workerId &&
        a.employerId === employerId &&
        validStatuses.has(a.status)
    );
    if (exact) return exact;
  }
  return (
    db.applications.find(
      (a) =>
        a.workerId === workerId &&
        a.employerId === employerId &&
        validStatuses.has(a.status)
    ) || null
  );
}

/**
 * Enforces Layer 1 (Hire-Link Gate) for two-way Worker <-> Employer complaints.
 * Safety / 108 hazards filed by workers remain accessible even before a contract link.
 */
export function validateComplaintEligibility({
  db,
  filedByUser,
  againstUser,
  category,
  linkedApplicationId
}) {
  if (!filedByUser || !againstUser) {
    return { ok: false, status: 400, error: "Both complainant and target user must exist." };
  }
  if (filedByUser.role === againstUser.role) {
    return {
      ok: false,
      status: 400,
      error: "Two-way complaints must target an Employer (from Worker) or Worker (from Employer)."
    };
  }

  const direction =
    filedByUser.role === "worker" ? "WORKER_TO_EMPLOYER" : "EMPLOYER_TO_WORKER";
  const workerId = filedByUser.role === "worker" ? filedByUser.id : againstUser.id;
  const employerId = filedByUser.role === "employer" ? filedByUser.id : againstUser.id;

  const linkedApp = findLinkedApplication(db, workerId, employerId, linkedApplicationId);
  const isWalkInSafety = filedByUser.role === "worker" && SAFETY_CATEGORIES.has(category);

  if (!linkedApp && !isWalkInSafety) {
    return {
      ok: false,
      status: 400,
      error:
        "Verified Hire-Link required: wage, no-show, or conduct complaints can only be filed when a Hired/Completed job contract connects both accounts."
    };
  }

  return { ok: true, direction, linkedApp, isWalkInSafety: !linkedApp };
}

/**
 * Computes automated Legitimacy Confidence badge and evidentiary audit trail (Layers 2 & 3).
 */
export function computeLegitimacy({
  category,
  direction,
  linkedApp,
  proofRef,
  counterReply,
  triageOutcome = null
}) {
  const shiftsCount = linkedApp?.checkedInShifts?.length || 0;
  const reasons = [];

  if (!linkedApp) {
    reasons.push("Safety / 108 hazard bypasses contract lock for worker protection");
    if (proofRef) reasons.push(`Attached evidence ref: ${proofRef}`);
    if (counterReply?.statement) reasons.push("Employer counter-statement recorded");
    return {
      badge: "WALKIN_SAFETY_ALERT",
      label: "Walk-in Safety Alert (Pending Coordinator Verification)",
      reasons,
      scoreImpactHeld: !triageOutcome
    };
  }

  reasons.push(`Verified Hired job contract (${linkedApp.id})`);
  reasons.push(
    shiftsCount > 0
      ? `${shiftsCount} daily site shift check-in(s) logged via PIN`
      : "0 shift check-in logs recorded on this contract"
  );
  if (proofRef) reasons.push(`Complainant proof ref: ${proofRef}`);

  const hasCounterUtr =
    Boolean(counterReply?.proofRef && counterReply.proofRef.trim().length >= 8);
  const isNoShowConflict =
    direction === "EMPLOYER_TO_WORKER" &&
    category === "Confirmed No-Show" &&
    shiftsCount > 0;
  const isWageWithZeroShifts =
    direction === "WORKER_TO_EMPLOYER" &&
    (category === "Unpaid Wages" || category === "Wage Cut") &&
    shiftsCount === 0;

  if (isNoShowConflict) {
    reasons.push("Conflict: worker logged site check-in timestamps for this contract");
    return {
      badge: "FLAGGED_UNVERIFIED",
      label: "Flagged Conflict (Shift Check-Ins Found)",
      reasons,
      scoreImpactHeld: !triageOutcome
    };
  }

  if (hasCounterUtr || counterReply?.statement || isWageWithZeroShifts) {
    if (counterReply?.statement) {
      reasons.push(
        hasCounterUtr
          ? `Counter-proof submitted (${counterReply.proofRef.trim()})`
          : "Counter-party reply submitted — awaiting staff verification"
      );
    } else {
      reasons.push("Requires Helpdesk check because zero PIN check-ins exist yet");
    }
    return {
      badge: "NEEDS_COUNTER_PROOF",
      label: hasCounterUtr
        ? "Counter-Proof Attached — Staff Audit"
        : "Needs Counter-Proof / Staff Verification",
      reasons,
      scoreImpactHeld: !triageOutcome
    };
  }

  const label =
    direction === "WORKER_TO_EMPLOYER"
      ? `High Confidence (Hired Link + ${shiftsCount} Shift Check-In${shiftsCount === 1 ? "" : "s"})`
      : `High Confidence (Hired Link + ${shiftsCount === 0 ? "0 Check-In Proof" : "Shift Log"})`;

  reasons.push("Zero instant Trust Score penalty prior to Helpdesk triage");
  return {
    badge: "HIGH_CONFIDENCE",
    label,
    reasons,
    scoreImpactHeld: !triageOutcome
  };
}

/**
 * Layer 4: Only Helpdesk Staff triage commits final Trust Score adjustments.
 */
export function applyTriageDecision({ db, complaint, action, coordinatorNote }) {
  if (complaint.triageOutcome) {
    return { ok: false, status: 400, error: "Complaint has already been finalized in triage." };
  }

  const now = new Date().toISOString();
  complaint.updatedAt = now;
  if (coordinatorNote && coordinatorNote.trim()) {
    complaint.coordinatorNote = coordinatorNote.trim();
  }

  if (action === "under_review") {
    complaint.status = "Under Review";
    complaint.legitimacy = computeLegitimacy({
      category: complaint.category,
      direction: complaint.direction,
      linkedApp: findLinkedApplication(
        db,
        complaint.filedByRole === "worker" ? complaint.filedByUserId : complaint.againstUserId,
        complaint.filedByRole === "employer" ? complaint.filedByUserId : complaint.againstUserId,
        complaint.linkedApplicationId
      ),
      proofRef: complaint.proofRef,
      counterReply: complaint.counterReply,
      triageOutcome: null
    });
    return { ok: true, complaint };
  }

  const targetUser = db.users.find((u) => u.id === complaint.againstUserId);
  const filerUser = db.users.find((u) => u.id === complaint.filedByUserId);

  if (action === "resolve_upheld") {
    complaint.status = "Resolved";
    complaint.triageOutcome = "UPHELD";
    if (!complaint.coordinatorNote) {
      complaint.coordinatorNote = "Verified by Helpdesk Staff and resolved with accountability update.";
    }
    if (targetUser) {
      if (targetUser.role === "employer") {
        targetUser.totalDisputesCount = (targetUser.totalDisputesCount || 0) + 1;
        targetUser.resolvedDisputesCount = (targetUser.resolvedDisputesCount || 0) + 1;
        const delta = complaint.urgent ? -4 : -2;
        targetUser.onTimePayScore = Math.max(50, Math.min(100, (targetUser.onTimePayScore || 90) + delta));
      } else {
        targetUser.reliabilityScore = Number(
          Math.max(2.5, Math.min(5.0, (targetUser.reliabilityScore || 4.5) - 0.2)).toFixed(1)
        );
        targetUser.attendanceRate = Math.max(60, Math.min(100, (targetUser.attendanceRate || 95) - 3));
      }
    }
  } else if (action === "dismiss_false") {
    complaint.status = "Dismissed";
    complaint.triageOutcome = "FALSE_CLAIM";
    if (!complaint.coordinatorNote) {
      complaint.coordinatorNote = "Dismissed as unsubstantiated / false claim after evidence audit.";
    }
    if (filerUser) {
      filerUser.falseClaimsCount = (filerUser.falseClaimsCount || 0) + 1;
      if (filerUser.role === "employer") {
        filerUser.onTimePayScore = Math.max(50, (filerUser.onTimePayScore || 90) - 3);
      } else {
        filerUser.reliabilityScore = Number(
          Math.max(2.5, (filerUser.reliabilityScore || 4.5) - 0.3).toFixed(1)
        );
      }
    }
  } else {
    return {
      ok: false,
      status: 400,
      error: "Invalid triage action. Use under_review, resolve_upheld, or dismiss_false."
    };
  }

  complaint.legitimacy = computeLegitimacy({
    category: complaint.category,
    direction: complaint.direction,
    linkedApp: findLinkedApplication(
      db,
      complaint.filedByRole === "worker" ? complaint.filedByUserId : complaint.againstUserId,
      complaint.filedByRole === "employer" ? complaint.filedByUserId : complaint.againstUserId,
      complaint.linkedApplicationId
    ),
    proofRef: complaint.proofRef,
    counterReply: complaint.counterReply,
    triageOutcome: complaint.triageOutcome
  });

  return { ok: true, complaint };
}

/**
 * Shared complaint creation pipeline used by Web Form, Voice AI, and Virtual IVR.
 */
export function createComplaintRecord(
  db,
  {
    filedByUserId,
    againstUserId,
    linkedApplicationId = null,
    category = "Unpaid Wages",
    urgent = false,
    amountOwed = 0,
    channel = "Web Form",
    description = "",
    location = "",
    proofType = "",
    proofRef = ""
  }
) {
  const filedByUser = db.users.find((u) => u.id === filedByUserId);
  const againstUser = db.users.find((u) => u.id === againstUserId);

  const eligibility = validateComplaintEligibility({
    db,
    filedByUser,
    againstUser,
    category,
    linkedApplicationId
  });

  if (!eligibility.ok) {
    return eligibility;
  }

  const { direction, linkedApp } = eligibility;
  const numericIds = db.complaints
    .map((c) => Number(String(c.id).replace(/\D/g, "")))
    .filter((n) => Number.isFinite(n));
  const nextNumber = (numericIds.length ? Math.max(...numericIds) : 4082) + 1;
  const id = `KM-${nextNumber}`;

  const shiftsCount = linkedApp?.checkedInShifts?.length || 0;
  const effectiveProofType =
    proofType ||
    (linkedApp
      ? direction === "WORKER_TO_EMPLOYER"
        ? `${shiftsCount} Verified Shift Check-In(s) + ${channel}`
        : `Hired Contract (${linkedApp.id}) + ${shiftsCount} Shift Check-In(s)`
      : `${channel} Walk-In Safety Statement`);

  const effectiveProofRef =
    proofRef ||
    (linkedApp ? `SHIFT-LOG-${linkedApp.id}` : `SAFETY-${channel.replace(/\s+/g, "-").toUpperCase()}-${nextNumber}`);

  const legitimacy = computeLegitimacy({
    category,
    direction,
    linkedApp,
    proofRef: effectiveProofRef,
    counterReply: null,
    triageOutcome: null
  });

  const now = new Date().toISOString();
  const complaint = {
    id,
    direction,
    category,
    urgent: Boolean(urgent || SAFETY_CATEGORIES.has(category)),
    status: "Open",
    triageOutcome: null,
    filedByUserId: filedByUser.id,
    filedByRole: filedByUser.role,
    filedByName: filedByUser.name,
    againstUserId: againstUser.id,
    againstRole: againstUser.role,
    againstName: againstUser.name,
    linkedApplicationId: linkedApp?.id || null,
    channel,
    amountOwed: Number(amountOwed) || 0,
    description: String(description || "").trim(),
    location: String(location || againstUser.city || "AP / TS Worksite").trim(),
    proofType: effectiveProofType,
    proofRef: effectiveProofRef,
    checkedInShiftsCount: shiftsCount,
    legitimacy,
    coordinatorNote:
      urgent || SAFETY_CATEGORIES.has(category)
        ? "Urgent safety triage alert sent to helpdesk coordinator."
        : "Logged with zero instant score penalty; awaiting counter-party reply or staff review.",
    counterReply: null,
    createdAt: now,
    updatedAt: now
  };

  db.complaints.unshift(complaint);
  return { ok: true, status: 201, complaint };
}
