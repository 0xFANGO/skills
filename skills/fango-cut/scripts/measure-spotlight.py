#!/usr/bin/env python3
"""
Pixel-exact spotlight & crop measurement + 1:1 zoomed verification helper for fango-cut.

Never eyeball spotlight coordinates from tiny contact sheets!
Usage:
  python3 measure-spotlight.py <video.mp4> <timestamp_sec> \
      --box x,y,w,h [--crop cx,cy,cw,ch] --out /path/to/verify_zoom.png

Outputs a 1:1 pixel-resolution zoomed crop around the proposed spotlight box with
a 3px verification outline and reports edge-clipping diagnostics (whether dark text/UI
pixels cross any of the 4 box borders).
"""
import argparse, subprocess, sys
from pathlib import Path
import numpy as np


def parse_rect(s: str):
    parts = [int(v.strip()) for v in s.split(",")]
    if len(parts) != 4:
        raise ValueError(f"Expected x,y,w,h, got: {s}")
    return parts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("timestamp", type=float)
    ap.add_argument("--box", required=True, help="Raw-frame spotlight box x,y,w,h")
    ap.add_argument("--crop", default=None, help="Optional outer focus.crop cx,cy,cw,ch")
    ap.add_argument("--margin", type=int, default=120, help="Zoom context margin in pixels")
    ap.add_argument("--out", required=True, help="Output 1:1 verification PNG path")
    args = ap.parse_args()

    bx, by, bw, bh = parse_rect(args.box)

    # Probe dimensions
    dim = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height", "-of", "csv=p=0", args.video
    ]).decode().strip()
    src_w, src_h = [int(v) for v in dim.split(",")[:2]]

    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-ss", str(args.timestamp), "-i", args.video,
        "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"
    ])
    img = np.frombuffer(raw, dtype=np.uint8).reshape((src_h, src_w, 3))

    # Check border ink/edge collisions along all 4 sides of the proposed box
    luma = img.mean(axis=2)
    bg_est = float(np.median(luma[max(0, by):min(src_h, by+bh), max(0, bx):min(src_w, bx+bw)]))
    thresh = 45.0
    top_hits = int((np.abs(luma[by, bx:bx+bw] - bg_est) > thresh).sum())
    bot_hits = int((np.abs(luma[min(src_h-1, by+bh), bx:bx+bw] - bg_est) > thresh).sum())
    lft_hits = int((np.abs(luma[by:by+bh, bx] - bg_est) > thresh).sum())
    rgt_hits = int((np.abs(luma[by:by+bh, min(src_w-1, bx+bw)] - bg_est) > thresh).sum())

    print(f"Frame: {src_w}x{src_h} @ t={args.timestamp}s | Box: [{bx}, {by}, {bw}, {bh}] | bgLuma={bg_est:.1f}")
    print(f"Border contrast hits (ideal=0): top={top_hits} bottom={bot_hits} left={lft_hits} right={rgt_hits}")

    if args.crop:
        cx, cy, cw, ch = parse_rect(args.crop)
        area_ratio = (bw * bh) / max(1, cw * ch)
        rel = [bx - cx, by - cy, bw, bh]
        print(f"Crop: [{cx}, {cy}, {cw}, {ch}] | Relative box: {rel} | Area ratio: {area_ratio*100:.1f}%")
        if area_ratio > 0.40:
            print("WARNING: Spotlight covers >40% of focus.crop — consider omitting spotlight!", file=sys.stderr)
        if bx < cx or by < cy or (bx + bw) > (cx + cw) or (by + bh) > (cy + ch):
            print("ERROR: Spotlight extends outside focus.crop!", file=sys.stderr)

    # Render 1:1 zoomed verification PNG
    zx = max(0, bx - args.margin)
    zy = max(0, by - args.margin)
    zw = min(src_w - zx, bw + args.margin * 2)
    zh = min(src_h - zy, bh + args.margin * 2)
    rx, ry = bx - zx, by - zy
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error", "-ss", str(args.timestamp), "-i", args.video,
        "-vf", f"crop={zw}:{zh}:{zx}:{zy},drawbox=x={rx}:y={ry}:w={bw}:h={bh}:color=blue@0.9:t=3",
        "-frames:v", "1", args.out
    ], check=True)
    print(f"Wrote 1:1 verification zoom -> {args.out}")


if __name__ == "__main__":
    main()
