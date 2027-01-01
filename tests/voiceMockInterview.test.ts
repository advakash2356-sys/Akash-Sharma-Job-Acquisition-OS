import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolveInterviewerVoice, toWavBuffer, cleanTextForSpeech, TTS_MODEL_FALLBACK_ORDER } from "../server/ttsService.ts";
import { splitIntoSentences } from "../src/lib/voiceSentences.ts";
import { getVoicePreference, TINYASR_PACK_INFO } from "../src/lib/tinyasrSTT.ts";

test("voice mock interview: voluntary OFF by default, zero legacy Web Speech in voice files", () => {
  const pref = getVoicePreference();
  assert.equal(pref.enabled, false);
  assert.equal(pref.language, "en");
  assert.equal(TINYASR_PACK_INFO.en.sizeMb, 34);
  assert.equal(TINYASR_PACK_INFO.hi.sizeMb, 32);

  for (const file of [
    "src/components/VoiceInterview.tsx",
    "src/components/VoiceOptInBar.tsx",
    "src/pages/Prep.tsx",
    "src/lib/tinyasrSTT.ts",
  ]) {
    const src = readFileSync(file, "utf8");
    assert.ok(!/speechSynthesis|SpeechRecognition|webkitSpeechRecognition/.test(src), `Legacy Web Speech found in ${file}`);
  }
});

test("server TTS service: distinct stage voices, fallback order, and WAV wrapping", () => {
  assert.equal(TTS_MODEL_FALLBACK_ORDER[0], "gemini-3.8-flash-lite-tts");
  assert.equal(resolveInterviewerVoice("recruiter").voiceName, "Kore");
  assert.equal(resolveInterviewerVoice("hm").voiceName, "Charon");
  assert.equal(resolveInterviewerVoice("technical").voiceName, "Puck");
  assert.equal(resolveInterviewerVoice("final").voiceName, "Aoede");
  assert.equal(resolveInterviewerVoice("salary").voiceName, "Orus");

  // Raw PCM gets wrapped into RIFF WAVE
  const rawPcm = Buffer.alloc(480);
  const wav = toWavBuffer(rawPcm, "audio/L16;rate=24000;channels=1");
  assert.equal(wav.subarray(0, 4).toString("ascii"), "RIFF");
  assert.equal(wav.subarray(8, 12).toString("ascii"), "WAVE");
  assert.equal(wav.length, 44 + 480);

  // Already-WAV buffer passes through untouched
  const passthrough = toWavBuffer(wav, "audio/wav");
  assert.equal(passthrough.length, wav.length);

  assert.equal(cleanTextForSpeech("**Tell me** about _your_ role."), "Tell me about your role.");
});

test("interviewerVoice: splits sentences and merges short fragments", () => {
  const parts = splitIntoSentences("Great. Tell me about a contract you led at Gartner. What was the hardest clause?");
  assert.equal(parts.length, 2);
  assert.match(parts[0], /^Great. Tell me about a contract/);
  assert.equal(parts[1], "What was the hardest clause?");
});

test("TinyASR static assets and CSP headers are configured", () => {
  for (const asset of ["tinyasr.wasm", "tinyasr-relaxed.wasm", "worker.js", "capture-worklet.js", "LICENSE"]) {
    assert.ok(existsSync(`public/tinyasr/${asset}`), `Missing public/tinyasr/${asset}`);
  }
  const vj = JSON.parse(readFileSync("vercel.json", "utf8"));
  const csps: string[] = [];
  for (const rule of vj.headers || []) {
    for (const h of rule.headers || []) {
      if (h.key === "Content-Security-Policy") csps.push(h.value);
    }
  }
  assert.ok(csps.length >= 2);
  for (const csp of csps) {
    assert.ok(csp.includes("'wasm-unsafe-eval'"), "CSP must allow wasm-unsafe-eval for TinyASR");
    assert.ok(csp.includes("media-src 'self' blob:"), "CSP must allow blob: audio for Gemini TTS");
    assert.ok(csp.includes("https://huggingface.co"), "CSP must allow Hugging Face model downloads");
    assert.ok(csp.includes("img-src 'self' data: blob:;"), "CSP must preserve strict img-src");
  }
});
