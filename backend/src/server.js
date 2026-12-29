import "dotenv/config";
import express from "express";
import cors from "cors";
import { loadDb, resetDb } from "./db/store.js";
import authRoutes from "./routes/auth.js";
import jobsRoutes from "./routes/jobs.js";
import complaintsRoutes from "./routes/complaints.js";
import profilesRoutes from "./routes/profiles.js";
import schemesRoutes from "./routes/schemes.js";
import voiceRoutes from "./routes/voice.js";
import ivrRoutes from "./routes/ivr.js";
import { hasSarvamKey } from "./services/sarvam.js";

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  loadDb();

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      app: "Karmika Seva API",
      region: "Andhra Pradesh & Telangana",
      sarvamConfigured: hasSarvamKey()
    });
  });

  app.post("/api/demo/reset", (_req, res) => {
    const db = resetDb();
    res.json({ ok: true, counts: { users: db.users.length, jobs: db.jobs.length, complaints: db.complaints.length } });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api", jobsRoutes);
  app.use("/api", complaintsRoutes);
  app.use("/api", profilesRoutes);
  app.use("/api", schemesRoutes);
  app.use("/api", voiceRoutes);
  app.use("/api", ivrRoutes);

  return app;
}

// Start server only when executed directly (keeps createApp cleanly importable in tests)
const isDirectRun =
  process.argv[1] && process.argv[1].toLowerCase().endsWith("server.js");

if (isDirectRun) {
  const port = Number(process.env.PORT) || 4000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`Karmika Seva API listening on http://localhost:${port}`);
  });
}
