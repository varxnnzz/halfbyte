import express from "express";
import { loadDb, withDb } from "../db/store.js";

const router = express.Router();

const CITY_COORDS = {
  Vijayawada: { state: "AP", lat: 16.4971, lng: 80.6525 },
  Visakhapatnam: { state: "AP", lat: 17.6905, lng: 83.2089 },
  Guntur: { state: "AP", lat: 16.3067, lng: 80.4365 },
  Tirupati: { state: "AP", lat: 13.6288, lng: 79.4192 },
  Hyderabad: { state: "TS", lat: 17.4486, lng: 78.3908 },
  Warangal: { state: "TS", lat: 18.0072, lng: 79.5584 }
};

router.get("/jobs", (req, res) => {
  const db = loadDb();
  const { state, city, trade, minPay, q } = req.query;

  const jobs = db.jobs
    .filter((job) => {
      if (state && state !== "ALL" && job.state !== state) return false;
      if (city && city !== "All" && job.city.toLowerCase() !== String(city).toLowerCase()) {
        return false;
      }
      if (
        trade &&
        trade !== "All" &&
        !`${job.trade} ${job.title}`.toLowerCase().includes(String(trade).toLowerCase())
      ) {
        return false;
      }
      if (minPay && Number(job.dailyPay) < Number(minPay)) return false;
      if (q) {
        const needle = String(q).toLowerCase();
        const haystack = `${job.title} ${job.trade} ${job.city} ${job.location} ${job.workDetails} ${job.qualifications}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    })
    .map((job) => {
      const employer = db.users.find((u) => u.id === job.employerId);
      const apps = db.applications.filter((a) => a.jobId === job.id);
      return {
        ...job,
        employerOnTimePayScore: employer?.onTimePayScore ?? 95,
        employerVerified: employer?.verified ?? true,
        applicantsCount: apps.length
      };
    });

  res.json({ jobs });
});

router.post("/jobs", (req, res) => {
  const {
    employerId,
    title,
    trade,
    state,
    city,
    location,
    lat,
    lng,
    dailyPay,
    payoutSchedule,
    workDetails,
    qualifications,
    workersNeeded
  } = req.body || {};

  if (!location || !dailyPay || !workDetails || !qualifications) {
    return res.status(400).json({
      error: "All 4 sections are required: Where (location), Pay (dailyPay), What Work, and Qualifications."
    });
  }

  const created = withDb((db) => {
    const employer = db.users.find((u) => u.id === employerId && u.role === "employer");
    const chosenCity = city || employer?.city?.split("&")[0]?.trim() || "Vijayawada";
    const coords = CITY_COORDS[chosenCity] || CITY_COORDS.Vijayawada;
    const job = {
      id: `job-${Date.now().toString(36)}`,
      title: String(title || `${trade || "Construction"} Crew`).trim(),
      trade: String(trade || "Centering").trim(),
      employerId: employer?.id || "e-srisai",
      employerName: employer?.name || "AP/TS Verified Contractor",
      supervisorName: employer?.supervisorName || "Site Supervisor",
      state: state || coords.state,
      city: chosenCity,
      location: String(location).trim(),
      lat: Number(lat) || coords.lat + (Math.random() - 0.5) * 0.02,
      lng: Number(lng) || coords.lng + (Math.random() - 0.5) * 0.02,
      dailyPay: Number(dailyPay),
      payoutSchedule: String(payoutSchedule || "Evening Cash / UPI").trim(),
      workDetails: String(workDetails).trim(),
      qualifications: String(qualifications).trim(),
      workersNeeded: Number(workersNeeded) || 3,
      openings: Number(workersNeeded) || 3,
      status: "OPEN",
      createdAt: new Date().toISOString()
    };

    db.jobs.unshift(job);
    if (employer) {
      employer.activeSitesCount = (employer.activeSitesCount || 0) + 1;
    }
    return job;
  });

  res.status(201).json({ ok: true, job: created });
});

router.post("/jobs/:id/apply", (req, res) => {
  const { workerId } = req.body || {};
  const jobId = req.params.id;
  if (!workerId) {
    return res.status(400).json({ error: "workerId is required to apply." });
  }

  const outcome = withDb((db) => {
    const job = db.jobs.find((j) => j.id === jobId);
    if (!job) return { error: "Job listing not found.", status: 404 };
    const worker = db.users.find((u) => u.id === workerId && u.role === "worker");
    if (!worker) return { error: "Worker account required to apply.", status: 400 };

    const existing = db.applications.find(
      (a) => a.jobId === jobId && a.workerId === workerId
    );
    if (existing) {
      return { application: existing, alreadyApplied: true };
    }

    const app = {
      id: `app-${Date.now().toString(36)}`,
      jobId: job.id,
      workerId: worker.id,
      employerId: job.employerId,
      status: "APPLIED",
      checkInPin: null,
      checkedInShifts: [],
      createdAt: new Date().toISOString()
    };
    db.applications.unshift(app);
    return { application: app, alreadyApplied: false };
  });

  if (outcome.error) {
    return res.status(outcome.status).json({ error: outcome.error });
  }
  return res.status(outcome.alreadyApplied ? 200 : 201).json({ ok: true, ...outcome });
});

router.get("/applications", (req, res) => {
  const db = loadDb();
  const { workerId, employerId, jobId } = req.query;

  const applications = db.applications
    .filter((a) => {
      if (workerId && a.workerId !== workerId) return false;
      if (employerId && a.employerId !== employerId) return false;
      if (jobId && a.jobId !== jobId) return false;
      return true;
    })
    .map((app) => {
      const worker = db.users.find((u) => u.id === app.workerId);
      const employer = db.users.find((u) => u.id === app.employerId);
      const job = db.jobs.find((j) => j.id === app.jobId);
      return {
        ...app,
        workerName: worker?.name || "Worker",
        workerPhone: worker?.phone || "",
        workerCity: worker?.city || "",
        workerTrades: worker?.trades || [],
        workerReliability: worker?.reliabilityScore ?? 4.8,
        employerName: employer?.name || "Contractor",
        jobTitle: job?.title || "Site Work",
        jobLocation: job?.location || "",
        dailyPay: job?.dailyPay || 0
      };
    });

  res.json({ applications });
});

router.patch("/applications/:id/hire", (req, res) => {
  const outcome = withDb((db) => {
    const app = db.applications.find((a) => a.id === req.params.id);
    if (!app) return { error: "Application not found.", status: 404 };

    if (app.status !== "HIRED") {
      app.status = "HIRED";
      app.checkInPin = String(Math.floor(1000 + Math.random() * 9000));
      const employer = db.users.find((u) => u.id === app.employerId);
      const job = db.jobs.find((j) => j.id === app.jobId);
      if (employer) employer.workersHiredCount = (employer.workersHiredCount || 0) + 1;
      if (job && job.openings > 0) job.openings -= 1;
    }
    return { application: app };
  });

  if (outcome.error) {
    return res.status(outcome.status).json({ error: outcome.error });
  }
  return res.json({ ok: true, ...outcome });
});

router.post("/applications/:id/checkin", (req, res) => {
  const { pin, shiftDate } = req.body || {};

  const outcome = withDb((db) => {
    const app = db.applications.find((a) => a.id === req.params.id);
    if (!app) return { error: "Job contract not found.", status: 404 };
    if (app.status !== "HIRED") {
      return { error: "Shift check-in is only available for Hired workers.", status: 400 };
    }
    if (String(pin || "").trim() !== String(app.checkInPin)) {
      return { error: `Invalid 4-digit Site Check-In PIN. Expected worksite PIN.`, status: 400 };
    }

    const label =
      shiftDate ||
      `Shift #${app.checkedInShifts.length + 1} (${new Date().toISOString().slice(0, 10)})`;
    app.checkedInShifts.push(label);

    const worker = db.users.find((u) => u.id === app.workerId);
    if (worker) {
      worker.completedJobsCount = (worker.completedJobsCount || 0) + 1;
    }
    return { application: app };
  });

  if (outcome.error) {
    return res.status(outcome.status).json({ error: outcome.error });
  }
  return res.json({ ok: true, ...outcome });
});

export default router;
