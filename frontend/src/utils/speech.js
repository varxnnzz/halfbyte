import { apiFetch } from "./api.js";

let activeAudio = null;
let cachedSarvamStatus = null;

const TE_DIGIT_MAP = {
  "౦": "0",
  "౧": "1",
  "౨": "2",
  "౩": "3",
  "౪": "4",
  "౫": "5",
  "౬": "6",
  "౭": "7",
  "౮": "8",
  "౯": "9"
};

const WORD_DIGIT_MAP = {
  zero: "0",
  oh: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  sunna: "0",
  okati: "1",
  rendu: "2",
  moodu: "3",
  mudu: "3",
  naalugu: "4",
  nalugu: "4",
  aidu: "5",
  ayidu: "5",
  aaru: "6",
  edu: "7",
  yedu: "7",
  enimidi: "8",
  tommidi: "9",
  "సున్నా": "0",
  "జీరో": "0",
  "ఒకటి": "1",
  "రెండు": "2",
  "మూడు": "3",
  "నాలుగు": "4",
  "ఐదు": "5",
  "ఆరు": "6",
  "ఏడు": "7",
  "ఎనిమిది": "8",
  "తొమ్మిది": "9"
};

const MULTIPLIER_WORDS = { double: 2, "డబుల్": 2, triple: 3, "ట్రిపుల్": 3 };

/**
 * Extracts phone or OTP digits from spoken Telugu/English words or numerals.
 */
export function extractSpokenDigitsClient(rawText = "") {
  let text = String(rawText || "");
  for (const [k, v] of Object.entries(TE_DIGIT_MAP)) {
    text = text.replaceAll(k, v);
  }
  const tokens = text
    .toLowerCase()
    .replace(/[-,+().:/]/g, " ")
    .match(/[0-9]+|[a-z]+|[\u0c00-\u0c7f]+/gi);
  if (!tokens) return "";

  let out = "";
  let mult = 1;
  for (const tok of tokens) {
    if (MULTIPLIER_WORDS[tok]) {
      mult = MULTIPLIER_WORDS[tok];
      continue;
    }
    if (/^\d+$/.test(tok)) {
      out += tok;
      mult = 1;
    } else if (WORD_DIGIT_MAP[tok] !== undefined) {
      out += WORD_DIGIT_MAP[tok].repeat(mult);
      mult = 1;
    } else {
      mult = 1;
    }
  }
  return out;
}

async function isSarvamSttActive() {
  if (cachedSarvamStatus !== null) return cachedSarvamStatus;
  try {
    const res = await apiFetch("/api/voice/status");
    cachedSarvamStatus = Boolean(res?.sarvamConfigured);
  } catch {
    cachedSarvamStatus = false;
  }
  return cachedSarvamStatus;
}

/**
 * Stops any ongoing server audio or browser speech playback cleanly.
 */
export function stopSpeaking() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio = null;
    } catch {}
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

async function getVoicesSafe() {
  const synth = window.speechSynthesis;
  let voices = synth.getVoices();
  if (voices.length > 0) return voices;
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 250);
    synth.onvoiceschanged = () => {
      clearTimeout(timer);
      resolve();
    };
  });
  return synth.getVoices();
}

/**
 * Speaks Telugu, Tenglish, or English via Sarvam Bulbul TTS -> server neural Indic TTS ->
 * strict language-matched Web Speech API fallback (never falling back to English voice for Telugu).
 */
