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

const results = [];
for (const [lang, text] of Object.entries(SONGS)) {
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
    const data = json.output_audio?.data ?? json.outputAudio?.data;
    if (!data) { console.log(`[fail] ${name}: no audio in response keys=${Object.keys(json)}`); results.push({ name, ok: false }); continue; }
    fs.writeFileSync(`${OUT}/${name}`, Buffer.from(data, "base64"));
    console.log(`[ok] ${name}`);
    results.push({ name, ok: true });
    await new Promise((r) => setTimeout(r, 7000)); // stay well under free-tier rate limits
  }
}
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ model: MODEL, results }, null, 2));
if (!results.some((r) => r.ok)) process.exit(1);
