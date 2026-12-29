import express from "express";
import { loadDb, withDb } from "../db/store.js";

const router = express.Router();

router.get("/schemes", (req, res) => {
  const db = loadDb();
  const { state, q } = req.query;

  const schemes = db.schemes.filter((s) => {
    if (state && state !== "ALL" && state !== "BOTH") {
      if (s.stateScope !== "BOTH" && s.stateScope !== state) return false;
    }
    if (q) {
      const needle = String(q).toLowerCase();
      const hay = [
        s.category,
        s.benefitBadge,
        s.title.en,
        s.title.te,
        s.title.tenglish,
        s.whoQualifies.en,
        s.applySteps.en,
        ...(s.docs || [])
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  res.json({ schemes });
});

router.post("/schemes/:id/save", (req, res) => {
  const { userId } = req.body || {};
  const schemeId = req.params.id;
  if (!userId) {
    return res.status(400).json({ error: "userId is required." });
  }

  const outcome = withDb((db) => {
    const user = db.users.find((u) => u.id === userId);
    if (!user) return { ok: false, status: 404, error: "User not found." };
    user.savedSchemes = user.savedSchemes || [];
    const exists = user.savedSchemes.includes(schemeId);
    if (exists) {
      user.savedSchemes = user.savedSchemes.filter((id) => id !== schemeId);
    } else {
      user.savedSchemes.push(schemeId);
    }
    return { ok: true, saved: !exists, savedSchemes: user.savedSchemes };
  });

  if (!outcome.ok) {
    return res.status(outcome.status).json({ error: outcome.error });
  }
  return res.json(outcome);
});

export default router;
