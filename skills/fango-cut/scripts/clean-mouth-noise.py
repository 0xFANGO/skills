#!/usr/bin/env python3
"""Mouth-noise cleanup (lip-smacks, swallows, heavy breaths) & optional long-pause trimming.

Two modes:
  - audio-clean (default): keeps exact video timeline & frame count (zero jump cuts),
    replaces non-speech lip-smacks (2.4-10 kHz) and swallows/heavy breaths (70-1000 Hz)
    with real room tone sampled from the same recording using 30ms cosine crossfades.
  - breath-cut: runs audio-clean first, then trims long pauses (>= --min-cut-sec)
    down to --keep-pause-sec with smooth audio crossfades and outputs cut_map.json.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np
from scipy.ndimage import binary_closing, binary_dilation
from scipy.signal import butter, sosfiltfilt, stft


def load_wav(wav_path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(wav_path), "rb") as wf:
        ch = wf.getnchannels()
        sr = wf.getframerate()
        sw = wf.getsampwidth()
        n = wf.getnframes()
        raw = wf.readframes(n)
    if sw != 2:
        raise ValueError(f"Expected 16-bit PCM WAV, got {sw * 8}-bit")
    arr = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    arr = arr.reshape(-1, ch) if ch > 1 else arr[:, None]
    return arr, sr


def save_wav(wav_path: Path, data: np.ndarray, sr: int) -> None:
    clipped = np.clip(data, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(data.shape[1])
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def probe_video_fps(video_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error", "-select_streams", "v:0",
            "-show_entries", "stream=r_frame_rate",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(video_path),
        ],
        text=True,
    ).strip()
    if "/" in out:
        num, den = out.split("/", 1)
        return float(num) / max(1.0, float(den))
    return float(out or 30.0)


def extract_clean_room_tone(
    data: np.ndarray, sr: int, db_frame: np.ndarray, hop: int, target_len: int
) -> np.ndarray:
    """Sample real quietest contiguous silence from the recording so cleaned pauses
    blend seamlessly without artificial digital dead-silence pumping."""
    q_thresh = float(np.percentile(db_frame, 12))
    quiet_mask = db_frame <= q_thresh + 2.0
    chunks = []
    i = 0
    n_fr = len(db_frame)
    while i < n_fr:
        if quiet_mask[i]:
            j = i
            while j < n_fr and quiet_mask[j]:
                j += 1
            if j - i >= 12:  # >= 120ms contiguous pure room air
                s0 = (i + 2) * hop
                s1 = (j - 2) * hop
                if s1 > s0:
                    chunks.append(data[s0:s1])
            i = j
        else:
            i += 1

    if not chunks:
        rng = np.random.default_rng(42)
        return rng.normal(0.0, 10.0 ** (-62.0 / 20.0), size=(target_len, data.shape[1])).astype(np.float32)

    xf = int(sr * 0.025)
    bed = chunks[0].copy()
    for ck in chunks[1:]:
        if len(ck) <= xf * 2:
            continue
        fade = np.linspace(0.0, 1.0, xf, dtype=np.float32)[:, None]
        if len(bed) > xf:
            bed[-xf:] = bed[-xf:] * (1.0 - fade) + ck[:xf] * fade
            bed = np.concatenate([bed, ck[xf:]], axis=0)
        else:
            bed = np.concatenate([bed, ck], axis=0)
        if len(bed) >= sr * 4:
            break

    if len(bed) < target_len:
        unit = np.concatenate([bed, bed[::-1]], axis=0)
        reps = (target_len // len(unit)) + 2
        bed = np.tile(unit, (reps, 1))[:target_len]
    return bed[:target_len]


def load_whisper_words(transcript_path: Path | None) -> list[tuple[float, float, str]] | None:
    if not transcript_path or not transcript_path.exists():
        return None
    tr = json.loads(transcript_path.read_text(encoding="utf-8"))
    words: list[tuple[float, float, str]] = []
    if isinstance(tr, dict):
        if "words" in tr:
            for w in tr["words"]:
                words.append((float(w["start"]), float(w["end"]), str(w.get("word", w.get("text", "")))))
        elif "segments" in tr:
            for seg in tr["segments"]:
                if "words" in seg:
                    for w in seg["words"]:
                        words.append((float(w["start"]), float(w["end"]), str(w.get("word", ""))))
    return words or None


def detect_and_clean(
    data: np.ndarray,
    sr: int,
    whisper_words: list[tuple[float, float, str]] | None = None,
    speech_rms_db: float = -32.0,
    guard_ms: int = 75,
    fade_ms: int = 30,
    smack_att_db: float = -26.0,
    mild_att_db: float = -12.0,
) -> tuple[np.ndarray, list[dict], list[tuple[float, float]]]:
    mono = data.mean(axis=1)
    n_samples = len(mono)

    nyq = sr * 0.5
    hi_cut = min(2400.0, nyq * 0.45)
    sp_hi = min(3400.0, nyq * 0.85)
    sos_sp = butter(4, [140.0, sp_hi], btype="band", fs=sr, output="sos")
    sos_hi = butter(4, hi_cut, btype="high", fs=sr, output="sos")
    sos_lo = butter(4, [70.0, min(1000.0, nyq * 0.4)], btype="band", fs=sr, output="sos")

    x_sp = sosfiltfilt(sos_sp, mono)
    x_hi = sosfiltfilt(sos_hi, mono)
    x_lo = sosfiltfilt(sos_lo, mono)

    hop = int(sr * 0.01)   # 10ms
    win = int(sr * 0.025)  # 25ms
    n_fr = max(0, (n_samples - win) // hop)
    if n_fr == 0:
        return data.copy(), [], []

    idx = np.arange(n_fr)[:, None] * hop + np.arange(win)[None, :]
    rms_sp = np.sqrt(np.mean(x_sp[idx] ** 2, axis=1) + 1e-12)
    db_sp = 20.0 * np.log10(rms_sp)

    # 1. Voiced speech detection: vocal RMS OR periodic pitch autocorrelation in borderline band
    voiced = db_sp > speech_rms_db
    border = np.where((db_sp > -45.0) & (db_sp <= speech_rms_db))[0]
    min_lag, max_lag = max(1, int(sr / 380)), min(win - 1, int(sr / 80))
    if max_lag > min_lag:
        for fi in border:
            s = x_sp[fi * hop : fi * hop + win]
            s = s - np.mean(s)
            e0 = float(np.dot(s, s)) + 1e-12
            F = np.fft.rfft(s, n=2048)
            ac = np.fft.irfft(F * np.conj(F))[: max_lag + 1] / e0
            if float(np.max(ac[min_lag : max_lag + 1])) > 0.50 and db_sp[fi] > -41.0:
                voiced[fi] = True

    # Close short intra-word stop-consonant gaps (< 140ms) and guard +-guard_ms around speech
    speech_closed = binary_closing(voiced, structure=np.ones(15))
    g_frames = max(1, int(round(guard_ms / 10.0)))
    speech_guard = binary_dilation(speech_closed, structure=np.ones(g_frames * 2 + 1))

    room_tone = extract_clean_room_tone(data, sr, db_sp, hop, n_samples)

    # 2. Collect true non-speech pauses >= 0.14s
    pauses: list[tuple[float, float]] = []
    in_p, s0 = False, 0
    for i, sp in enumerate(speech_guard):
        if not sp and not in_p:
            in_p, s0 = True, i
        elif sp and in_p:
            in_p = False
            if i - s0 >= 14:
                pauses.append((s0 * 0.01, i * 0.01))
    if in_p and n_fr - s0 >= 14:
        pauses.append((s0 * 0.01, n_fr * 0.01))

    out = data.copy()
    fade_n = int(sr * fade_ms / 1000.0)
    events: list[dict] = []
    safe_pauses: list[tuple[float, float]] = []

    for t0, t1 in pauses:
        if whisper_words:
            has_word = any(
                w[2].strip() and (w[0] + w[1]) * 0.5 > t0 + 0.05 and (w[0] + w[1]) * 0.5 < t1 - 0.05
                for w in whisper_words
            )
            if has_word:
                continue

        safe_pauses.append((t0, t1))
        i0, i1 = int(t0 * sr), min(n_samples, int(t1 * sr))
        seg_m = mono[i0:i1]
        seg_hi = x_hi[i0:i1]
        seg_lo = x_lo[i0:i1]
        if len(seg_m) < max(32, fade_n * 2 + 16):
            continue

        pk = float(20.0 * np.log10(np.max(np.abs(seg_m)) + 1e-12))
        rms = float(20.0 * np.log10(np.sqrt(np.mean(seg_m ** 2)) + 1e-12))
        hi_pk = float(20.0 * np.log10(np.max(np.abs(seg_hi)) + 1e-12))
        lo_pk = float(20.0 * np.log10(np.max(np.abs(seg_lo)) + 1e-12))

        has_smack = hi_pk > -43.0
        has_swallow_or_breath = (lo_pk > -41.0) or (rms > -51.0)
        is_mild = (pk > -45.0) or (rms > -54.0)

        if not (has_smack or has_swallow_or_breath or is_mild):
            continue

        if has_smack or has_swallow_or_breath:
            gain = 10.0 ** (smack_att_db / 20.0)
            mix_room = 1.0 - gain
            tags = []
            if has_smack:
                tags.append("SMACK")
            if has_swallow_or_breath:
                tags.append("SWALLOW/BREATH")
            kind = "+".join(tags)
        else:
            gain = 10.0 ** (mild_att_db / 20.0)
            mix_room = (1.0 - gain) * 0.65
            kind = "MILD_BREATH"

        seg_len = i1 - i0
        f_len = min(fade_n, seg_len // 3)
        env = np.ones(seg_len, dtype=np.float32)
        ramp = 0.5 * (1.0 - np.cos(np.pi * np.linspace(0.0, 1.0, f_len, dtype=np.float32)))
        env[:f_len] = ramp
        env[-f_len:] = ramp[::-1]
        env = env[:, None]

        cleaned_seg = out[i0:i1] * gain + room_tone[i0:i1] * mix_room
        out[i0:i1] = out[i0:i1] * (1.0 - env) + cleaned_seg * env

        events.append({
            "t0": round(t0, 3),
            "t1": round(t1, 3),
            "dur": round(t1 - t0, 3),
            "pk_before": round(pk, 1),
            "hi_pk": round(hi_pk, 1),
            "lo_pk": round(lo_pk, 1),
            "kind": kind,
        })

    return out, events, safe_pauses


def compute_breath_cuts(
    safe_pauses: list[tuple[float, float]],
    total_dur: float,
    min_cut_sec: float,
    keep_pause_sec: float,
    snap_fps: float | None = None,
) -> tuple[list[tuple[float, float]], list[dict]]:
    """Trim interior of long non-speech pauses down to keep_pause_sec."""
    half_keep = keep_pause_sec * 0.5
    cuts: list[tuple[float, float]] = []
    for t0, t1 in safe_pauses:
        if t1 - t0 >= min_cut_sec:
            c0 = t0 + half_keep
            c1 = t1 - half_keep
            if snap_fps:
                c0 = round(c0 * snap_fps) / snap_fps
                c1 = round(c1 * snap_fps) / snap_fps
            if c1 - c0 >= 0.08:
                cuts.append((c0, c1))

    kept: list[tuple[float, float]] = []
    cursor = 0.0
    for c0, c1 in cuts:
        if c0 > cursor:
            kept.append((cursor, c0))
        cursor = max(cursor, c1)
    if total_dur > cursor + 0.01:
        kept.append((cursor, total_dur))
    if not kept:
        kept = [(0.0, total_dur)]

    out_t = 0.0
    mapping = []
    for k0, k1 in kept:
        dur = k1 - k0
        mapping.append({
            "src_start": round(k0, 4),
            "src_end": round(k1, 4),
            "dst_start": round(out_t, 4),
            "dst_end": round(out_t + dur, 4),
        })
        out_t += dur
    return kept, mapping


def splice_audio_segments(
    data: np.ndarray,
    sr: int,
    kept: list[tuple[float, float]],
    crossfade_ms: int = 20,
) -> np.ndarray:
    """Concatenate kept audio intervals with smooth raised-cosine splice crossfades
    while preserving exact total sample length matching sum(kept durations)."""
    xf = int(sr * crossfade_ms / 1000.0)
    chunks = []
    for idx_k, (k0, k1) in enumerate(kept):
        s0 = max(0, int(round(k0 * sr)))
        s1 = min(len(data), int(round(k1 * sr)))
        ck = data[s0:s1].copy()
        if len(ck) == 0:
            continue
        # Smooth short boundary fade (half crossfade) at splice points to avoid clicks without altering total length
        f = min(xf // 2, len(ck) // 4)
        if f > 2:
            ramp = 0.5 * (1.0 - np.cos(np.pi * np.linspace(0.0, 1.0, f, dtype=np.float32)))[:, None]
            if idx_k > 0:
                ck[:f] *= ramp
            if idx_k < len(kept) - 1:
                ck[-f:] *= ramp[::-1]
        chunks.append(ck)
    return np.concatenate(chunks, axis=0) if chunks else data.copy()


def render_before_after_spec(
    orig_mono: np.ndarray, clean_mono: np.ndarray, sr: int, events: list[dict], out_img: Path
) -> None:
    from PIL import Image, ImageDraw

    picks = [e for e in events if e["kind"] != "MILD_BREATH"]
    if not picks:
        picks = events
    picks = sorted(picks, key=lambda z: -z["pk_before"])[:4]
    picks = sorted(picks, key=lambda z: z["t0"])
    if not picks:
        return

    tw, th = 500, 200
    sheet = Image.new("RGB", (2 * tw, len(picks) * th), (18, 18, 22))
    draw = ImageDraw.Draw(sheet)

    def make_spec(clip: np.ndarray) -> Image.Image:
        f_arr, _, Z = stft(clip, fs=sr, nperseg=min(512, len(clip)), noverlap=min(384, len(clip) // 2))
        mask = f_arr <= 10000
        mag = 20.0 * np.log10(np.abs(Z[mask]) + 1e-7)
        norm = np.clip((mag + 90.0) / 75.0, 0.0, 1.0)[::-1, :]
        r_ch = np.clip(norm * 2.2, 0, 1) * 255
        g_ch = np.clip((norm - 0.3) * 1.8, 0, 1) * 255
        b_ch = np.clip(np.sin(norm * np.pi) * 0.9 + (norm > 0.7) * (norm - 0.7) * 3.0, 0, 1) * 255
        rgb = np.stack([r_ch, g_ch, b_ch], axis=-1).astype(np.uint8)
        return Image.fromarray(rgb).resize((tw - 16, th - 36), Image.Resampling.BILINEAR)

    for row, e in enumerate(picks):
        t0, t1 = e["t0"], e["t1"]
        v0 = max(0.0, t0 - 0.30)
        v1 = min(len(orig_mono) / sr, t1 + 0.30)
        s0, s1 = int(v0 * sr), int(v1 * sr)
        span = max(0.01, v1 - v0)
        for col, (sig, tag) in enumerate([(orig_mono[s0:s1], "BEFORE"), (clean_mono[s0:s1], "AFTER")]):
            im = make_spec(sig)
            ox, oy = col * tw + 8, row * th + 28
            sheet.paste(im, (ox, oy))
            x0 = ox + int((t0 - v0) / span * (tw - 16))
            x1 = ox + int((t1 - v0) / span * (tw - 16))
            col_line = (255, 110, 90) if col == 0 else (80, 255, 130)
            draw.line([(x0, oy), (x0, oy + th - 36)], fill=col_line, width=2)
            draw.line([(x1, oy), (x1, oy + th - 36)], fill=col_line, width=2)
            lbl = f"{tag}  {int(t0 // 60):02d}:{t0 % 60:05.2f}-{t1 % 60:05.2f} ({e['dur']:.2f}s) [{e['kind']}]"
            draw.text((ox, oy - 20), lbl, fill=(245, 240, 220))

    out_img.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_img, quality=92)


def main() -> None:
    ap = argparse.ArgumentParser(description="Clean mouth noises (lip-smacks/swallows) and optionally trim long pauses.")
    ap.add_argument("--input", required=True, help="Input video (.mp4/.mov) or audio (.wav)")
    ap.add_argument("--output", required=True, help="Output video or .wav matching input type")
    ap.add_argument("--mode", choices=["audio-clean", "breath-cut"], default="audio-clean")
    ap.add_argument("--transcript", default="", help="Optional Whisper transcript.json for word protection")
    ap.add_argument("--speech-rms-db", type=float, default=-32.0)
    ap.add_argument("--guard-ms", type=int, default=75)
    ap.add_argument("--fade-ms", type=int, default=30)
    ap.add_argument("--smack-att-db", type=float, default=-26.0)
    ap.add_argument("--mild-att-db", type=float, default=-12.0)
    ap.add_argument("--min-cut-sec", type=float, default=0.45)
    ap.add_argument("--keep-pause-sec", type=float, default=0.16)
    ap.add_argument("--crossfade-ms", type=int, default=20)
    ap.add_argument("--report", default="", help="Optional JSON report path")
    ap.add_argument("--cut-map", default="", help="Optional JSON cut-map path (breath-cut mode)")
    ap.add_argument("--qa-img", default="", help="Optional Before/After spectrogram image path")
    args = ap.parse_args()

    in_path = Path(args.input)
    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    is_wav = in_path.suffix.lower() == ".wav"

    words = load_whisper_words(Path(args.transcript) if args.transcript else None)

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        if is_wav:
            raw_wav = in_path
        else:
            raw_wav = tmp / "raw.wav"
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", str(in_path), "-vn", "-c:a", "pcm_s16le", str(raw_wav)],
                check=True,
            )

        data, sr = load_wav(raw_wav)
        cleaned, events, safe_pauses = detect_and_clean(
            data,
            sr,
            whisper_words=words,
            speech_rms_db=args.speech_rms_db,
            guard_ms=args.guard_ms,
            fade_ms=args.fade_ms,
            smack_att_db=args.smack_att_db,
            mild_att_db=args.mild_att_db,
        )

        if args.qa_img:
            render_before_after_spec(data.mean(axis=1), cleaned.mean(axis=1), sr, events, Path(args.qa_img))

        total_dur = len(cleaned) / sr
        kept_map = None

        if args.mode == "audio-clean":
            if is_wav:
                save_wav(out_path, cleaned, sr)
            else:
                clean_wav = tmp / "clean.wav"
                save_wav(clean_wav, cleaned, sr)
                subprocess.run(
                    [
                        "ffmpeg", "-y", "-loglevel", "warning",
                        "-i", str(in_path), "-i", str(clean_wav),
                        "-map", "0:v:0", "-map", "1:a:0",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                        "-movflags", "+faststart",
                        str(out_path),
                    ],
                    check=True,
                )
        else:
            fps = None if is_wav else probe_video_fps(in_path)
            kept, kept_map = compute_breath_cuts(
                safe_pauses, total_dur, args.min_cut_sec, args.keep_pause_sec, snap_fps=fps
            )
            spliced = splice_audio_segments(cleaned, sr, kept, crossfade_ms=args.crossfade_ms)
            if args.cut_map:
                Path(args.cut_map).parent.mkdir(parents=True, exist_ok=True)
                Path(args.cut_map).write_text(
                    json.dumps(
                        {
                            "src_duration": round(total_dur, 4),
                            "dst_duration": round(len(spliced) / sr, 4),
                            "segments": kept_map,
                        },
                        ensure_ascii=False,
                        indent=2,
                    ),
                    encoding="utf-8",
                )
            if is_wav:
                save_wav(out_path, spliced, sr)
            else:
                clean_wav = tmp / "spliced.wav"
                save_wav(clean_wav, spliced, sr)
                if len(kept) == 1 and kept[0][0] == 0.0 and abs(kept[0][1] - total_dur) < 0.02:
                    subprocess.run(
                        [
                            "ffmpeg", "-y", "-loglevel", "warning",
                            "-i", str(in_path), "-i", str(clean_wav),
                            "-map", "0:v:0", "-map", "1:a:0",
                            "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                            "-movflags", "+faststart",
                            str(out_path),
                        ],
                        check=True,
                    )
                else:
                    v_filters = []
                    v_labels = []
                    for i_seg, (k0, k1) in enumerate(kept):
                        v_filters.append(f"[0:v]trim=start={k0:.6f}:end={k1:.6f},setpts=PTS-STARTPTS[v{i_seg}]")
                        v_labels.append(f"[v{i_seg}]")
                    fc = ";".join(v_filters) + ";" + "".join(v_labels) + f"concat=n={len(kept)}:v=1:a=0[vout]"
                    subprocess.run(
                        [
                            "ffmpeg", "-y", "-loglevel", "warning",
                            "-i", str(in_path), "-i", str(clean_wav),
                            "-filter_complex", fc,
                            "-map", "[vout]", "-map", "1:a:0",
                            "-c:v", "libx264", "-preset", "fast", "-crf", "17", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "192k",
                            "-movflags", "+faststart",
                            str(out_path),
                        ],
                        check=True,
                    )

        summary = {
            "mode": args.mode,
            "total_events": len(events),
            "smack_count": sum(1 for e in events if "SMACK" in e["kind"]),
            "swallow_breath_count": sum(1 for e in events if "SWALLOW" in e["kind"]),
            "mild_breath_count": sum(1 for e in events if e["kind"] == "MILD_BREATH"),
            "src_duration": round(total_dur, 4),
            "events": events,
        }
        if kept_map is not None:
            summary["kept_segments"] = len(kept_map)
            summary["dst_duration"] = kept_map[-1]["dst_end"] if kept_map else round(total_dur, 4)

        if args.report:
            Path(args.report).parent.mkdir(parents=True, exist_ok=True)
            Path(args.report).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

        print(
            f"[{args.mode}] cleaned={summary['total_events']} "
            f"(smack={summary['smack_count']}, swallow/breath={summary['swallow_breath_count']}, "
            f"mild={summary['mild_breath_count']}) -> {out_path}"
        )


if __name__ == "__main__":
    main()
