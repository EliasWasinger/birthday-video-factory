// Uploads one finished video: node tools/publish.mjs <id> <en|es> <private|unlisted|public> [--plan]
// Always declared made for kids: the series is directed to children and YouTube requires saying so.
// Extra audio languages cannot be uploaded through the API: they are added in YouTube Studio > Languages.
import fs from 'node:fs'; import { uploadVideo, call, API } from './youtube.mjs';
const [id, lang, privacy, plan] = process.argv.slice(2), m = JSON.parse(fs.readFileSync('data/meta.json', 'utf8'))[id], CODE = { en: 'en', es: 'es-419' }, file = `out/${id}-${lang}.mp4`, log = 'data/published.json', FOOT = { en: '\n\nOriginal characters and stories. Images, voices and music made with software and AI.', es: '\n\nPersonajes e historias originales. Imágenes, voces y música hechas con software e IA.' };
if (!m?.[lang] || !CODE[lang]) throw Error('no metadata for ' + id + ' ' + lang); if (!['private', 'unlisted', 'public'].includes(privacy)) throw Error('bad privacy');
const snippet = { title: m[lang].title, description: m[lang].description + FOOT[lang], tags: m.tags[lang], categoryId: '1', defaultLanguage: CODE[lang], defaultAudioLanguage: CODE[lang] }, status = { privacyStatus: privacy, selfDeclaredMadeForKids: true, containsSyntheticMedia: false, embeddable: true, license: 'youtube' };
if (snippet.title.length > 100 || /[<>]/.test(snippet.title + snippet.description)) throw Error('bad title or description');
if (plan) console.log(JSON.stringify({ file, snippet, status }, null, 1));
else { if (!fs.existsSync(file)) throw Error('missing ' + file); const done = fs.existsSync(log) ? JSON.parse(fs.readFileSync(log, 'utf8')) : {}; if (done[`${id}-${lang}`]) throw Error('already uploaded: ' + done[`${id}-${lang}`]);
  // A run can die after the upload, so look for the same title among the latest uploads first.
  const ch = (await call('GET', `${API}/channels?part=contentDetails,snippet&mine=true`, null, 'channel')).items[0], want = process.env.CHANNEL_TITLE || 'Tilonga'; if (!ch.snippet.title.includes(want)) throw Error(`the credentials belong to another channel (${ch.snippet.title})`);
  let last = { items: [] }; try { last = await call('GET', `${API}/playlistItems?part=snippet&maxResults=50&playlistId=${ch.contentDetails.relatedPlaylists.uploads}`, null, 'uploads'); } catch (e) { if (!/404/.test(e.message)) throw e; } if (last.items.some(v => v.snippet.title === snippet.title)) throw Error('a video with this title is already on the channel');
  const v = await uploadVideo(file, snippet, status); done[`${id}-${lang}`] = v.id || v; fs.writeFileSync(log, JSON.stringify(done, null, 1)); console.log('uploaded https://youtu.be/' + (v.id || v), privacy); }
