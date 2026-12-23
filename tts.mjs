import fs from 'node:fs'; const data = fs.readFileSync('mix.wav').toString('base64');
for (const m of ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash']) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data } }, { text: 'This is the audio of a comedy short. Transcribe every spoken line exactly, with start and end seconds and a speaker label. Then list briefly: any cut-off or unintelligible words, whether music or effects mask the voices, any glitches, and how natural each voice sounds.' }] }] }) });
  const j = await r.json(), t = j.candidates?.[0]?.content?.parts?.map(p => p.text).join(''); console.log('EARS', m, r.status); if (t) { console.log(t); break; } console.log(JSON.stringify(j).slice(0, 200));
}
