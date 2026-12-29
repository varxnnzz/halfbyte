import express from "express";
import { loadDb, withDb } from "../db/store.js";

const router = express.Router();

router.get("/profiles", (req, res) => {
  const db = loadDb();
  const { role, userId } = req.query;

  const users = db.users.filter((u) => {
    if (userId && u.id !== userId) return false;
    if (role && u.role !== role) return false;
    return true;
  });

  res.json({ profiles: users });
});

router.patch("/profiles/:id", (req, res) => {
  const outcome = withDb((db) => {
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return { ok: false, status: 404, error: "Profile not found." };

    const { name, city, state, preferredLanguage, trades, expectedDailyWage, supervisorName } =
      req.body || {};

    if (name !== undefined) user.name = String(name).trim() || user.name;
    if (city !== undefined) user.city = String(city).trim() || user.city;
    if (state === "AP" || state === "TS") user.state = state;
    if (["te", "en", "tenglish"].includes(preferredLanguage)) {
      user.preferredLanguage = preferredLanguage;
    }
    if (Array.isArray(trades) && user.role === "worker") {
      user.trades = trades.map((t) => String(t).trim()).filter(Boolean);
    }
    if (expectedDailyWage !== undefined && user.role === "worker") {
      user.expectedDailyWage = Number(expectedDailyWage) || user.expectedDailyWage;
    }
    if (supervisorName !== undefined && user.role === "employer") {
      user.supervisorName = String(supervisorName).trim() || user.supervisorName;
    }
    return { ok: true, profile: user };
  });

  if (!outcome.ok) {
    return res.status(outcome.status).json({ error: outcome.error });
  }
  return res.json({ ok: true, profile: outcome.profile });
});

export default router;
