// Generate sung Happy Birthday tracks with Gemini TTS and cache them under assets/songs/<id>/<slug>.wav.
// Existing files are never regenerated, so the free tier quota (10 requests/day/model) is spent only on new tracks.
//
// Env:
//   GEMINI_API_KEY    required
//   GEMINI_TTS_MODEL  default gemini-3.8-flash-tts
//   SONG_IDS          comma list of catalog ids (default: all entries with gemini_singing.enabled)
//   SONG_NAMES        comma list of names to render in addition to the generic version (default: none)
//   MAX_REQUESTS      budget for this run (default 10)
import fs from "node:fs";
import path from "node:path";

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) throw new Error("GEMINI_API_KEY is not set");
const MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
const MAX_REQUESTS = Number(process.env.MAX_REQUESTS || 10);
const list = (v) => (v || "").split(",").map((x) => x.trim()).filter(Boolean);

const catalog = JSON.parse(fs.readFileSync("data/languages.json", "utf8"));
const ids = list(process.env.SONG_IDS);
const names = ["", ...list(process.env.SONG_NAMES)];
const entries = catalog.filter((e) => e.gemini_singing?.enabled && (!ids.length || ids.includes(e.id)));

// Keep in sync with scripts/lyrics.py (song_slug / resolve_lines).
function songSlug(name) {
  if (!name.trim()) return "generic";
  const ascii = name.normalize("NFKD").replace(/[^\x00-\x7f]/g, "");
  const slug = ascii.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return slug || "u" + [...name.trim()].map((c) => c.codePointAt(0).toString(16)).join("-");
}
function stripName(t) {
  return t.replaceAll("{NAME}", "").replace(/\s+([,.!?，。！、])/g, "$1").replace(/([,，、])\s*([,，、.!?。！])/g, "$2").replace(/\s{2,}/g, " ").trim();
}
function songText(entry, name) {
  return entry.lyrics_lines
    .map((l) => (name.trim() ? l.native.replaceAll("{NAME}", name) : l.generic_native || stripName(l.native)))
    .join(" ");
}
function findAudio(node) {
  if (!node || typeof node !== "object") return null;
  if (typeof node.data === "string" && (node.type === "audio" || /audio/.test(node.mime_type || node.mimeType || ""))) return node.data;
  for (const v of Object.values(node)) { const f = findAudio(v); if (f) return f; }
  return null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Each country's own traditional birthday song (e.g. Las Mañanitas, Sto lat), not always "Happy Birthday".
function singingStyle(entry) {
  if (entry.gemini_singing.style) return entry.gemini_singing.style;
  const song = entry.song_title.split("(")[0].trim();
  return `Sing (do not speak) this using the traditional melody of the birthday song "${song}" exactly as it is sung in ${entry.country}, ` +
    `in tune and on rhythm, warm, festive and elegant, like a solo singer at a birthday celebration.`;
}

async function sing(entry, text) {
  const body = {
    model: MODEL,
    input: [{ type: "user_input", content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style: singingStyle(entry) }] }] }],
    response_format: { type: "audio", mime_type: "audio/wav", sample_rate: 24000 },
    generation_config: { speech_config: [{ voice: entry.gemini_singing.voice || "Kore" }] },
  };
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const data = findAudio(await res.json());
      if (!data) throw new Error("response contained no audio");
      return Buffer.from(data, "base64");
    }
    const err = (await res.text()).slice(0, 200);
    if (res.status === 429 && /per day/i.test(err)) throw Object.assign(new Error("daily quota exhausted"), { quota: true });
    if (res.status === 429 || res.status === 503) { console.log(`[retry] HTTP ${res.status} (${attempt})`); await sleep(30000 * attempt); continue; }
    throw new Error(`HTTP ${res.status}: ${err}`);
  }
  throw new Error("gave up after retries");
}

let used = 0, created = 0;
outer: for (const entry of entries) {
  for (const name of names) {
    const file = path.join("assets", "songs", entry.id, `${songSlug(name)}.wav`);
    if (fs.existsSync(file)) continue;
    if (used >= MAX_REQUESTS) { console.log(`[budget] reached ${MAX_REQUESTS} requests`); break outer; }
    used++;
    try {
      const audio = await sing(entry, songText(entry, name));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, audio);
      created++;
      console.log(`[ok] ${file}`);
    } catch (e) {
      console.log(`[fail] ${file}: ${e.message}`);
      if (e.quota) break outer;
    }
    await sleep(22000); // free tier: 3 requests per minute
  }
}
console.log(`[songs] created=${created} requests=${used} model=${MODEL}`);
