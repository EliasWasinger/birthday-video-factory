"""YouTube metadata for birthday videos: bilingual description (song language first, English below),
search-friendly titles and tags, and localization settings."""

from __future__ import annotations

from lyrics import name_info

TITLE_MAX = 100
TAGS_MAX_CHARS = 450  # YouTube allows 500 characters in total; keep headroom for separators.
DIVIDER = "━━━━━━━━━━━━━━━━━━━━"

AI_DISCLOSURE = (
    "ℹ️ The vocals were generated with AI (Google Gemini text-to-speech) and are disclosed as altered or "
    "synthetic content. This is a traditional birthday song, used under its public-domain or traditional status."
)
SUBSCRIBE_LINE = "🔔 Subscribe for birthday songs from every country, sung in their original language."


def song_native_title(entry: dict) -> str:
    """'祝你生日快乐 (Zhù nǐ shēngrì kuàilè)' -> '祝你生日快乐'."""
    return entry["song_title"].split("(")[0].strip()


def _language_en(entry: dict) -> str:
    return entry.get("youtube", {}).get("language_en") or entry["language"]


def _language_short(entry: dict) -> str:
    """'Chinese (Mandarin)' -> 'Chinese'. People search 'happy birthday in chinese', not the variant."""
    return _language_en(entry).split("(")[0].strip()


def _fit(title: str, fallback: str) -> str:
    return title if len(title) <= TITLE_MAX else fallback[:TITLE_MAX]


def build_title(entry: dict, name: str, short: bool) -> str:
    song = song_native_title(entry)
    lang = _language_en(entry)
    roman = entry.get("youtube", {}).get("romanization")
    is_english = entry.get("youtube", {}).get("hl", "").startswith("en")

    if name:
        info = name_info(entry, name)
        who = f"Happy Birthday {info['romanized']}"
        native_song = song if info["native"] == info["romanized"] else f"{song} {info['native']}"
        if short:
            return _fit(f"{who} 🎂 {native_song} #Shorts", f"{who} 🎂 #Shorts")
        lead = who if is_english else f"{who} · {native_song}"
        return _fit(f"{lead} 🎂 Sung Birthday Song in {lang}", f"{lead} 🎂 {_language_short(entry)}")

    if is_english:
        if short:
            return f"{song} 🎂 Birthday Song with Lyrics #Shorts"
        return f"{song} 🎂 Elegant Sung Birthday Song with Lyrics"
    if short:
        return _fit(f"{song} 🎂 Happy Birthday in {_language_short(entry)} #Shorts", f"{song} 🎂 #Shorts")
    extras = f"Lyrics + {roman}" if roman else "with Lyrics"
    return _fit(
        f"{song} · Happy Birthday in {lang} 🎂 Sung {extras}",
        f"{song} · Happy Birthday in {_language_short(entry)} 🎂",
    )


def _hashtags(entry: dict, short: bool) -> str:
    lang = "".join(_language_short(entry).split())
    tags = ["#HappyBirthday", "#BirthdaySong"]
    if not entry.get("youtube", {}).get("hl", "").startswith("en"):
        tags.insert(1, f"#HappyBirthdayIn{lang}")
    if short:
        tags.append("#Shorts")
    return " ".join(tags)


