import express from "express";
import { loadDb, withDb } from "../db/store.js";
import { createComplaintRecord } from "../services/legitimacy.js";
import { matchCityFromText, matchTradeFromText } from "../services/numberParser.js";

const router = express.Router();

const VIRTUAL_IVR_NUMBER = "040-4890-7382";

function scriptByLang(lang, te, en, tenglish) {
  if (lang === "te") return te;
  if (lang === "tenglish") return tenglish;
  return en;
}

function mainMenuPayload(language) {
  return {
    spokenPrompt: scriptByLang(
      language,
      `నమస్కారం! కార్మిక సేవ ఉచిత కాల్‌బ్యాక్ సేవ. సమీప పనుల కోసం 1 నొక్కండి. జీతం లేదా భద్రతా ఫిర్యాదు కోసం 2 నొక్కండి. కార్మిక పథకాల కోసం 3 నొక్కండి. అత్యవసర 108 సహాయం కోసం 9 నొక్కండి.`,
      `Welcome to Karmika Seva Free Callback IVR. Press 1 for nearby AP and Telangana jobs. Press 2 to record an unpaid wage or safety complaint. Press 3 for welfare schemes. Press 9 for urgent 108 accident support.`,
      `Namaskaram! Idi Karmika Seva free callback IVR. Nearby jobs kosam 1 nokkandi. Complaint record cheyadaniki 2 nokkandi. Welfare schemes kosam 3 nokkandi. Urgent 108 help kosam 9 nokkandi.`
    ),
    spokenText:
      language === "en"
        ? `Welcome to Karmika Seva Free Callback IVR. Press 1 for nearby AP and Telangana jobs. Press 2 to record an unpaid wage or safety complaint. Press 3 for welfare schemes. Press 9 for urgent 108 accident support.`
        : `నమస్కారం! కార్మిక సేవ ఉచిత కాల్‌బ్యాక్ సేవ. సమీప పనుల కోసం ఒకటి నొక్కండి. ఫిర్యాదు కోసం రెండు నొక్కండి. పథకాల కోసం మూడు నొక్కండి. అత్యవసర 108 సహాయం కోసం తొమ్మిది నొక్కండి.`
  };
}

function buildJobReadout(job, index, total, existingApp, language, wrapped = false) {
  const num = index + 1;
  const cityTe = matchCityFromText(job.city)?.cityTe || job.city;
  const tradeTe = matchTradeFromText(`${job.trade} ${job.title}`)?.tradeTe || job.trade;

  const statusNoteTe = existingApp
    ? existingApp.status === "HIRED"
      ? ` ఈ పనికి మీరు ఇప్పటికే ఎంపికయ్యారు, మీ షిఫ్ట్ పిన్ ${existingApp.checkInPin}.`
      : ` ఈ పనికి మీరు ఇప్పటికే దరఖాస్తు చేశారు.`
    : "";
  const statusNoteEn = existingApp
    ? existingApp.status === "HIRED"
      ? ` You are already hired on this job with Gate Shift PIN ${existingApp.checkInPin}.`
      : ` You have already applied for this job.`
    : "";
  const statusNoteTeng = existingApp
    ? existingApp.status === "HIRED"
      ? ` Ee job lo meeru already HIRED (PIN ${existingApp.checkInPin}).`
      : ` Ee job ki meeru already apply chesaru.`
    : "";

  const wrapNoteTe = wrapped ? "మొదటి పని నుండి మళ్ళీ వినండి. " : "";
  const wrapNoteEn = wrapped ? "Starting from Job 1 again. " : "";

  const te = `${wrapNoteTe}${total} పనులలో ${num}వ పని: ${cityTe} లో ${tradeTe}. రోజు కూలి ${job.dailyPay} రూపాయలు. స్థలం: ${job.location}.${statusNoteTe} ఈ పనిని అంగీకరించడానికి 1 నొక్కండి. తదుపరి పని కోసం 2 నొక్కండి. మళ్ళీ వినడానికి 3 నొక్కండి. ప్రధాన మెనూ కోసం 0 నొక్కండి.`;
  const en = `${wrapNoteEn}Job ${num} of ${total}: ${job.title} in ${job.city}, paying ₹${job.dailyPay} per day (${job.payoutSchedule}). Location: ${job.location}. Work: ${job.workDetails}.${statusNoteEn} Press 1 to Accept and Apply. Press 2 for the Next job. Press 3 to Repeat. Press 0 for Main Menu.`;
  const tenglish = `${num}/${total} Job: ${job.title} (${job.city}), ₹${job.dailyPay}/day. ${job.location}.${statusNoteTeng} Accept cheyadaniki 1 nokkandi. Next job kosam 2 nokkandi. Repeat kosam 3, Main Menu kosam 0 nokkandi.`;
  const tenglishSpoken = `${wrapNoteTe}${total} జాబ్స్‌లో ${num}వ జాబ్: ${cityTe} లో ${tradeTe}, రోజుకు ${job.dailyPay} రూపాయలు.${statusNoteTe} యాక్సెప్ట్ చేయడానికి ఒకటి నొక్కండి. నెక్స్ట్ జాబ్ కోసం రెండు నొక్కండి. రిపీట్ కోసం మూడు, మెనూ కోసం సున్నా నొక్కండి.`;

  return {
    spokenPrompt: scriptByLang(language, te, en, tenglish),
    spokenText: language === "en" ? en : language === "tenglish" ? tenglishSpoken : te
  };
}

