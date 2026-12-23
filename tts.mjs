// Gemini TTS: one take per character, cast and acting notes come from episode.json.
// If mix.wav is present instead, transcribes it as an ear check.
import fs from 'node:fs';
const H = { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' }, API = 'https://generativelanguage.googleapis.com/v1beta/', wait = ms => new Promise(r => setTimeout(r, ms));
const dig = o => { if (!o || typeof o !== 'object') return; if (typeof o.data === 'string' && (o.type === 'audio' || /audio/.test(o.mime_type || ''))) return o.data; for (const v of Object.values(o)) { const f = dig(v); if (f) return f; } };
const listen = async (file, prompt) => { for (const m of ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash']) {
  const r = await fetch(`${API}models/${m}:generateContent`, { method: 'POST', headers: H, body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: fs.readFileSync(file).toString('base64') } }, { text: prompt }] }] }) });
  const j = await r.json(), t = j.candidates?.[0]?.content?.parts?.map(p => p.text).join(''); console.log('EARS', file, m, r.status); if (t) return console.log(t); } };
fs.mkdirSync('out', { recursive: true });
if (fs.existsSync('mix.wav')) await listen('mix.wav', 'This is the audio of a comedy short. Transcribe every spoken line exactly, with start and end seconds and a speaker label. Then list briefly: any cut-off or unintelligible words, whether music or effects mask the voices, any glitches, and how natural each voice sounds.');
else {
  const ep = JSON.parse(fs.readFileSync('episode.json', 'utf8')); let failed = 0;
  await Promise.all(Object.entries(ep.cast).map(async ([who, [voice, style]], i) => {
    await wait(i < 3 ? 0 : 62000); // free tier: 3 requests per minute
    const text = ep.lines.filter(l => l.who === who).map(l => l.text).join('\n\n');
    for (const model of ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']) {
      const r = await fetch(API + 'interactions', { method: 'POST', headers: H, body: JSON.stringify({ model, input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }] }], response_format: { type: 'audio', mime_type: 'audio/wav', sample_rate: 24000 }, generation_config: { speech_config: [{ voice }] } }) });
      const b = await r.text(), d = r.ok && dig(JSON.parse(b)); if (d) { fs.writeFileSync(`out/${who}.wav`, Buffer.from(d, 'base64')); console.log('EARS tts', who, model, 'ok'); return; }
      console.log('EARS tts', who, model, r.status, b.slice(0, 250));
    } failed++;
  }));
  if (failed) process.exitCode = 1;
}
