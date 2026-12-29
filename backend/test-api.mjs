import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Isolate test database completely from runtime-db.json
const tempDbPath = path.join(os.tmpdir(), `karmika-test-${Date.now()}.json`);
process.env.KARMIKA_DB_PATH = tempDbPath;

const { createApp } = await import("./src/server.js");
const { extractSpokenDigits } = await import("./src/services/numberParser.js");

const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});

const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

async function req(route, { method = "GET", body } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

try {
  // 0. Spoken digit parser checks (Telugu words, English words, Telugu numerals, double)
  assert.equal(
    extractSpokenDigits("తొమ్మిది ఎనిమిది నాలుగు ఎనిమిది సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు"),
    "9848012345"
  );
  assert.equal(
    extractSpokenDigits("double nine eight four zero double one two three four"),
    "9984011234"
  );
  assert.equal(extractSpokenDigits("౯౮౪౮౦౧౨౩౪౫"), "9848012345");

  // 1. Health check & reset
  const health = await req("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  // 2. OTP Auth flow (Worker + Employer)
  const otpRes = await req("/api/auth/send-otp", {
    method: "POST",
    body: { phone: "9848012345", role: "worker", state: "AP" }
  });
  assert.equal(otpRes.status, 200);
  assert.equal(otpRes.data.demoOtp, "1234");
  assert.ok(otpRes.data.spokenPrompt?.te && /[\u0c00-\u0c7f]/.test(otpRes.data.spokenPrompt.te));

  const loginWorker = await req("/api/auth/verify-otp", {
    method: "POST",
    body: { phone: "9848012345", otp: "1234", role: "worker", state: "AP" }
  });
  assert.equal(loginWorker.status, 200);
  assert.equal(loginWorker.data.user.id, "w-ramesh");

  // 3. Job Post -> Apply -> Hire (generates 4-digit PIN) -> Check-In
  const jobCreate = await req("/api/jobs", {
    method: "POST",
    body: {
      employerId: "e-srisai",
      title: "Guntur Slab Shuttering",
      trade: "Centering",
      state: "AP",
      city: "Guntur",
      location: "Brodipet 2nd Line, Guntur, AP",
      lat: 16.3067,
      lng: 80.4365,
      dailyPay: 1250,
      payoutSchedule: "Daily 6 PM Cash",
      workDetails: "Roof slab shuttering · 8 AM–5 PM · 5 days",
      qualifications: "2+ yrs centering experience",
      workersNeeded: 4
    }
  });
  assert.equal(jobCreate.status, 201);
  const newJobId = jobCreate.data.job.id;

  const applyRes = await req(`/api/jobs/${newJobId}/apply`, {
    method: "POST",
    body: { workerId: "w-lakshmi" }
  });
  assert.equal(applyRes.status, 201);
  const newAppId = applyRes.data.application.id;

  const hireRes = await req(`/api/applications/${newAppId}/hire`, {
    method: "PATCH"
  });
  assert.equal(hireRes.status, 200);
  assert.equal(hireRes.data.application.status, "HIRED");
  const checkInPin = hireRes.data.application.checkInPin;
  assert.match(checkInPin, /^\d{4}$/);

  const badCheckin = await req(`/api/applications/${newAppId}/checkin`, {
    method: "POST",
    body: { pin: "0000" }
  });
  assert.equal(badCheckin.status, 400);

  const goodCheckin = await req(`/api/applications/${newAppId}/checkin`, {
    method: "POST",
    body: { pin: checkInPin }
  });
  assert.equal(goodCheckin.status, 200);
  assert.equal(goodCheckin.data.application.checkedInShifts.length, 1);

  // 4. Two-Way Legitimacy Gate
  const unlinkedFail = await req("/api/complaints", {
    method: "POST",
    body: {
      filedByUserId: "w-lakshmi",
      againstUserId: "e-deccan",
      category: "Unpaid Wages",
      description: "Fake claim with no contract"
    }
  });
  assert.equal(unlinkedFail.status, 400);

  const walkinSafety = await req("/api/complaints", {
    method: "POST",
    body: {
      filedByUserId: "w-lakshmi",
      againstUserId: "e-deccan",
      category: "Unsafe Worksite",
      description: "No safety net on 4th floor"
    }
  });
  assert.equal(walkinSafety.status, 201);
  assert.equal(walkinSafety.data.complaint.urgent, true);
  assert.equal(walkinSafety.data.complaint.legitimacy.badge, "WALKIN_SAFETY_ALERT");

  const profilesBefore = await req("/api/profiles?userId=e-deccan");
  const scoreBefore = profilesBefore.data.profiles[0].onTimePayScore;

  const linkedWorkerComplaint = await req("/api/complaints", {
    method: "POST",
    body: {
      filedByUserId: "w-ramesh",
      againstUserId: "e-deccan",
      linkedApplicationId: "app-1",
      category: "Unpaid Wages",
      amountOwed: 950,
      description: "Balance ₹950 held from Wednesday shift"
    }
  });
  assert.equal(linkedWorkerComplaint.status, 201);
  assert.equal(linkedWorkerComplaint.data.complaint.direction, "WORKER_TO_EMPLOYER");
  assert.equal(linkedWorkerComplaint.data.complaint.legitimacy.badge, "HIGH_CONFIDENCE");
  assert.equal(linkedWorkerComplaint.data.complaint.legitimacy.scoreImpactHeld, true);

  const profilesAfterFiling = await req("/api/profiles?userId=e-deccan");
  assert.equal(profilesAfterFiling.data.profiles[0].onTimePayScore, scoreBefore);

  const replyRes = await req(`/api/complaints/${linkedWorkerComplaint.data.complaint.id}/reply`, {
    method: "POST",
    body: {
      respondentUserId: "e-deccan",
      statement: "Paid ₹950 via PhonePe UPI on Thursday evening.",
      proofRef: "UTR4098237165"
    }
  });
  assert.equal(replyRes.status, 200);
  assert.equal(replyRes.data.complaint.legitimacy.badge, "NEEDS_COUNTER_PROOF");

  const falseNoShow = await req("/api/complaints", {
    method: "POST",
    body: {
      filedByUserId: "e-srisai",
      againstUserId: "w-lakshmi",
      linkedApplicationId: newAppId,
      category: "Confirmed No-Show",
      description: "Claiming worker never reported"
    }
  });
  assert.equal(falseNoShow.status, 201);
  assert.equal(falseNoShow.data.complaint.direction, "EMPLOYER_TO_WORKER");
  assert.equal(falseNoShow.data.complaint.legitimacy.badge, "FLAGGED_UNVERIFIED");

  const srisaiBefore = (await req("/api/profiles?userId=e-srisai")).data.profiles[0];
  const triageDismiss = await req(`/api/complaints/${falseNoShow.data.complaint.id}/triage`, {
    method: "PATCH",
    body: { action: "dismiss_false", coordinatorNote: "Worker had 1 verified PIN check-in." }
  });
  assert.equal(triageDismiss.status, 200);
  assert.equal(triageDismiss.data.complaint.status, "Dismissed");
  const srisaiAfter = (await req("/api/profiles?userId=e-srisai")).data.profiles[0];
  assert.equal(srisaiAfter.falseClaimsCount, srisaiBefore.falseClaimsCount + 1);

  // 5. Guided Voice Login + Trilingual Voice Agent Assertions
  const loginHelpTe = await req("/api/voice/agent", {
    method: "POST",
    body: {
      utterance: "నాకు లాగిన్ అవ్వడం రాదు",
      language: "te",
      isAuthenticated: false,
      loginStep: "phone"
    }
  });
  assert.equal(loginHelpTe.status, 200);
  assert.equal(loginHelpTe.data.action, "PROMPT_VOICE_LOGIN");
  assert.match(loginHelpTe.data.reply, /[\u0c00-\u0c7f]/);

  const partialPhone = await req("/api/voice/agent", {
    method: "POST",
    body: {
      utterance: "98480",
      language: "te",
      isAuthenticated: false,
      loginStep: "phone"
    }
  });
  assert.equal(partialPhone.status, 200);
  assert.equal(partialPhone.data.action, "FILL_PARTIAL_PHONE");
  assert.equal(partialPhone.data.slots.partialPhone, "98480");

  const spokenPhoneTe = await req("/api/voice/agent", {
    method: "POST",
    body: {
      utterance: "నేను కార్మికుడిని తొమ్మిది ఎనిమిది నాలుగు ఎనిమిది సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు",
      language: "te",
      isAuthenticated: false,
      loginStep: "phone"
    }
  });
  assert.equal(spokenPhoneTe.status, 200);
  assert.equal(spokenPhoneTe.data.action, "FILL_PHONE_AND_SEND_OTP");
  assert.equal(spokenPhoneTe.data.slots.phone, "9848012345");
  assert.equal(spokenPhoneTe.data.slots.role, "worker");

  const jobSearchTe = await req("/api/voice/agent", {
    method: "POST",
    body: {
      utterance: "విజయవాడలో సెంటరింగ్ పని ఉందా?",
      language: "te",
      role: "worker",
      isAuthenticated: true
    }
  });
  assert.equal(jobSearchTe.status, 200);
  assert.equal(jobSearchTe.data.action, "NAVIGATE_AND_FILTER_JOBS");
  assert.equal(jobSearchTe.data.slots.city, "Vijayawada");
  assert.equal(jobSearchTe.data.slots.trade, "Centering");
  assert.match(jobSearchTe.data.spokenText, /[\u0c00-\u0c7f]/);
  assert.ok(!/[A-Za-z]{4,}/.test(jobSearchTe.data.spokenText));

  const jobSearchEn = await req("/api/voice/agent", {
    method: "POST",
    body: {
      utterance: "Any centering jobs in Vijayawada?",
      language: "en",
      role: "worker",
      isAuthenticated: true
    }
  });
  assert.equal(jobSearchEn.status, 200);
  assert.ok(!/[\u0c00-\u0c7f]/.test(jobSearchEn.data.reply));

  const tenglishReply = await req("/api/voice/agent", {
    method: "POST",
    body: {
      utterance: "BOCW card documents enti?",
      language: "tenglish",
      role: "worker",
      isAuthenticated: true
    }
  });
  assert.equal(tenglishReply.status, 200);
  assert.match(tenglishReply.data.spokenText, /[\u0c00-\u0c7f]/);

  const voiceComplaint = await req("/api/voice/agent", {
    method: "POST",
    body: {
      utterance: "Nenu pani chesina dabbulu ivvaledu",
      language: "tenglish",
      role: "worker",
      userId: "w-ramesh",
      isAuthenticated: true,
      autoExecute: true
    }
  });
  assert.equal(voiceComplaint.status, 200);
  assert.equal(voiceComplaint.data.action, "AUTO_CREATE_COMPLAINT");
  assert.ok(voiceComplaint.data.createdComplaint?.id);

  // 6. Virtual IVR Keypad Simulator (Interactive Jobs Browse -> Next -> Accept -> Main Menu + Complaint)
  const ivrJobs1 = await req("/api/ivr/simulate", {
    method: "POST",
    body: {
      step: "dtmf",
      menuMode: "MAIN",
      digit: "1",
      callerPhone: "9848099887",
      language: "te"
    }
  });
  assert.equal(ivrJobs1.status, 200);
  assert.equal(ivrJobs1.data.action, "JOB_BROWSE");
  assert.equal(ivrJobs1.data.nextMenuMode, "JOBS");
  assert.equal(ivrJobs1.data.jobIndex, 0);
  assert.ok(ivrJobs1.data.totalJobs >= 7);
  assert.equal(ivrJobs1.data.currentJob.id, newJobId);

  const ivrJobsNext = await req("/api/ivr/simulate", {
    method: "POST",
    body: {
      step: "dtmf",
      menuMode: "JOBS",
      jobIndex: 0,
      digit: "2",
      callerPhone: "9848099887",
      language: "en"
    }
  });
  assert.equal(ivrJobsNext.status, 200);
  assert.equal(ivrJobsNext.data.action, "JOB_NEXT");
  assert.equal(ivrJobsNext.data.jobIndex, 1);
  assert.equal(ivrJobsNext.data.currentJob.id, "job-1");

  const ivrJobAccept = await req("/api/ivr/simulate", {
    method: "POST",
    body: {
      step: "dtmf",
      menuMode: "JOBS",
      jobIndex: 2,
      digit: "1",
      callerPhone: "9848099887",
      language: "te"
    }
  });
  assert.equal(ivrJobAccept.status, 200);
  assert.equal(ivrJobAccept.data.action, "IVR_JOB_ACCEPTED");
  assert.equal(ivrJobAccept.data.createdApplication?.channel, "IVR Keypad");
  assert.equal(ivrJobAccept.data.createdApplication?.jobId, "job-2");

  const lakshmiApps = await req("/api/applications?workerId=w-lakshmi");
  assert.ok(lakshmiApps.data.applications.some((a) => a.jobId === "job-2" && a.channel === "IVR Keypad"));

  const ivrBackMain = await req("/api/ivr/simulate", {
    method: "POST",
    body: {
      step: "dtmf",
      menuMode: "JOBS",
      jobIndex: 2,
      digit: "0",
      language: "te"
    }
  });
  assert.equal(ivrBackMain.status, 200);
  assert.equal(ivrBackMain.data.nextMenuMode, "MAIN");

  const ivrRes = await req("/api/ivr/simulate", {
    method: "POST",
    body: {
      step: "dtmf",
      menuMode: "MAIN",
      digit: "2",
      callerPhone: "9848012345",
      transcript: "Padma Builders supervisor did not pay ₹1200",
      language: "te"
    }
  });
  assert.equal(ivrRes.status, 200);
  assert.equal(ivrRes.data.action, "IVR_COMPLAINT_CREATED");
  assert.equal(ivrRes.data.createdComplaint.channel, "IVR Keypad");

  // 7. Live TTS Verification if external TTS is requested (--verify-live-tts)
  if (process.argv.includes("--verify-live-tts")) {
    for (const [lang, expectedCode, text] of [
      ["te", "te-IN", "నమస్కారం! విజయవాడలో సెంటరింగ్ పని ఉంది."],
      ["en", "en-IN", "Welcome to Karmika Seva."],
      ["tenglish", "te-IN", "నమస్కారం! మీ ఫోన్ నంబర్ చెప్పండి."]
    ]) {
      const tts = await req("/api/voice/tts", {
        method: "POST",
        body: { text, spokenText: text, language: lang }
      });
      assert.equal(tts.status, 200);
      assert.equal(tts.data.ok, true);
      assert.equal(tts.data.languageCode, expectedCode);
      const byteLen = Buffer.from(tts.data.audioBase64, "base64").byteLength;
      assert.ok(byteLen > 2000, `Expected real audio bytes for ${lang}, got ${byteLen}`);
      console.log(`TTS [${lang}] -> ${tts.data.provider} (${tts.data.languageCode}, ${byteLen} bytes)`);
    }
  }

  console.log("ALL BACKEND API, VOICE LANGUAGE & LEGITIMACY ASSERTIONS PASSED!");
} finally {
  server.close();
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
}