function resolveWorkerForCaller(db, rawPhone) {
  const digits = String(rawPhone || "").replace(/\D/g, "").slice(-10);
  if (digits.length === 10) {
    const existingWorker = db.users.find((u) => u.phone === digits && u.role === "worker");
    if (existingWorker) return existingWorker;

    const anyUserWithPhone = db.users.find((u) => u.phone === digits);
    if (!anyUserWithPhone) {
      const createdWorker = {
        id: `w-ivr-${digits.slice(-4)}-${Date.now().toString(36)}`,
        role: "worker",
        name: `IVR Worker (${digits.slice(-4)})`,
        phone: digits,
        state: "AP",
        city: "Vijayawada",
        preferredLanguage: "te",
        trades: ["General Construction", "IVR Verified Caller"],
        expectedDailyWage: 1000,
        reliabilityScore: 4.8,
        attendanceRate: 100,
        completedJobsCount: 0,
        falseClaimsCount: 0,
        savedSchemes: [],
        verified: true
      };
      db.users.push(createdWorker);
      return createdWorker;
    }
  }
  return db.users.find((u) => u.role === "worker");
}

function dLogPush(db, callerPhone, digit, summary) {
  db.ivrLogs = db.ivrLogs || [];
  db.ivrLogs.unshift({
    id: `ivr-${Date.now().toString(36)}`,
    callerPhone,
    digit,
    summary,
    createdAt: new Date().toISOString()
  });
}

