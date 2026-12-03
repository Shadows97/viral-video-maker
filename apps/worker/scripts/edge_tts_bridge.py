#!/usr/bin/env python3
"""
Bridge Edge-TTS -> MP3 + JSON word-level timestamps.
Usage: python3 edge_tts_bridge.py --text "..." --voice "fr-FR-HenriNeural" --rate "+5%" --out-audio out.mp3 --out-json out.json
"""
import argparse
import asyncio
import json
import re
import sys
import edge_tts


def interpolate_words(text: str, start_ms: float, duration_ms: float):
    tokens = [w for w in re.split(r"\s+", text.strip()) if w]
    if not tokens:
        return []
    weights = [max(len(re.sub(r"[^\w]", "", t)), 1) for t in tokens]
    total_weight = sum(weights)
    cursor = start_ms
    out = []
    for token, weight in zip(tokens, weights):
        seg = (duration_ms * weight) / total_weight
        out.append({
            "word": token,
            "startMs": round(cursor),
            "endMs": round(cursor + seg),
        })
        cursor += seg
    return out


async def synthesize(text: str, voice: str, rate: str, out_audio: str, out_json: str):
    communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
    word_events = []
    sentence_events = []

    with open(out_audio, "wb") as audio_file:
        async for chunk in communicate.stream():
            chunk_type = chunk.get("type")
            if chunk_type == "audio":
                audio_file.write(chunk["data"])
            elif chunk_type == "WordBoundary":
                start_ms = chunk["offset"] / 10_000.0
                dur_ms = chunk["duration"] / 10_000.0
                word_events.append({
                    "word": chunk["text"],
                    "startMs": round(start_ms),
                    "endMs": round(start_ms + dur_ms),
                })
            elif chunk_type == "SentenceBoundary":
                start_ms = chunk["offset"] / 10_000.0
                dur_ms = chunk["duration"] / 10_000.0
                sentence_events.extend(interpolate_words(chunk["text"], start_ms, dur_ms))

    words = word_events if word_events else sentence_events
    with open(out_json, "w", encoding="utf-8") as json_file:
        json.dump({"words": words}, json_file, ensure_ascii=False)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--text", required=True)
    parser.add_argument("--voice", default="fr-FR-HenriNeural")
    parser.add_argument("--rate", default="+5%")
    parser.add_argument("--out-audio", required=True)
    parser.add_argument("--out-json", required=True)
    args = parser.parse_args()

    try:
        asyncio.run(synthesize(args.text, args.voice, args.rate, args.out_audio, args.out_json))
    except Exception as exc:
        print(f"Edge-TTS error: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