def build_description(entry: dict, name: str, lines: list[dict], short: bool) -> str:
    """Song-language block first, English block below, disclosure and hashtags last."""
    yt = entry.get("youtube", {})
    song = song_native_title(entry)
    lang = _language_en(entry)
    is_english = yt.get("hl", "").startswith("en")
    native_lyrics = "\n".join(line["native"] for line in lines)

    parts: list[str] = []
    if name:
        # Lead with the sung line that carries the name, e.g. "¡Que los cumplas Sofía!".
        named = [l["native"] for l, tpl in zip(lines, entry["lyrics_lines"]) if "{NAME}" in tpl["native"]]
        parts.append(f"🎂 {named[0].rstrip(',，、')}" if named else f"🎂 {name}")
    intro_native = yt.get("intro_native") or " ".join(entry["greeting_spoken"].replace("{NAME}", name).split())
    parts.append(intro_native)
    parts.append(f"🎵 {song} · {entry['country']}\n{yt.get('lyrics_label', 'Lyrics')}:\n{native_lyrics}")

    if not is_english:
        who = f" for {name_info(entry, name)['romanized']}" if name else ""
        english = [
            f"{DIVIDER}\n🇬🇧 English",
            f"Happy Birthday in {lang}{who}: “{song}” is the birthday song people really sing at birthday "
            f"celebrations in {entry['country']}. Sung in its original language and melody, with on-screen lyrics"
            + (f", {yt['romanization']}" if yt.get("romanization") else "")
            + " and English translation. Share it with someone celebrating today! 🎂",
        ]
        roman_lines = [line["romanized"] for line in lines if line.get("romanized")]
        if roman_lines:
            english.append(f"Pronunciation ({yt.get('romanization', 'romanized')}):\n" + "\n".join(roman_lines))
        trans_lines = [line["translation"] for line in lines if line.get("translation")]
        if trans_lines:
            english.append("English translation:\n" + "\n".join(trans_lines))
        parts.extend(english)

    parts.append(SUBSCRIBE_LINE)
    parts.append(AI_DISCLOSURE)
    parts.append(_hashtags(entry, short))
    return "\n\n".join(parts)[:5000]


def build_tags(entry: dict, name: str, short: bool) -> list[str]:
    yt = entry.get("youtube", {})
    song = song_native_title(entry)
    lang = _language_short(entry).lower()
    country = entry["country"]
    candidates: list[str] = []
    if name:
        info = name_info(entry, name)
        candidates += [f"happy birthday {info['romanized']}", f"happy birthday {info['romanized']} song", f"{song} {info['native']}"]
        if info["native"] != info["romanized"]:
            candidates.append(info["native"])
    candidates += [song]
    candidates += yt.get("search_native", [])
    candidates += [" ".join(t.replace("{NAME}", name).split()) for t in entry.get("youtube_tags", []) if name or "{NAME}" not in t]
    if not yt.get("hl", "").startswith("en"):
        candidates += [
            f"happy birthday in {lang}",
            f"{lang} birthday song",
            f"how to say happy birthday in {lang}",
            f"birthday song in {lang} with lyrics",
            f"{country} birthday song",
        ]
    candidates += ["happy birthday song", "birthday song with lyrics", "happy birthday"]
    if short:
        candidates.append("shorts")

    tags: list[str] = []
    total = 0
    for tag in candidates:
        tag = " ".join(tag.replace("<", "").replace(">", "").split())
        if not tag or tag.lower() in (t.lower() for t in tags):
            continue
        cost = len(tag) + (2 if " " in tag else 0) + 1  # quoted multi-word tags count their quotes
        if total + cost > TAGS_MAX_CHARS:
            break
        tags.append(tag)
        total += cost
    return tags


def build_localizations(entry: dict, name: str, lines: list[dict], short: bool) -> dict:
    """English title/description shown to viewers whose YouTube interface language is English."""
    yt = entry.get("youtube", {})
    if not yt.get("hl") or yt["hl"].startswith("en"):
        return {}
    lang = _language_short(entry)
    who = f" {name_info(entry, name)['romanized']}" if name else ""
    title = f"Happy Birthday{who} in {lang} 🎂 {song_native_title(entry)}" + (" #Shorts" if short else "")
    description = build_description(entry, name, lines, short).split(f"{DIVIDER}\n🇬🇧 English\n\n", 1)[-1]
    return {"en": {"title": title[:TITLE_MAX], "description": description}}


def build_metadata(entry: dict, name: str, lines: list[dict], short: bool) -> dict:
    yt = entry.get("youtube", {})
    playlist = f"Happy Birthday in {_language_en(entry)} · {song_native_title(entry)}"
    return {
        "title": build_title(entry, name, short),
        "description": build_description(entry, name, lines, short),
        "tags": build_tags(entry, name, short),
        "default_language": yt.get("hl"),
        "localizations": build_localizations(entry, name, lines, short),
        "playlist_title": f"{playlist} · Shorts" if short else playlist,
    }