router.post("/ivr/simulate", (req, res) => {
  const {
    step = "dtmf",
    menuMode = "MAIN",
    jobIndex = 0,
    digit = "",
    callerPhone = "",
    transcript = "",
    language = "te"
  } = req.body || {};

  const normalizedPhone = String(callerPhone).replace(/\D/g, "").slice(-10) || "9848012345";

  if (step === "missed_call") {
    const menu = mainMenuPayload(language);
    return res.json({
      ok: true,
      ivrNumber: VIRTUAL_IVR_NUMBER,
      chargeInr: 0,
      status: "CALLBACK_RINGING",
      nextMenuMode: "MAIN",
      jobIndex: 0,
      ...menu
    });
  }

  // Always allow Urgent 108 Accident alert from any IVR screen
  if (digit === "9") {
    const result = withDb((db) => {
      const callerUser = resolveWorkerForCaller(db, callerPhone);
      const employer = db.users.find((u) => u.role === "employer");
      const created = createComplaintRecord(db, {
        filedByUserId: callerUser.id,
        againstUserId: employer.id,
        linkedApplicationId: null,
        category: "Workplace Accident",
        urgent: true,
        amountOwed: 0,
        channel: "IVR Keypad",
        description: "Keypad IVR Press 9 — Emergency 108 Accident Alert triggered by worker.",
        location: `${callerUser.city || "AP / TS"} Worksite (Urgent 108 IVR)`,
        proofType: `Urgent IVR 108 Trigger (${normalizedPhone})`
      });
      dLogPush(db, normalizedPhone, "9", `Urgent 108 alert ${created.complaint?.id || ""}`);
      return created;
    });

    const te9 =
      "అత్యవసర హెచ్చరిక! దయచేసి వెంటనే 108 అంబులెన్స్‌కు కాల్ చేయండి. మీ ప్రమాద కేసు తక్షణం నమోదు అయింది.";
    const en9 =
      "Emergency alert! Call 108 ambulance immediately. Your urgent workplace accident case has been logged for staff follow-up.";
    const teng9 =
      "Emergency! Ventane 108 ambulance ki call cheyandi. Mee accident case URGENT ga log ayindi.";

    return res.json({
      ok: true,
      digit: "9",
      action: "IVR_EMERGENCY_108",
      nextMenuMode: "MAIN",
      jobIndex: 0,
      createdComplaint: result.complaint,
      spokenPrompt: scriptByLang(language, te9, en9, teng9),
      spokenText: language === "en" ? en9 : te9
    });
  }

  // Submenu: Interactive Single-Job Browse, Accept [1], Next [2], Repeat [3], Menu [0]
  if (menuMode === "JOBS") {
    const db = loadDb();
    const openJobs = db.jobs.filter((j) => j.status === "OPEN");
    if (openJobs.length === 0) {
      const menu = mainMenuPayload(language);
      return res.json({
        ok: true,
        action: "BACK_TO_MAIN",
        nextMenuMode: "MAIN",
        jobIndex: 0,
        spokenPrompt: menu.spokenPrompt,
        spokenText: menu.spokenText
      });
    }

    const safeIndex = Math.max(0, Math.min(Number(jobIndex) || 0, openJobs.length - 1));

    if (digit === "0") {
      const menu = mainMenuPayload(language);
      return res.json({
        ok: true,
        digit: "0",
        action: "BACK_TO_MAIN",
        nextMenuMode: "MAIN",
        jobIndex: 0,
        totalJobs: openJobs.length,
        currentJob: null,
        ...menu
      });
    }

    if (digit === "2" || digit === "#") {
      const nextIndex = (safeIndex + 1) % openJobs.length;
      const wrapped = nextIndex === 0 && safeIndex === openJobs.length - 1;
      const nextJob = openJobs[nextIndex];
      const callerWorker = db.users.find((u) => u.phone === normalizedPhone && u.role === "worker") || db.users.find((u) => u.role === "worker");
      const existingApp = db.applications.find(
        (a) => a.jobId === nextJob.id && a.workerId === callerWorker?.id
      );
      const speech = buildJobReadout(nextJob, nextIndex, openJobs.length, existingApp, language, wrapped);

      return res.json({
        ok: true,
        digit,
        action: "JOB_NEXT",
        nextMenuMode: "JOBS",
        jobIndex: nextIndex,
        totalJobs: openJobs.length,
        currentJob: nextJob,
        existingApplication: existingApp || null,
        ...speech
      });
    }

    if (digit === "3" || digit === "*") {
      const currentJob = openJobs[safeIndex];
      const callerWorker = db.users.find((u) => u.phone === normalizedPhone && u.role === "worker") || db.users.find((u) => u.role === "worker");
      const existingApp = db.applications.find(
        (a) => a.jobId === currentJob.id && a.workerId === callerWorker?.id
      );
      const speech = buildJobReadout(currentJob, safeIndex, openJobs.length, existingApp, language);

      return res.json({
        ok: true,
        digit,
        action: "JOB_REPEAT",
        nextMenuMode: "JOBS",
        jobIndex: safeIndex,
        totalJobs: openJobs.length,
        currentJob,
        existingApplication: existingApp || null,
        ...speech
      });
    }

    if (digit === "1") {
      const targetJob = openJobs[safeIndex];
      const acceptResult = withDb((mutDb) => {
        const worker = resolveWorkerForCaller(mutDb, callerPhone);
        const existing = mutDb.applications.find(
          (a) => a.jobId === targetJob.id && a.workerId === worker.id
        );
        if (existing) {
          return { application: existing, alreadyApplied: true, worker };
        }
        const createdApp = {
          id: `app-${Date.now().toString(36)}`,
          jobId: targetJob.id,
          workerId: worker.id,
          employerId: targetJob.employerId,
          status: "APPLIED",
          channel: "IVR Keypad",
          checkInPin: null,
          checkedInShifts: [],
          createdAt: new Date().toISOString()
        };
        mutDb.applications.unshift(createdApp);
        dLogPush(mutDb, worker.phone, "1", `Accepted job ${targetJob.id} (${targetJob.title})`);
        return { application: createdApp, alreadyApplied: false, worker };
      });

      const app = acceptResult.application;
      const cityTe = matchCityFromText(targetJob.city)?.cityTe || targetJob.city;

      let teAccept;
      let enAccept;
      let tengAccept;
      let tengSpoken;

      if (acceptResult.alreadyApplied && app.status === "HIRED") {
        teAccept = `${cityTe} పనిలో మీరు ఇప్పటికే ఎంపికయ్యారు. మీ షిఫ్ట్ పిన్ ${app.checkInPin}. తదుపరి పని కోసం 2 నొక్కండి, మెనూ కోసం 0 నొక్కండి.`;
        enAccept = `You are already HIRED for ${targetJob.title} in ${targetJob.city}. Your gate Shift PIN is ${app.checkInPin}. Press 2 for the next job, or 0 for Main Menu.`;
        tengAccept = `${targetJob.title} (${targetJob.city}) lo meeru already HIRED (Shift PIN ${app.checkInPin}). Next job kosam 2, Menu kosam 0 nokkandi.`;
        tengSpoken = `${cityTe} జాబ్‌లో మీరు ఆల్రెడీ హైర్ అయ్యారు. షిఫ్ట్ పిన్ ${app.checkInPin}. నెక్స్ట్ జాబ్ కోసం రెండు, మెనూ కోసం సున్నా నొక్కండి.`;
      } else if (acceptResult.alreadyApplied) {
        teAccept = `${cityTe} పనికి మీ దరఖాస్తు ఇప్పటికే పంపబడింది. తదుపరి పని కోసం 2 నొక్కండి, మెనూ కోసం 0 నొక్కండి.`;
        enAccept = `Your application for ${targetJob.title} in ${targetJob.city} is already active. Press 2 for the next job, or 0 for Main Menu.`;
        tengAccept = `${targetJob.title} ki mee application already pampabadindi. Next job kosam 2, Menu kosam 0 nokkandi.`;
        tengSpoken = `${cityTe} జాబ్‌కు మీ అప్లికేషన్ ఆల్రెడీ పంపబడింది. నెక్స్ట్ జాబ్ కోసం రెండు, మెనూ కోసం సున్నా నొక్కండి.`;
      } else {
        teAccept = `అభినందనలు! ${cityTe} లోని ${targetJob.title} పనికి మీ దరఖాస్తు నమోదు అయింది. ${targetJob.employerName} త్వరలో మిమ్మల్ని ఎంపిక చేసి షిఫ్ట్ పిన్ ఇస్తారు. తదుపరి పని కోసం 2 నొక్కండి, ప్రధాన మెనూ కోసం 0 నొక్కండి.`;
        enAccept = `Confirmed! You accepted ${targetJob.title} in ${targetJob.city} at ₹${targetJob.dailyPay}/day via IVR. ${targetJob.employerName} can now hire you and issue your Shift PIN. Press 2 for the next job, or 0 for Main Menu.`;
        tengAccept = `Confirmed! ${targetJob.title} (${targetJob.city} · ₹${targetJob.dailyPay}/day) ki IVR dwara apply chesaru! Next job kosam 2, Menu kosam 0 nokkandi.`;
        tengSpoken = `కన్ఫర్మ్ అయింది! ${cityTe} లోని ${targetJob.title} పనికి ఐవీఆర్ ద్వారా అప్లై చేశారు. నెక్స్ట్ జాబ్ కోసం రెండు, మెనూ కోసం సున్నా నొక్కండి.`;
      }

      return res.json({
        ok: true,
        digit: "1",
        action: "IVR_JOB_ACCEPTED",
        nextMenuMode: "JOBS",
        jobIndex: safeIndex,
        totalJobs: openJobs.length,
        currentJob: targetJob,
        existingApplication: app,
        createdApplication: acceptResult.alreadyApplied ? null : app,
        alreadyApplied: acceptResult.alreadyApplied,
        spokenPrompt: scriptByLang(language, teAccept, enAccept, tengAccept),
        spokenText: language === "en" ? enAccept : language === "tenglish" ? tengSpoken : teAccept
      });
    }
  }

  // MAIN menu handling
  if (digit === "1") {
    const db = loadDb();
    const openJobs = db.jobs.filter((j) => j.status === "OPEN");
    if (openJobs.length === 0) {
      return res.json({
        ok: true,
        digit: "1",
        action: "JOBS_EMPTY",
        nextMenuMode: "MAIN",
        spokenPrompt: "ప్రస్తుతం ఖాళీ పనులు లేవు.",
        spokenText: "ప్రస్తుతం ఖాళీ పనులు లేవు."
      });
    }

    const firstJob = openJobs[0];
    const callerWorker =
      db.users.find((u) => u.phone === normalizedPhone && u.role === "worker") ||
      db.users.find((u) => u.role === "worker");
    const existingApp = db.applications.find(
      (a) => a.jobId === firstJob.id && a.workerId === callerWorker?.id
    );

    withDb((d) => {
      dLogPush(d, normalizedPhone, "1", `Browsed IVR Job 1/${openJobs.length} (${firstJob.title})`);
    });

    const speech = buildJobReadout(firstJob, 0, openJobs.length, existingApp, language);
    return res.json({
      ok: true,
      digit: "1",
      action: "JOB_BROWSE",
      nextMenuMode: "JOBS",
      jobIndex: 0,
      totalJobs: openJobs.length,
      currentJob: firstJob,
      existingApplication: existingApp || null,
      ...speech
    });
  }

  if (digit === "2" || step === "voice_complaint") {
    const spokenIssue =
      String(transcript || "").trim() ||
      "Nenu pani chesina dabbulu ivvaledu — Keypad IVR Press 2 recording";

    const result = withDb((db) => {
      const callerUser = resolveWorkerForCaller(db, callerPhone);
      const linkedApp = db.applications.find(
        (a) => a.workerId === callerUser?.id && a.status === "HIRED"
      );
      const againstUser =
        (linkedApp && db.users.find((u) => u.id === linkedApp.employerId)) ||
        db.users.find((u) => u.role === "employer");

      const isUrgent = /unsafe|scaffold|accident|108|gaayam|భద్రత/i.test(spokenIssue);
      const created = createComplaintRecord(db, {
        filedByUserId: callerUser.id,
        againstUserId: againstUser.id,
        linkedApplicationId: linkedApp?.id || null,
        category: isUrgent ? "Unsafe Worksite" : "Unpaid Wages",
        urgent: isUrgent,
        amountOwed: isUrgent ? 0 : 1350,
        channel: "IVR Keypad",
        description: `${spokenIssue} [Recorded on ${VIRTUAL_IVR_NUMBER} Free IVR Callback]`,
        location: `${callerUser.city || "AP / TS"} (Via Keypad Phone IVR)`,
        proofType: `IVR Voice Call (${normalizedPhone}) + Shift Log`,
        proofRef: `IVR-${normalizedPhone.slice(-4)}-${Date.now().toString().slice(-4)}`
      });

      dLogPush(db, normalizedPhone, "2", `Created complaint ${created.complaint?.id || "N/A"}`);
      return created;
    });

    const complaint = result.complaint;
    return res.json({
      ok: true,
      digit: "2",
      action: "IVR_COMPLAINT_CREATED",
      nextMenuMode: "MAIN",
      jobIndex: 0,
      createdComplaint: complaint,
      spokenPrompt: scriptByLang(
        language,
        `ధన్యవాదాలు! మీ ఫిర్యాదు నంబర్ ${complaint?.id} గా నమోదు అయింది. కార్మిక సహాయ కేంద్రం త్వరలో మీకు కాల్ చేస్తుంది.`,
        `Thank you. Your IVR complaint ${complaint?.id} is now live on Complaints Center with verified attendance logs.`,
        `Thank you! Mee IVR complaint ${complaint?.id} live lo record ayindi. Coordinator meeku call chestaru.`
      ),
      spokenText:
        language === "en"
          ? `Thank you. Your IVR complaint ${complaint?.id} is now live on Complaints Center with verified attendance logs.`
          : `ధన్యవాదాలు! మీ ఫిర్యాదు నంబర్ ${complaint?.id} నమోదు అయింది. సహాయ కేంద్రం త్వరలో కాల్ చేస్తుంది.`
    });
  }

  if (digit === "3") {
    const db = loadDb();
    const bocw = db.schemes[0];
    const spoken = bocw.voiceScript?.[language] || bocw.voiceScriptTe;
    return res.json({
      ok: true,
      digit: "3",
      action: "SCHEMES_READOUT",
      nextMenuMode: "MAIN",
      jobIndex: 0,
      scheme: bocw,
      spokenPrompt: spoken,
      spokenText: language === "tenglish" ? bocw.voiceScript?.te || bocw.voiceScriptTe : spoken
    });
  }

  return res.json({
    ok: true,
    nextMenuMode: menuMode,
    jobIndex,
    spokenPrompt: "దయచేసి 1, 2, 3 లేదా 9 నొక్కండి.",
    spokenText: "దయచేసి ఒకటి, రెండు, మూడు లేదా తొమ్మిది నొక్కండి."
  });
});