export async function speakText(text, language = "te", options = {}) {
  const displayText = String(text || "").trim();
  const spokenText = String(options.spokenText || displayText).trim();
  if (!spokenText || typeof window === "undefined") return { provider: "none" };
  stopSpeaking();

  try {
    const ttsRes = await apiFetch("/api/voice/tts", {
      method: "POST",
      body: { text: displayText, spokenText, language }
    });
    if (ttsRes?.ok && ttsRes?.audioBase64) {
      const mime = ttsRes.mimeType || "audio/mpeg";
      const audio = new Audio(`data:${mime};base64,${ttsRes.audioBase64}`);
      activeAudio = audio;
      await audio.play();
      return {
        provider: ttsRes.provider || "server-tts",
        languageCode: ttsRes.languageCode || (language === "en" ? "en-IN" : "te-IN")
      };
    }
  } catch {
    // Offline browser fallback below
  }

  if ("speechSynthesis" in window) {
    const synth = window.speechSynthesis;
    const voices = await getVoicesSafe();
    const utterance = new SpeechSynthesisUtterance(spokenText);

    if (language === "en") {
      utterance.lang = "en-IN";
      const enVoice =
        voices.find((v) => v.lang.toLowerCase() === "en-in") ||
        voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (enVoice) utterance.voice = enVoice;
    } else {
      utterance.lang = "te-IN";
      // Strictly match Telugu voices only; never bind an English voice to Telugu script
      const teVoice = voices.find((v) => v.lang.toLowerCase().startsWith("te"));
      if (!teVoice) {
        return { provider: "offline-no-telugu-os-voice", languageCode: "te-IN" };
      }
      utterance.voice = teVoice;
    }

    utterance.rate = 0.96;
    synth.speak(utterance);
    return { provider: "browser-speech-synthesis", languageCode: utterance.lang };
  }

  return { provider: "silent-text" };
}

/**
 * Reliable mic capture without dual-stream contention:
 * - Uses SpeechRecognition (continuous + interim + 1800ms pause grace) when Sarvam key is not active
 * - Uses MediaRecorder -> /api/voice/stt cleanly when Sarvam Saaras key is configured
 * Returns a cleanup fn with an attached `.submitNow()` method for tap-to-finish control.
 */
