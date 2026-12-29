import express from "express";
import { loadDb, withDb } from "../db/store.js";

const router = express.Router();

/**
 * Normalizes Indian mobile numbers to last 10 digits.
 */
function normalizePhone(raw) {
  return String(raw || "").replace(/\D/g, "").slice(-10);
}

router.post("/send-otp", (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  const role = req.body?.role === "employer" ? "employer" : "worker";
  const state = req.body?.state === "TS" ? "TS" : "AP";

  if (phone.length !== 10) {
    return res.status(400).json({ error: "Please enter a valid 10-digit AP/TS mobile number." });
  }

  const db = loadDb();
  const existingUser = db.users.find((u) => normalizePhone(u.phone) === phone) || null;
  const demoOtp = "1234";

  return res.json({
    ok: true,
    phone,
    role: existingUser?.role || role,
    state: existingUser?.state || state,
    demoOtp,
    existingUser,
    spokenPromptTe: `మీ ఫోన్ నంబర్ ${phone} కి నాలుగు అంకెల ఓటీపీ ${demoOtp.split("").join(" ")} పంపబడింది.`,
    spokenPrompt: {
      te: `మీ ఫోన్ నంబర్ ${phone} కి నాలుగు అంకెల ఓటీపీ 1 2 3 4 పంపబడింది. ఇప్పుడు 1 2 3 4 అని చెప్పండి లేదా వెరిఫై చేయండి.`,
      en: `Your 4 digit OTP 1 2 3 4 has been sent for ${phone}. Tap Verify OTP or speak 1 2 3 4 to sign in.`,
      tenglish: `మీ ఫోన్ నంబర్ ${phone} కి ఓటీపీ ఒకటి రెండు మూడు నాలుగు పంపబడింది.`
    }
  });
});

router.post("/verify-otp", (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  const otp = String(req.body?.otp || "").trim();
  const requestedRole = req.body?.role === "employer" ? "employer" : "worker";
  const requestedState = req.body?.state === "TS" ? "TS" : "AP";
  const customName = String(req.body?.name || "").trim();

  if (phone.length !== 10) {
    return res.status(400).json({ error: "Valid 10-digit mobile number is required." });
  }
  if (!/^\d{4}$/.test(otp)) {
    return res.status(400).json({ error: "Enter the 4-digit OTP (demo OTP: 1234)." });
  }

  const user = withDb((db) => {
    const foundByPhone = db.users.find(
      (u) => normalizePhone(u.phone) === phone && (!req.body?.role || u.role === requestedRole)
    );
    if (foundByPhone) {
      return foundByPhone;
    }

    const fallbackPhoneMatch = db.users.find((u) => normalizePhone(u.phone) === phone);
    if (fallbackPhoneMatch && !req.body?.role) {
      return fallbackPhoneMatch;
    }

    const idPrefix = requestedRole === "employer" ? "e" : "w";
    const newId = `${idPrefix}-${phone.slice(-4)}-${Date.now().toString(36)}`;
    const defaultCity = requestedState === "TS" ? "Hyderabad" : "Vijayawada";

    const created =
      requestedRole === "employer"
        ? {
            id: newId,
            role: "employer",
            name: customName || `AP/TS Contractor (${phone.slice(-4)})`,
            supervisorName: "Site Coordinator",
            phone,
            state: requestedState,
            city: defaultCity,
            preferredLanguage: "en",
            onTimePayScore: 95,
            workersHiredCount: 0,
            activeSitesCount: 0,
            resolvedDisputesCount: 0,
            totalDisputesCount: 0,
            falseClaimsCount: 0,
            verified: true
          }
        : {
            id: newId,
            role: "worker",
            name: customName || `Worker (${phone.slice(-4)})`,
            phone,
            state: requestedState,
            city: defaultCity,
            preferredLanguage: "te",
            trades: ["General Construction", "Site Helper"],
            expectedDailyWage: 950,
            reliabilityScore: 4.8,
            attendanceRate: 100,
            completedJobsCount: 0,
            falseClaimsCount: 0,
            savedSchemes: [],
            verified: true
          };

    db.users.push(created);
    return created;
  });

  return res.json({ ok: true, user });
});

export default router;