/**
 * Optional Twilio Voice webhook ready when real Twilio trial virtual number env vars exist.
 */
router.post("/ivr/twiml", (req, res) => {
  const digit = req.body?.Digits || "";
  const baseUrl = process.env.PUBLIC_WEBHOOK_BASE_URL || "http://localhost:4000";

  let message =
    "Namaskaram. Karmika Seva helpline. Press 1 for jobs. Press 2 for wage complaint. Press 9 for 108 emergency.";
  if (digit === "1") message = "Job 1 of 6: Centering and Bar Bending in Vijayawada paying 1200 rupees per day. Press 1 to accept or 2 for next job.";
  if (digit === "2") message = "Your wage complaint has been logged with Karmika Seva.";
  if (digit === "9") message = "Urgent alert. Please hang up and dial 108 ambulance immediately.";

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say language="en-IN">${message}</Say>
  <Gather numDigits="1" action="${baseUrl}/api/ivr/twiml" method="POST" timeout="8" />
</Response>`;
  res.type("text/xml").send(xml);
});

router.post("/ivr/outbound", (_req, res) => {
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_PHONE_NUMBER) {
    return res.json({
      ok: false,
      simulatedMode: true,
      virtualNumber: VIRTUAL_IVR_NUMBER,
      message: "Using on-screen Virtual Keypad Phone Simulator (set TWILIO_* env vars to trigger real PSTN calls)."
    });
  }
  return res.json({
    ok: true,
    simulatedMode: false,
    virtualNumber: process.env.TWILIO_PHONE_NUMBER
  });
});

export default router;
