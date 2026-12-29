import express from "express";
import { loadDb, withDb } from "../db/store.js";
import {
  applyTriageDecision,
  computeLegitimacy,
  createComplaintRecord,
  findLinkedApplication
} from "../services/legitimacy.js";

const router = express.Router();

router.get("/complaints", (req, res) => {
  const db = loadDb();
  const { direction, status, urgent, userId } = req.query;

  const complaints = db.complaints.filter((c) => {
    if (direction && direction !== "ALL" && c.direction !== direction) return false;
    if (status && status !== "ALL" && c.status !== status) return false;
    if (urgent === "true" && !c.urgent) return false;
    if (
      userId &&
      c.filedByUserId !== userId &&
      c.againstUserId !== userId
    ) {
      return false;
    }
    return true;
  });

  res.json({ complaints });
});

router.post("/complaints", (req, res) => {
  const result = withDb((db) => createComplaintRecord(db, req.body || {}));
  if (!result.ok) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  return res.status(201).json({ ok: true, complaint: result.complaint });
});

router.post("/complaints/:id/reply", (req, res) => {
  const { respondentUserId, statement, proofRef } = req.body || {};
  if (!statement || !String(statement).trim()) {
    return res.status(400).json({ error: "Counter-statement is required." });
  }

  const outcome = withDb((db) => {
    const complaint = db.complaints.find((c) => c.id === req.params.id);
    if (!complaint) return { ok: false, status: 404, error: "Complaint not found." };

    const respondent = db.users.find(
      (u) => u.id === (respondentUserId || complaint.againstUserId)
    );

    complaint.counterReply = {
      respondentUserId: respondent?.id || complaint.againstUserId,
      respondentName: respondent?.name || complaint.againstName,
      statement: String(statement).trim(),
      proofRef: String(proofRef || "").trim(),
      submittedAt: new Date().toISOString()
    };
    complaint.updatedAt = new Date().toISOString();

    const workerId =
      complaint.filedByRole === "worker" ? complaint.filedByUserId : complaint.againstUserId;
    const employerId =
      complaint.filedByRole === "employer" ? complaint.filedByUserId : complaint.againstUserId;

    complaint.legitimacy = computeLegitimacy({
      category: complaint.category,
      direction: complaint.direction,
      linkedApp: findLinkedApplication(db, workerId, employerId, complaint.linkedApplicationId),
      proofRef: complaint.proofRef,
      counterReply: complaint.counterReply,
      triageOutcome: complaint.triageOutcome
    });

    if (complaint.status === "Open") {
      complaint.status = "Under Review";
    }
    return { ok: true, complaint };
  });

  if (!outcome.ok) {
    return res.status(outcome.status).json({ error: outcome.error });
  }
  return res.json({ ok: true, complaint: outcome.complaint });
});

router.patch("/complaints/:id/triage", (req, res) => {
  const { action, coordinatorNote } = req.body || {};

  const outcome = withDb((db) => {
    const complaint = db.complaints.find((c) => c.id === req.params.id);
    if (!complaint) return { ok: false, status: 404, error: "Complaint not found." };
    return applyTriageDecision({ db, complaint, action, coordinatorNote });
  });

  if (!outcome.ok) {
    return res.status(outcome.status).json({ error: outcome.error });
  }
  return res.json({ ok: true, complaint: outcome.complaint });
});

export default router;
