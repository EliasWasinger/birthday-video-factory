import fs from 'node:fs';
const ep = JSON.parse(fs.readFileSync('episode.json', 'utf8')), key = process.env.AZURE_SPEECH_KEY, reg = process.env.AZURE_SPEECH_REGION, gk = process.env.GEMINI_API_KEY;
const wait = ms => new Promise(r => setTimeout(r, ms)), esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
fs.mkdirSync('out/azure', { recursive: true }); fs.mkdirSync('out/gemini', { recursive: true });
const az = async () => {
  const list = await (await fetch(`https://${reg}.tts.speech.microsoft.com/cognitiveservices/voices/list`, { headers: { 'Ocp-Apim-Subscription-Key': key } })).json();
  const mx = list.filter(v => /^es-(MX|AR|US)/.test(v.Locale)); console.log(mx.map(v => `${v.ShortName}[${v.Gender[0]}]${v.StyleList ? '(' + v.StyleList + ')' : ''}`).join(' '));
  const cast = { nico: ['es-MX-JorgeNeural', 'cheerful', '+12%', '+12%'], clota: ['es-MX-BeatrizNeural', '', '-4%', '-2%'], zombi: ['es-MX-CecilioNeural', '', '-14%', '-22%'] };
  for (const l of ep.lines) {
    let [v, st, rate, pitch] = cast[l.who]; const info = mx.find(x => x.ShortName === v); if (!info) { console.log('missing', v); continue; }
    if (['n2', 'n5', 'n6', 'n8'].includes(l.id)) { rate = '+20%'; pitch = '+24%'; }
    let body = `<prosody rate="${rate}" pitch="${pitch}">${esc(l.text)}</prosody>`; if (st && info.StyleList?.includes(st)) body = `<mstts:express-as style="${st}">${body}</mstts:express-as>`;
    const r = await fetch(`https://${reg}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'tts' }, body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="es-MX"><voice name="${v}">${body}</voice></speak>` });
    if (!r.ok) { console.log('azure', l.id, r.status, await r.text()); await wait(4000); continue; }
    fs.writeFileSync(`out/azure/${l.id}.wav`, Buffer.from(await r.arrayBuffer())); await wait(400);
  }
};
const dig = o => { if (!o || typeof o !== 'object') return; if (typeof o.data === 'string' && (o.type === 'audio' || /audio/.test(o.mime_type || ''))) return o.data; for (const v of Object.values(o)) { const f = dig(v); if (f) return f; } };
const styles = {
  nico: ['Puck', 'Cartoon comedy acting in neutral Latin American Spanish. An over-excited young gamer, high energy, fast, very expressive. Lines about freezing, being on fire, and water are screamed in comic panic; "Ya no tengo frío" is relieved and smug. Leave a clear two-second silence between lines.'],
  clota: ['Kore', 'Cartoon comedy acting in neutral Latin American Spanish. An unimpressed older hen: completely deadpan, dry, flat and sarcastic, slightly bored, natural pace. Leave a clear two-second silence between lines.'],
  zombi: ['Charon', 'Cartoon comedy acting in neutral Latin American Spanish. A very deep, raspy, frozen zombie who is unexpectedly a polite, soft-spoken shop salesman. Leave a clear two-second silence between lines.'],
};
const gem = async () => { for (const who in styles) {
  const [voice, style] = styles[who], text = ep.lines.filter(l => l.who === who).map(l => l.text).join('\n\n');
  for (const model of ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', { method: 'POST', headers: { 'x-goog-api-key': gk, 'content-type': 'application/json' }, body: JSON.stringify({ model, input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }] }], response_format: { type: 'audio', mime_type: 'audio/wav', sample_rate: 24000 }, generation_config: { speech_config: [{ voice }] } }) });
    const b = await r.text(); if (r.ok) { const d = dig(JSON.parse(b)); if (d) { fs.writeFileSync(`out/gemini/${who}.wav`, Buffer.from(d, 'base64')); console.log('gemini', who, model, 'ok'); break; } }
    console.log('gemini', who, model, r.status, b.slice(0, 300));
  } await wait(21000);
} };
// Ear check: a separate Gemini model transcribes and judges each file.
const ears = async () => {
  const ms = (await (await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': gk } })).json()).models?.map(m => m.name.slice(7)) || []; console.log('models', ms.filter(m => /flash/.test(m)).join(' '));
  const model = ms.filter(m => /^gemini-[\d.]+-flash$/.test(m)).sort().at(-1); if (!model) return;
  for (const f of ['gemini/nico', 'gemini/clota', 'gemini/zombi']) { if (!fs.existsSync(`out/${f}.wav`)) continue;
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': gk, 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: fs.readFileSync(`out/${f}.wav`).toString('base64') } }, { text: 'Transcribe exactly what is said, one line per utterance with start and end seconds. Then in one sentence describe the acting, accent and any glitches.' }] }] }) });
    const j = await r.json(); console.log('EARS', f, model, r.status, j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || JSON.stringify(j).slice(0, 300)); }
};
const res = await Promise.allSettled([az(), gem()]); res.forEach(r => r.reason && console.log('FAILED', r.reason.message)); await ears().catch(e => console.log('ears', e.message));