export function startVoiceCapture({
  language = "te",
  onInterim,
  onResult,
  onError,
  onStatusChange
}) {
  if (typeof window === "undefined") {
    onError?.("Voice capture unavailable in this environment.");
    const noop = () => {};
    noop.submitNow = () => {};
    return noop;
  }

  let cancelled = false;
  let finished = false;
  let recognition = null;
  let mediaRecorder = null;
  let audioStream = null;
  let silenceTimer = null;
  let finalText = "";
  let latestCombined = "";
  const chunks = [];

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  const clearTimers = () => {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  };

  const cleanup = () => {
    clearTimers();
    if (recognition) {
      try {
        recognition.onend = null;
        recognition.abort();
      } catch {}
      recognition = null;
    }
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try { mediaRecorder.stop(); } catch {}
    }
    if (audioStream) {
      audioStream.getTracks().forEach((t) => t.stop());
      audioStream = null;
    }
  };

  const finishOnce = (transcript, provider) => {
    if (finished || cancelled) return;
    finished = true;
    cleanup();
    onStatusChange?.("idle");
    onResult?.(transcript, provider);
  };

  const submitCapturedOrStop = () => {
    if (finished || cancelled) return;
    if (mediaRecorder && mediaRecorder.state === "recording") {
      try { mediaRecorder.stop(); } catch {}
      return;
    }
    const text = (latestCombined || finalText).trim();
    if (text) {
      finishOnce(text, "browser-speech-recognition");
    } else {
      cancelled = true;
      cleanup();
      onStatusChange?.("idle");
      onError?.(
        language === "te"
          ? "మాట వినిపించలేదు — మళ్ళీ నొక్కి స్పష్టంగా మాట్లాడండి లేదా దిగువ చిప్ నొక్కండి."
          : "Did not catch speech — tap the mic again and speak clearly, or tap a demo chip below."
      );
    }
  };

  onStatusChange?.("listening");

  const startBrowserRecognition = () => {
    if (!SpeechRecognition) {
      onStatusChange?.("idle");
      onError?.(
        "Live microphone speech recognition requires Chrome/Edge. Tap any Telugu/English chip below or type."
      );
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = language === "en" ? "en-IN" : "te-IN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let interim = "";
      let nextFinal = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        const piece = res[0]?.transcript || "";
        if (res.isFinal) {
          nextFinal += `${piece} `;
        } else {
          interim += piece;
        }
      }
      finalText = nextFinal.trim();
      latestCombined = `${finalText} ${interim}`.trim();
      onInterim?.(latestCombined);

      clearTimers();
      silenceTimer = setTimeout(() => {
        if (!finished && !cancelled && latestCombined) {
          finishOnce(latestCombined, "browser-speech-recognition");
        }
      }, 1800);
    };

    recognition.onerror = (event) => {
      if (finished || cancelled) return;
      if (event.error === "no-speech" && latestCombined) {
        finishOnce(latestCombined, "browser-speech-recognition");
        return;
      }
      cleanup();
      onStatusChange?.("idle");
      onError?.(
        event.error === "not-allowed"
          ? "Microphone permission denied in browser — allow mic access or tap a phrase chip below."
          : "Could not hear clear speech — tap the mic again or tap a phrase chip below."
      );
    };

    recognition.onend = () => {
      if (!finished && !cancelled) {
        const text = (latestCombined || finalText).trim();
        if (text) {
          finishOnce(text, "browser-speech-recognition");
        } else {
          onStatusChange?.("idle");
        }
      }
    };

    try {
      recognition.start();
    } catch {
      onStatusChange?.("idle");
      onError?.("Could not start microphone — tap a phrase chip or type below.");
    }
  };

  isSarvamSttActive().then((useSarvam) => {
    if (cancelled || finished) return;
    if (useSarvam && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          if (cancelled || finished) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          audioStream = stream;
          mediaRecorder = new MediaRecorder(stream);
          mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) chunks.push(e.data);
          };
          mediaRecorder.onstop = async () => {
            if (cancelled || finished || chunks.length === 0) {
              startBrowserRecognition();
              return;
            }
            const blob = new Blob(chunks, { type: "audio/webm" });
            try {
              const form = new FormData();
              form.append("audio", blob, "recording.webm");
              form.append("language", language);
              const sttRes = await apiFetch("/api/voice/stt", { method: "POST", body: form });
              if (sttRes?.ok && sttRes?.transcript) {
                finishOnce(sttRes.transcript, sttRes.provider || "sarvam-saaras");
                return;
              }
            } catch {}
            cleanup();
            onStatusChange?.("idle");
            onError?.("Sarvam STT could not transcribe — try again or type below.");
          };
          mediaRecorder.start();
          silenceTimer = setTimeout(() => {
            if (mediaRecorder && mediaRecorder.state === "recording") {
              mediaRecorder.stop();
            }
          }, 5000);
        })
        .catch(() => startBrowserRecognition());
    } else {
      startBrowserRecognition();
    }
  });

  const controller = () => {
    cancelled = true;
    cleanup();
    onStatusChange?.("idle");
  };
  controller.submitNow = submitCapturedOrStop;
  return controller;
}

const DTMF_FREQS = {
  "1": [697, 1209],
  "2": [697, 1336],
  "3": [697, 1477],
  "4": [770, 1209],
  "5": [770, 1336],
  "6": [770, 1477],
  "7": [852, 1209],
  "8": [852, 1336],
  "9": [852, 1477],
  "*": [941, 1209],
  "0": [941, 1336],
  "#": [941, 1477]
};

export function playDtmfTone(digit, durationMs = 170) {
  const freqs = DTMF_FREQS[String(digit)];
  if (!freqs || typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const gain = ctx.createGain();
    gain.gain.value = 0.08;
    gain.connect(ctx.destination);

    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      osc.connect(gain);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000);
    });

    setTimeout(() => {
      try { ctx.close(); } catch {}
    }, durationMs + 50);
  } catch {}
}
