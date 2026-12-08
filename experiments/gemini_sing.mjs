// Experiment: can Gemini TTS sing the traditional Happy Birthday melody? Generic lyrics, no names.
import fs from "node:fs";

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) throw new Error("GEMINI_API_KEY is not set");
const MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
const OUT = "out/gemini-sing";
fs.mkdirSync(OUT, { recursive: true });

const SONGS = {
  en: "Happy birthday to you, happy birthday to you, happy birthday, dear friend, happy birthday to you!",
  zh: "祝你生日快乐，祝你生日快乐，祝你生日快乐，祝你生日快乐！",
  ja: "ハッピーバースデー トゥー ユー、ハッピーバースデー トゥー ユー、ハッピーバースデー ディア フレンド、ハッピーバースデー トゥー ユー！",
  es: "Cumpleaños feliz, cumpleaños feliz, te deseamos todos, cumpleaños feliz.",
};
const STYLES = {
  a: "Sing (do not speak) this using the traditional Happy Birthday to You melody, in tune, slow and warm, like a cheerful solo singer at a birthday party.",
  b: "Singing voice, melodic and on pitch: the classic Happy Birthday song melody in 3/4 time, joyful and gentle, each syllable held on its note.",
};
const VOICES = ["Kore", "Puck"];

// Find base64 audio anywhere in the response (REST puts it under steps[]).
function findAudio(node) {
  if (!node || typeof node !== "object") return null;
  if (typeof node.data === "string" && (node.type === "audio" || /audio/.test(node.mime_type || node.mimeType || ""))) return node.data;
  for (const v of Object.values(node)) { const f = findAudio(v); if (f) return f; }
  return null;
}
async function call(body) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await call(body);
    if (res.status === 429 || res.status === 503) { console.log(`[retry] HTTP ${res.status}, attempt ${attempt}`); await new Promise((r) => setTimeout(r, 30000 * attempt)); continue; }
    return res;
  }
  throw new Error("gave up after retries");
}

const results = [];
const ONLY = (process.env.LANGS || "").split(",").map((x) => x.trim()).filter(Boolean);
for (const [lang, text] of Object.entries(SONGS)) {
  if (ONLY.length && !ONLY.includes(lang)) continue;
  for (const [sid, style] of Object.entries(STYLES)) {
    const voice = sid === "a" ? VOICES[0] : VOICES[1];
    const body = {
      model: MODEL,
      input: [{ type: "user_input", content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style }] }] }],
      response_format: { type: "audio", mime_type: "audio/wav", sample_rate: 24000 },
      generation_config: { speech_config: [{ voice }] },
    };
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const name = `${lang}_${sid}_${voice}.wav`;
    if (!res.ok) {
      const err = (await res.text()).slice(0, 300);
      console.log(`[fail] ${name}: HTTP ${res.status} ${err}`);
      results.push({ name, ok: false, status: res.status });
      continue;
    }
    const json = await res.json();
    const data = json.output_audio?.data ?? findAudio(json.steps) ?? findAudio(json);
    if (!data) fs.writeFileSync(`${OUT}/${name}.debug.json`, JSON.stringify(json, null, 2).slice(0, 4000));
    if (!data) { console.log(`[fail] ${name}: no audio in response keys=${Object.keys(json)}`); results.push({ name, ok: false }); continue; }
    fs.writeFileSync(`${OUT}/${name}`, Buffer.from(data, "base64"));
    console.log(`[ok] ${name}`);
    results.push({ name, ok: true });
    await new Promise((r) => setTimeout(r, 22000)); // free tier: 3 requests per minute
  }
}
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ model: MODEL, results }, null, 2));
if (!results.some((r) => r.ok)) process.exit(1);
