import express from "express";
import multer from "multer";
import { withDb } from "../db/store.js";
import { createComplaintRecord } from "../services/legitimacy.js";
import {
  hasSarvamKey,
  interpretVoiceWithSarvam,
  synthesizeSpeech,
  transcribeAudioBuffer
} from "../services/sarvam.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

router.get("/voice/status", (_req, res) => {
  res.json({
    sarvamConfigured: hasSarvamKey(),
    models: { stt: "saaras:v4", tts: "bulbul:v3", llm: "sarvam-105b" },
    fallbackReady: true
  });
});

router.post("/voice/stt", upload.single("audio"), async (req, res) => {
  if (!req.file?.buffer) {
    return res.status(400).json({ error: "No audio clip uploaded.", fallback: true });
  }
  const language = req.body?.language || "te";
  const result = await transcribeAudioBuffer({
    buffer: req.file.buffer,
    filename: req.file.originalname || "voice.webm",
    mimeType: req.file.mimetype || "audio/webm",
    language
  });
  return res.json(result);
});

router.post("/voice/tts", async (req, res) => {
  const { text, spokenText, language } = req.body || {};
  if (!text && !spokenText) {
    return res.status(400).json({ error: "Text is required for TTS.", fallback: true });
  }
  const result = await synthesizeSpeech({ text, spokenText, language: language || "te" });
  return res.json(result);
});

router.post("/voice/agent", async (req, res) => {
  const {
    utterance,
    language = "te",
    role = "worker",
    userId,
    isAuthenticated = true,
    loginStep = "phone",
    autoExecute = true
  } = req.body || {};
  if (!utterance || !String(utterance).trim()) {
    return res.status(400).json({ error: "Utterance text is required." });
  }

  const result = await interpretVoiceWithSarvam({
    utterance,
    language,
    role,
    isAuthenticated,
    loginStep
  });
  let createdComplaint = null;

  if (autoExecute && result.action === "AUTO_CREATE_COMPLAINT") {
    createdComplaint = withDb((db) => {
      const actor =
        db.users.find((u) => u.id === userId) ||
        db.users.find((u) => u.role === role) ||
        db.users[0];

      // Find an active hired counterparty first so Legitimacy Gate attaches real shift logs
      const linkedApp = db.applications.find((a) =>
        actor.role === "worker"
          ? a.workerId === actor.id && a.status === "HIRED"
          : a.employerId === actor.id && a.status === "HIRED"
      );

      const targetUser =
        (linkedApp &&
          db.users.find((u) =>
            actor.role === "worker" ? u.id === linkedApp.employerId : u.id === linkedApp.workerId
          )) ||
        db.users.find((u) => u.role !== actor.role);

      if (!targetUser) return null;

      const created = createComplaintRecord(db, {
        filedByUserId: actor.id,
        againstUserId: targetUser.id,
        linkedApplicationId: linkedApp?.id || null,
        category: result.slots.category || "Unpaid Wages",
        urgent: Boolean(result.slots.urgent),
        amountOwed: result.slots.amountOwed || 0,
        channel: "Voice AI",
        description: result.slots.description || utterance,
        location: result.slots.city ? `${result.slots.city}, AP/TS Worksite` : targetUser.city
      });

      return created.ok ? created.complaint : null;
    });
  }

  return res.json({
    ok: true,
    ...result,
    createdComplaint
  });
});

export default router;
