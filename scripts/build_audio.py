"""Generate spoken TTS via official Azure Speech F0 or Gemini 2.5 Flash TTS, synthesize MIDI, and mix at -14 LUFS."""

import json
import os
import subprocess
import wave
from pathlib import Path
from xml.sax.saxutils import escape

from midi_builder import MELODIES, generate_midi

SOUNDFONT_CANDIDATES = [
    "/usr/share/sounds/sf2/FluidR3_GM.sf2",
    "/usr/share/sounds/sf2/default-GM.sf2",
    "/usr/share/soundfonts/default.sf2",
]


def _escape_ssml_text(text: str) -> str:
    return escape(text)


def _run(cmd: list[str]) -> str:
    proc = subprocess.run(cmd, check=True, capture_output=True, text=True)
    return proc.stdout.strip()


def _probe_duration(media_path: Path) -> float:
    out = _run([
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(media_path),
    ])
    return float(out)


def _synthesize_azure(text: str, entry: dict, out_wav: Path) -> None:
    import azure.cognitiveservices.speech as speechsdk

    key = os.environ["AZURE_SPEECH_KEY"]
    region = os.environ["AZURE_SPEECH_REGION"]
    speech_config = speechsdk.SpeechConfig(subscription=key, region=region)
    audio_config = speechsdk.audio.AudioOutputConfig(filename=str(out_wav))
    synthesizer = speechsdk.SpeechSynthesizer(speech_config=speech_config, audio_config=audio_config)

    voice = entry["azure_tts_voice"]
    rate = entry.get("tts_rate", "-5%")
    lang_tag = entry["id"]
    safe_text = _escape_ssml_text(text)
    ssml = (
        f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{lang_tag}">'
        f'<voice name="{voice}"><prosody rate="{rate}">{safe_text}</prosody></voice></speak>'
    )
    result = synthesizer.speak_ssml_async(ssml).get()
    if result.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
        details = getattr(result, "cancellation_details", None)
        raise RuntimeError(f"Azure Speech failed: {result.reason} {getattr(details, 'error_details', '')}")


def _synthesize_gemini(text: str, entry: dict, out_wav: Path) -> None:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    prompt = (
        f"Speak warmly, joyfully, and clearly in {entry['language']} ({entry['country']}) "
        f"as a family birthday greeting: {text}"
    )
    response = client.models.generate_content(
        model="gemini-2.5-flash-preview-tts",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Kore")
                )
            ),
        ),
    )
    audio_bytes = response.candidates[0].content.parts[0].inline_data.data
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(24000)
        wf.writeframes(audio_bytes)


def _find_soundfont() -> str:
    env_sf = os.environ.get("SOUNDFONT_PATH")
    if env_sf and Path(env_sf).exists():
        return env_sf
    for candidate in SOUNDFONT_CANDIDATES:
        if Path(candidate).exists():
            return candidate
    raise FileNotFoundError("No GM SoundFont (.sf2) found. Install fluid-soundfont-gm or set SOUNDFONT_PATH.")


def build_audio_and_timings(name: str, entry: dict, work_dir: Path) -> dict:
    work_dir.mkdir(parents=True, exist_ok=True)
    greeting_text = entry["greeting_spoken"].replace("{NAME}", name)
    speech_wav = work_dir / "greeting.wav"

    if os.environ.get("TTS_PROVIDER", "auto").lower() == "silent":
        # Smoke-test mode: no TTS credentials needed; validates MIDI, FluidSynth, mixing and rendering.
        print("[audio] TTS_PROVIDER=silent: using 2.5s of silence instead of a spoken greeting")
        _run(["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "2.5", str(speech_wav)])
    elif os.environ.get("AZURE_SPEECH_KEY") and os.environ.get("AZURE_SPEECH_REGION"):
        print(f"[audio] Using official Microsoft Azure AI Speech ({entry['azure_tts_voice']})")
        _synthesize_azure(greeting_text, entry, speech_wav)
    elif os.environ.get("GEMINI_API_KEY"):
        print(f"[audio] Using official Google Gemini 2.5 Flash TTS ({entry['language']})")
        _synthesize_gemini(greeting_text, entry, speech_wav)
    else:
        raise EnvironmentError(
            "Missing TTS credentials: configure AZURE_SPEECH_KEY + AZURE_SPEECH_REGION or GEMINI_API_KEY."
        )

    speech_sec = _probe_duration(speech_wav)
    greeting_delay_sec = 2.0
    lead_in_sec = max(3.6, greeting_delay_sec + speech_sec + 0.8)

    midi_path = work_dir / "song.mid"
    melody_id = entry.get("melody_id", "happy_birthday_classic")
    generate_midi(melody_id, midi_path, lead_in_sec=lead_in_sec)

    inst_wav = work_dir / "instrumental.wav"
    sf2 = _find_soundfont()
    _run(["fluidsynth", "-ni", sf2, str(midi_path), "-F", str(inst_wav), "-r", "44100"])

    # Mix greeting at +2.0s over instrumental with gentle ducking, normalized to -14 LUFS
    final_m4a = work_dir / "final_audio.m4a"
    delay_ms = int(greeting_delay_sec * 1000)
    filter_complex = (
        f"[1:a]aresample=44100,adelay={delay_ms}|{delay_ms},apad[voice];"
        f"[0:a][voice]amix=inputs=2:duration=first:dropout_transition=2,"
        f"loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
    )
    _run([
        "ffmpeg", "-y",
        "-i", str(inst_wav),
        "-i", str(speech_wav),
        "-filter_complex", filter_complex,
        "-map", "[aout]",
        "-c:a", "aac", "-b:a", "192k",
        str(final_m4a),
    ])

    total_duration = _probe_duration(final_m4a)
    spec = MELODIES.get(melody_id, MELODIES["happy_birthday_classic"])
    sec_per_beat = 60.0 / spec["bpm"]
    # Intro arpeggio in midi_builder takes 6 beats unless lead_in_sec is longer
    song_start_sec = max(lead_in_sec, 6.0 * sec_per_beat)

    cursor = song_start_sec
    lyric_timings = []
    for line in entry["lyrics_lines"]:
        dur = line["beats"] * sec_per_beat
        lyric_timings.append({
            "native": line["native"].replace("{NAME}", name),
            "romanized": line.get("romanized", "").replace("{NAME}", name),
            "start": round(cursor, 3),
            "end": round(cursor + dur, 3),
        })
        cursor += dur

    timings = {
        "total_duration": round(total_duration, 3),
        "greeting_start": greeting_delay_sec,
        "greeting_end": round(greeting_delay_sec + speech_sec, 3),
        "song_start": round(song_start_sec, 3),
        "lyrics": lyric_timings,
        "audio_file": str(final_m4a.resolve()),
    }
    (work_dir / "timings.json").write_text(json.dumps(timings, ensure_ascii=False, indent=2), encoding="utf-8")
    return timings
