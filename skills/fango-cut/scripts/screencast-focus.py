#!/usr/bin/env python3
"""Static-first semantic landscape (1920x1080) screencast renderer.

Reads a declarative JSON config (shots, optional whiteboard pure-crop boxes,
UI/input/semantic spotlight cutouts with optional adjacent-shot gliding, locked
top-layer rounded webcam PiP, top-left chapter pills, and bottom subtitles)
and produces either a 16-frame QA sheet
(--preview) or a full H.264 MP4 (--out), optionally running clean-mouth-noise.py.
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT_W, OUT_H = 1920, 1080
DEFAULT_CJK_FONTS = [
    str(Path.home() / "Library/Fonts/NotoSansCJKsc-Bold.otf"),
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
]
DEFAULT_MONO_FONTS = [
    str(Path.home() / "Library/Fonts/MapleMono-NF-CN-Bold.ttf"),
    "/System/Library/Fonts/Menlo.ttc",
]


def resolve_font(explicit: str | None, candidates: list[str]) -> str | None:
    if explicit and Path(explicit).exists():
        return explicit
    for p in candidates:
        if Path(p).exists():
            return p
    return None


def smoothstep(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return x * x * (3.0 - 2.0 * x)


def ease_in_out_cubic(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return 4.0 * x * x * x if x < 0.5 else 1.0 - pow(-2.0 * x + 2.0, 3) / 2.0


def wb_clean_16x9(
    box: tuple[float, float, float, float],
    bottom_extra: float = 26.0,
    min_y: float = 248.0,
    screen_x: tuple[float, float] = (128.0, 1792.0),
) -> tuple[float, float, float, float]:
    """Crop strictly inside a whiteboard frame's top border (eliminates browser tabs,
    address bar, toolbar & stray top frame label) while leaving bottom breathing space
    so subtitles sit cleanly below the bottom summary strip."""
    x0, y0, x1, y1 = box
    cx = (x0 + x1) * 0.5
    ny0 = max(min_y, float(y0) + 2.0)
    ny1 = min(1078.0, float(y1) + bottom_extra)
    nh = ny1 - ny0
    nw = nh * 16.0 / 9.0
    nx0, nx1 = cx - nw * 0.5, cx + nw * 0.5
    if nx0 < screen_x[0]:
        shift = screen_x[0] - nx0
        nx0 += shift
        nx1 += shift
    if nx1 > screen_x[1]:
        shift = nx1 - screen_x[1]
        nx0 -= shift
        nx1 -= shift
    return (nx0, ny0, nx1, ny1)


def normalize_shots(raw_shots: list[dict]) -> list[dict]:
    shots = []
    for sh in raw_shots:
        item = dict(sh)
        if "rect" not in item and "whiteboardBox" in item:
            item["rect"] = wb_clean_16x9(
                tuple(item["whiteboardBox"]),
                bottom_extra=float(item.get("bottomExtra", 26.0)),
                min_y=float(item.get("minY", 248.0)),
                screen_x=tuple(item.get("screenX", (128.0, 1792.0))),
            )
        else:
            item["rect"] = tuple(float(v) for v in item["rect"])
        item.setdefault("fit", "fill")
        item.setdefault("cut", True)
        item.setdefault("ease", 0.50)
        shots.append(item)
    return shots


def build_backdrop() -> np.ndarray:
    y = np.linspace(0.0, 1.0, OUT_H, dtype=np.float32)[:, None]
    top = np.array([234.0, 241.0, 244.0], dtype=np.float32)  # #F4F1EA (BGR)
    bot = np.array([216.0, 226.0, 231.0], dtype=np.float32)  # #E7E2D8 (BGR)
    grad = top * (1.0 - y[..., None]) + bot * y[..., None]
    bg = np.broadcast_to(grad, (OUT_H, OUT_W, 3)).copy()
    xx = np.linspace(-1.0, 1.0, OUT_W, dtype=np.float32)[None, :]
    yy = np.linspace(-1.0, 1.0, OUT_H, dtype=np.float32)[:, None]
    rad = np.clip(xx * xx * 0.65 + yy * yy * 0.65, 0.0, 1.0)
    bg *= 1.0 - 0.045 * rad[..., None]
    return np.clip(bg, 0, 255).astype(np.uint8)


def rect_to_dest_transform(rect: tuple[float, float, float, float], fit: str):
    x0, y0, x1, y1 = rect
    rw, rh = max(1.0, x1 - x0), max(1.0, y1 - y0)
    if fit == "fill":
        s = min(OUT_W / rw, OUT_H / rh)
        dw, dh = rw * s, rh * s
        return (OUT_W - dw) * 0.5, (OUT_H - dh) * 0.5, dw, dh, s, 0.0
    max_w, max_h = OUT_W - 96.0, OUT_H - 64.0
    s = min(max_w / rw, max_h / rh)
    dw, dh = rw * s, rh * s
    return (OUT_W - dw) * 0.5, (OUT_H - dh) * 0.5, dw, dh, s, 14.0


def build_card_frame_cache(shots: list[dict]) -> dict:
    cache = {}
    for sh in shots:
        if sh["fit"] != "card":
            continue
        dx0, dy0, dw, dh, _, rad = rect_to_dest_transform(sh["rect"], "card")
        key = (int(round(dx0)), int(round(dy0)), int(round(dw)), int(round(dh)))
        if key in cache:
            continue
        ox, oy, w, h = key
        r = int(round(rad))
        sh_im = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))
        ImageDraw.Draw(sh_im).rounded_rectangle(
            [ox - 2, oy + 8, ox + w + 2, oy + h + 14], radius=r + 2, fill=(24, 20, 16, 62)
        )
        sh_im = sh_im.filter(ImageFilter.GaussianBlur(radius=18))
        sh_np = np.array(sh_im)
        sh_bgr = sh_np[:, :, [2, 1, 0]].astype(np.float32)
        sh_a = (sh_np[:, :, 3:4].astype(np.float32)) / 255.0

        m_im = Image.new("L", (OUT_W, OUT_H), 0)
        ImageDraw.Draw(m_im).rounded_rectangle([ox, oy, ox + w - 1, oy + h - 1], radius=r, fill=255)
        m_a = (np.array(m_im, dtype=np.float32) / 255.0)[..., None]

        rim = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))
        ImageDraw.Draw(rim).rounded_rectangle(
            [ox, oy, ox + w - 1, oy + h - 1], radius=r, outline=(198, 190, 178, 170), width=1
        )
        rim_np = np.array(rim)
        cache[key] = (
            sh_bgr, sh_a, m_a,
            rim_np[:, :, [2, 1, 0]].astype(np.float32),
            (rim_np[:, :, 3:4].astype(np.float32)) / 255.0,
        )
    return cache


def build_pip_assets(pip_cfg: dict):
    pw, ph = int(pip_cfg.get("w", 264)), int(pip_cfg.get("h", 149))
    rad = int(pip_cfg.get("radius", 16))
    pad = 24
    bw, bh = pw + pad * 2, ph + pad * 2
    im_mask = Image.new("L", (pw * 2, ph * 2), 0)
    ImageDraw.Draw(im_mask).rounded_rectangle([0, 0, pw * 2 - 1, ph * 2 - 1], radius=rad * 2, fill=255)
    im_mask = im_mask.resize((pw, ph), Image.Resampling.LANCZOS)
    pip_alpha = (np.array(im_mask, dtype=np.float32) / 255.0)[..., None]

    card = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    sh = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle(
        [pad - 2, pad + 4, pad + pw + 2, pad + ph + 6], radius=rad + 2, fill=(18, 16, 14, 115)
    )
    sh = sh.filter(ImageFilter.GaussianBlur(radius=11))
    card = Image.alpha_composite(card, sh)
    ImageDraw.Draw(card).rounded_rectangle(
        [pad - 3, pad - 3, pad + pw + 3, pad + ph + 3],
        radius=rad + 3,
        fill=(251, 249, 244, 245),
        outline=(205, 196, 182, 230),
        width=1,
    )
    card_np = np.array(card)
    return pip_alpha, card_np[:, :, [2, 1, 0]].astype(np.float32), (card_np[:, :, 3:4].astype(np.float32)) / 255.0, pad


def composite_rgba(canvas: np.ndarray, bgr: np.ndarray, alpha: np.ndarray, x0: int, y0: int, opacity: float = 1.0):
    if opacity <= 0.002:
        return
    h, w = bgr.shape[:2]
    x1, y1 = x0 + w, y0 + h
    cx0, cy0 = max(0, x0), max(0, y0)
    cx1, cy1 = min(OUT_W, x1), min(OUT_H, y1)
    if cx1 <= cx0 or cy1 <= cy0:
        return
    sx0, sy0 = cx0 - x0, cy0 - y0
    sx1, sy1 = sx0 + (cx1 - cx0), sy0 + (cy1 - cy0)
    a = alpha[sy0:sy1, sx0:sx1] * opacity
    roi = canvas[cy0:cy1, cx0:cx1].astype(np.float32)
    canvas[cy0:cy1, cx0:cx1] = np.clip(roi * (1.0 - a) + bgr[sy0:sy1, sx0:sx1] * a, 0, 255).astype(np.uint8)


def render_subtitle_rgba(text: str, font_path: str | None, pip_x: int):
    scale = 2
    font = ImageFont.truetype(font_path, 38 * scale) if font_path else ImageFont.load_default()
    dummy = Image.new("RGBA", (10, 10), (0, 0, 0, 0))
    bbox = ImageDraw.Draw(dummy).textbbox((0, 0), text, font=font, stroke_width=4 * scale)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    pad_x, pad_y = 24 * scale, 14 * scale
    cw, ch = tw + pad_x * 2, th + pad_y * 2

    img = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sh = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    tx, ty = pad_x - bbox[0], pad_y - bbox[1]
    ImageDraw.Draw(sh).text(
        (tx, ty + 3 * scale), text, font=font, fill=(14, 12, 10, 165),
        stroke_width=5 * scale, stroke_fill=(14, 12, 10, 165),
    )
    sh = sh.filter(ImageFilter.GaussianBlur(radius=4 * scale))
    img = Image.alpha_composite(img, sh)
    ImageDraw.Draw(img).text(
        (tx, ty), text, font=font, fill=(255, 251, 242, 255),
        stroke_width=4 * scale, stroke_fill=(27, 22, 18, 245),
    )
    out_w, out_h = max(1, cw // scale), max(1, ch // scale)
    img = img.resize((out_w, out_h), Image.Resampling.LANCZOS)
    arr = np.array(img)
    max_right = pip_x - 28
    x0 = (OUT_W - out_w) // 2
    if x0 + out_w > max_right:
        x0 = max(24, max_right - out_w)
    y0 = OUT_H - out_h - 30
    return arr[:, :, [2, 1, 0]].astype(np.float32), (arr[:, :, 3:4].astype(np.float32)) / 255.0, x0, y0


def render_chapter_pill_rgba(num: str, title: str, font_cjk: str | None, font_mono: str | None):
    scale = 2
    f_num = ImageFont.truetype(font_mono, 20 * scale) if font_mono else ImageFont.load_default()
    f_tit = ImageFont.truetype(font_cjk, 22 * scale) if font_cjk else ImageFont.load_default()
    dd = ImageDraw.Draw(Image.new("RGBA", (10, 10), (0, 0, 0, 0)))
    b1 = dd.textbbox((0, 0), num, font=f_num)
    b2 = dd.textbbox((0, 0), title, font=f_tit)
    w1, h1 = b1[2] - b1[0], b1[3] - b1[1]
    w2, h2 = b2[2] - b2[0], b2[3] - b2[1]

    dot_d = 9 * scale
    pad_l, pad_r, gap1, gap2 = 18 * scale, 22 * scale, 10 * scale, 12 * scale
    pill_w = pad_l + dot_d + gap1 + w1 + gap2 + w2 + pad_r
    pill_h = 44 * scale
    m = 14 * scale
    cw, ch = pill_w + m * 2, pill_h + m * 2

    sh = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle(
        [m, m + 4 * scale, m + pill_w, m + pill_h + 4 * scale], radius=pill_h // 2, fill=(18, 16, 14, 85)
    )
    sh = sh.filter(ImageFilter.GaussianBlur(radius=6 * scale))
    d = ImageDraw.Draw(sh)
    d.rounded_rectangle(
        [m, m, m + pill_w, m + pill_h],
        radius=pill_h // 2, fill=(28, 26, 24, 226), outline=(255, 248, 236, 48), width=scale,
    )
    cy = m + pill_h // 2
    dx0 = m + pad_l
    d.ellipse([dx0, cy - dot_d // 2, dx0 + dot_d, cy + dot_d // 2], fill=(214, 78, 52, 255))
    nx = dx0 + dot_d + gap1
    d.text((nx - b1[0], cy - h1 // 2 - b1[1]), num, font=f_num, fill=(235, 198, 138, 255))
    tx = nx + w1 + gap2
    d.text((tx - b2[0], cy - h2 // 2 - b2[1]), title, font=f_tit, fill=(252, 249, 243, 255))
    out_w, out_h = max(1, cw // scale), max(1, ch // scale)
    sh = sh.resize((out_w, out_h), Image.Resampling.LANCZOS)
    arr = np.array(sh)
    return arr[:, :, [2, 1, 0]].astype(np.float32), (arr[:, :, 3:4].astype(np.float32)) / 255.0, 22, 18


def resolve_shot_state(shots: list[dict], t: float):
    idx = len(shots) - 1
    for i, sh in enumerate(shots):
        if sh["from"] <= t < sh["to"]:
            idx = i
            break
    sh = shots[idx]
    cur_rect = sh["rect"]
    cur_fit = sh["fit"]
    cur_tr = rect_to_dest_transform(cur_rect, cur_fit)

    if idx > 0 and not sh.get("cut", True):
        ease_sec = float(sh.get("ease", 0.50))
        dt = t - sh["from"]
        if 0.0 <= dt < ease_sec:
            prev = shots[idx - 1]
            p = ease_in_out_cubic(dt / ease_sec)
            prev_rect = prev["rect"]
            prev_tr = rect_to_dest_transform(prev_rect, prev["fit"])
            rect = tuple(prev_rect[k] * (1.0 - p) + cur_rect[k] * p for k in range(4))
            tr = tuple(prev_tr[k] * (1.0 - p) + cur_tr[k] * p for k in range(6))
            fit_mode = "transition"
        else:
            rect, tr, fit_mode = cur_rect, cur_tr, cur_fit
    else:
        rect, tr, fit_mode = cur_rect, cur_tr, cur_fit

    sp_dim, sp_box, sp_rad = 0.0, None, 20.0
    sp = sh.get("spotlight")
    if sp:
        prev_sp = shots[idx - 1].get("spotlight") if idx > 0 else None
        next_glides = (
            idx + 1 < len(shots)
            and bool(shots[idx + 1].get("glide"))
            and bool(shots[idx + 1].get("spotlight"))
        )
        gliding_in = bool(sh.get("glide")) and (prev_sp is not None)

        cur_box = tuple(float(v) for v in sp["box"])
        cur_rad = float(sp.get("radius", 24.0))
        cur_dim = float(sp.get("dim", 0.45))

        if gliding_in:
            ease_sec = max(0.05, float(sh.get("ease", 0.36)))
            dt = t - sh["from"]
            if 0.0 <= dt < ease_sec:
                p = ease_in_out_cubic(dt / ease_sec)
                pbox = tuple(float(v) for v in prev_sp["box"])
                prad = float(prev_sp.get("radius", 24.0))
                pdim = float(prev_sp.get("dim", 0.45))
                sp_box = tuple(pbox[k] * (1.0 - p) + cur_box[k] * p for k in range(4))
                sp_rad = prad * (1.0 - p) + cur_rad * p
                sp_dim = pdim * (1.0 - p) + cur_dim * p
            else:
                sp_box, sp_rad, sp_dim = cur_box, cur_rad, cur_dim
            if not next_glides:
                fade_out = smoothstep((sh["to"] - t) / max(0.05, float(sp.get("out", 0.25))))
                sp_dim *= fade_out
        else:
            fade_in = smoothstep((t - sh["from"]) / max(0.05, float(sp.get("in", 0.45))))
            fade_out = (
                1.0
                if next_glides
                else smoothstep((sh["to"] - t) / max(0.05, float(sp.get("out", 0.25))))
            )
            sp_dim = cur_dim * min(fade_in, fade_out)
            sp_box = cur_box
            sp_rad = cur_rad

    return rect, tr, fit_mode, sp_dim, sp_box, sp_rad, sh.get("id", f"shot_{idx}")


def render_frame(
    raw_bgr: np.ndarray,
    t: float,
    shots: list[dict],
    backdrop: np.ndarray,
    card_cache: dict,
    pip_cfg: dict | None,
    pip_assets,
    sub_layer,
    chap_layer,
) -> np.ndarray:
    src = raw_bgr.copy()
    pip_resized = None
    if pip_cfg:
        rx0, ry0, rx1, ry1 = [int(v) for v in pip_cfg["source"]]
        pw, ph = int(pip_cfg.get("w", 264)), int(pip_cfg.get("h", 149))
        pip_crop = raw_bgr[ry0:ry1, rx0:rx1]
        pip_resized = cv2.resize(pip_crop, (pw, ph), interpolation=cv2.INTER_AREA)
        # Erase original PiP footprint with fast 1/2-scale Telea inpainting so zoomed/panned
        # screens show zero ghost PiP and zero flat color block artifacts on patterned corners
        h_s, w_s = src.shape[:2]
        px0, py0 = max(0, rx0 - 4), max(0, ry0 - 4)
        px1, py1 = min(w_s, rx1 + 4), min(h_s, ry1 + 4)
        bx0, by0 = max(0, px0 - 28), max(0, py0 - 28)
        roi = src[by0:py1, bx0:px1]
        rh, rw = roi.shape[:2]
        mask = np.zeros((rh, rw), dtype=np.uint8)
        mask[py0 - by0 : py1 - by0, px0 - bx0 : px1 - bx0] = 255
        sh_i, sw_i = max(4, rh // 2), max(4, rw // 2)
        roi_s = cv2.resize(roi, (sw_i, sh_i), interpolation=cv2.INTER_AREA)
        mask_s = cv2.resize(mask, (sw_i, sh_i), interpolation=cv2.INTER_NEAREST)
        inpainted_s = cv2.inpaint(roi_s, mask_s, 5, cv2.INPAINT_TELEA)
        inpainted = cv2.resize(inpainted_s, (rw, rh), interpolation=cv2.INTER_LINEAR)
        src[py0:py1, px0:px1] = inpainted[py0 - by0 : py1 - by0, px0 - bx0 : px1 - bx0]

    rect, tr, fit_mode, sp_dim, sp_box, sp_rad, _ = resolve_shot_state(shots, t)
    sx0, sy0, sx1, sy1 = rect
    dx0, dy0, dw, dh, scale, rad = tr

    M = np.array(
        [[scale, 0.0, dx0 - sx0 * scale], [0.0, scale, dy0 - sy0 * scale]],
        dtype=np.float32,
    )
    interp = cv2.INTER_AREA if scale < 0.99 else cv2.INTER_CUBIC
    warped = cv2.warpAffine(
        src, M, (OUT_W, OUT_H), flags=interp, borderMode=cv2.BORDER_REPLICATE
    )

    if fit_mode == "fill":
        canvas = warped
    elif fit_mode == "card":
        key = (int(round(dx0)), int(round(dy0)), int(round(dw)), int(round(dh)))
        canvas = backdrop.copy()
        if key in card_cache:
            sh_bgr, sh_a, m_a, rim_bgr, rim_a = card_cache[key]
            c_f = canvas.astype(np.float32)
            c_f = c_f * (1.0 - sh_a) + sh_bgr * sh_a
            c_f = c_f * (1.0 - m_a) + warped.astype(np.float32) * m_a
            c_f = c_f * (1.0 - rim_a) + rim_bgr * rim_a
            canvas = np.clip(c_f, 0, 255).astype(np.uint8)
        else:
            canvas = warped
    else:
        if rad > 1.0:
            canvas = backdrop.copy()
            ox, oy, w, h = int(round(dx0)), int(round(dy0)), int(round(dw)), int(round(dh))
            m_im = Image.new("L", (OUT_W, OUT_H), 0)
            ImageDraw.Draw(m_im).rounded_rectangle(
                [ox, oy, ox + w - 1, oy + h - 1], radius=int(round(rad)), fill=255
            )
            m_a = (np.array(m_im, dtype=np.float32) / 255.0)[..., None]
            canvas = np.clip(
                canvas.astype(np.float32) * (1.0 - m_a) + warped.astype(np.float32) * m_a, 0, 255
            ).astype(np.uint8)
        else:
            canvas = warped

    if sp_dim > 0.005 and sp_box is not None:
        bx0, by0, bx1, by1 = sp_box
        obx0 = (bx0 - sx0) * scale + dx0
        oby0 = (by0 - sy0) * scale + dy0
        obx1 = (bx1 - sx0) * scale + dx0
        oby1 = (by1 - sy0) * scale + dy0
        orad = max(4.0, sp_rad * scale)
        hole = Image.new("L", (OUT_W, OUT_H), 0)
        ImageDraw.Draw(hole).rounded_rectangle(
            [obx0 - 2, oby0 - 2, obx1 + 2, oby1 + 2], radius=orad + 2, fill=255
        )
        hole = hole.filter(ImageFilter.GaussianBlur(radius=4))
        dim_a = (1.0 - np.array(hole, dtype=np.float32) / 255.0)[..., None] * sp_dim
        dark = np.array([18.0, 16.0, 14.0], dtype=np.float32)
        canvas = np.clip(canvas.astype(np.float32) * (1.0 - dim_a) + dark * dim_a, 0, 255).astype(np.uint8)

        rim_im = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))
        ImageDraw.Draw(rim_im).rounded_rectangle(
            [obx0 - 1, oby0 - 1, obx1 + 1, oby1 + 1],
            radius=orad + 1, outline=(255, 252, 245, int(195 * min(1.0, sp_dim / 0.35))), width=2,
        )
        rim_np = np.array(rim_im)
        composite_rgba(
            canvas, rim_np[:, :, [2, 1, 0]].astype(np.float32),
            (rim_np[:, :, 3:4].astype(np.float32)) / 255.0, 0, 0, 1.0,
        )

    if pip_cfg and pip_assets and pip_resized is not None:
        pw, ph = int(pip_cfg.get("w", 264)), int(pip_cfg.get("h", 149))
        px = int(pip_cfg.get("x", OUT_W - pw - 26))
        py = int(pip_cfg.get("y", OUT_H - ph - 24))
        pip_alpha, card_bgr, card_a, pip_pad = pip_assets
        composite_rgba(canvas, card_bgr, card_a, px - pip_pad, py - pip_pad, 1.0)
        roi_pip = canvas[py : py + ph, px : px + pw].astype(np.float32)
        canvas[py : py + ph, px : px + pw] = np.clip(
            roi_pip * (1.0 - pip_alpha) + pip_resized.astype(np.float32) * pip_alpha, 0, 255
        ).astype(np.uint8)

    if chap_layer is not None:
        cbgr, ca, cx0, cy0, cop = chap_layer
        composite_rgba(canvas, cbgr, ca, cx0, cy0, cop)

    if sub_layer is not None:
        sbgr, sa, sx0_s, sy0_s, sop = sub_layer
        composite_rgba(canvas, sbgr, sa, sx0_s, sy0_s, sop)

    return canvas


def main() -> None:
    ap = argparse.ArgumentParser(description="Static-first semantic landscape screencast renderer.")
    ap.add_argument("--config", required=True, help="JSON config defining video, shots, pip, chapters, subtitles & audio")
    ap.add_argument("--preview", default="", help="Render 16-frame QA contact sheet to this image path")
    ap.add_argument("--out", default="", help="Render full MP4 to this output path")
    ap.add_argument("--clean-mouth-noise", action="store_true", help="Run clean-mouth-noise.py (audio-clean) on output MP4")
    ap.add_argument("--audio-mix", action="store_true", help="Run audio-mix.mjs screencast (BGM + UI interaction SFX + -16 LUFS loudnorm)")
    ap.add_argument("--remux-audio", default="", help="Skip video rendering and remix audio onto an existing MP4 into --out")
    ap.add_argument("--audio-preview", default="", help="Render fast audio-only MP3 mix preview without encoding video")
    ap.add_argument("--audio-report", default="", help="Write resolved audio mix plan JSON to this path")
    args = ap.parse_args()

    cfg_path = Path(args.config)
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    vid_path = Path(cfg["video"])
    if not vid_path.is_absolute():
        vid_path = (cfg_path.parent / vid_path).resolve()

    shots = normalize_shots(cfg["shots"])
    pip_cfg = cfg.get("pip")
    chapters = cfg.get("chapters", [])
    font_cjk = resolve_font(cfg.get("fontCjk"), DEFAULT_CJK_FONTS)
    font_mono = resolve_font(cfg.get("fontMono"), DEFAULT_MONO_FONTS)

    pip_x = int(pip_cfg.get("x", OUT_W - int(pip_cfg.get("w", 264)) - 26)) if pip_cfg else OUT_W
    sub_cache = []
    if cfg.get("subtitlesJson"):
        sp = Path(cfg["subtitlesJson"])
        if not sp.is_absolute():
            sp = (cfg_path.parent / sp).resolve()
        for c in json.loads(sp.read_text(encoding="utf-8")):
            sub_cache.append((float(c["start"]), float(c["end"]), *render_subtitle_rgba(c["text"], font_cjk, pip_x)))

    chap_cache = [
        (float(c["from"]), float(c["to"]), *render_chapter_pill_rgba(str(c["num"]), str(c["title"]), font_cjk, font_mono))
        for c in chapters
    ]

    cap = cv2.VideoCapture(str(vid_path))
    if not cap.isOpened():
        raise RuntimeError(f"Failed to open video: {vid_path}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    total_dur = total_frames / fps

    backdrop = build_backdrop()
    card_cache = build_card_frame_cache(shots)
    pip_assets = build_pip_assets(pip_cfg) if pip_cfg else None

    def get_chap(t: float):
        for t0, t1, bgr, a, x0, y0 in chap_cache:
            if t0 <= t <= t1:
                op = min(smoothstep((t - t0) / 0.28), smoothstep((t1 - t) / 0.32))
                return (bgr, a, x0, y0, op)
        return None

    def get_sub(t: float, hint: int = 0):
        n = len(sub_cache)
        i = hint
        while i < n and sub_cache[i][1] < t:
            i += 1
        if i < n and sub_cache[i][0] <= t <= sub_cache[i][1]:
            t0, t1, bgr, a, x0, y0 = sub_cache[i]
            op = min(smoothstep((t - t0) / 0.08), smoothstep((t1 - t) / 0.08))
            return (bgr, a, x0, y0, op), i
        return None, i

    if args.preview:
        preview_times = cfg.get("previewTimes") or [
            total_dur * (i + 0.5) / 16.0 for i in range(16)
        ]
        cols = 4
        rows = (len(preview_times) + cols - 1) // cols
        tw, th = 480, 270
        sheet = Image.new("RGB", (cols * tw, rows * th), (20, 20, 20))
        draw = ImageDraw.Draw(sheet)
        for slot, sec in enumerate(preview_times):
            fi = min(max(0, total_frames - 1), int(round(sec * fps)))
            cap.set(cv2.CAP_PROP_POS_FRAMES, fi)
            ok, raw = cap.read()
            if not ok:
                continue
            sub_l, _ = get_sub(sec, 0)
            out_bgr = render_frame(raw, sec, shots, backdrop, card_cache, pip_cfg, pip_assets, sub_l, get_chap(sec))
            im = Image.fromarray(cv2.cvtColor(out_bgr, cv2.COLOR_BGR2RGB)).resize((tw, th), Image.Resampling.LANCZOS)
            r, c = divmod(slot, cols)
            ox, oy = c * tw, r * th
            sheet.paste(im, (ox, oy))
            _, _, _, sp_d, _, _, sid = resolve_shot_state(shots, sec)
            lbl = f"{int(sec // 60):02d}:{sec % 60:04.1f} {sid}" + (f" sp={sp_d:.2f}" if sp_d > 0.01 else "")
            draw.rectangle([ox + tw - 220, oy + 6, ox + tw - 6, oy + 26], fill=(15, 15, 15))
            draw.text((ox + tw - 214, oy + 9), lbl, fill=(255, 240, 100))
        out_qa = Path(args.preview)
        out_qa.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(out_qa, quality=92)
        print(f"Saved preview contact sheet -> {out_qa}")

    def run_audio_mix(source_video: Path, out_mp4: Path | None = None, preview_mp3: Path | None = None) -> None:
        mixer = Path(__file__).resolve().parent / "audio-mix.mjs"
        node_bin = shutil.which("node") or "node"
        mix_cmd = [node_bin, str(mixer), "screencast", str(cfg_path), "--video", str(source_video)]
        if out_mp4 is not None:
            mix_cmd += ["--out", str(out_mp4)]
        if preview_mp3 is not None:
            mix_cmd += ["--audio-preview", str(preview_mp3)]
        if args.audio_report:
            mix_cmd += ["--report", str(Path(args.audio_report))]
        subprocess.run(mix_cmd, check=True)

    if args.audio_preview and not args.out:
        src_for_preview = Path(args.remux_audio) if args.remux_audio else vid_path
        run_audio_mix(src_for_preview, preview_mp3=Path(args.audio_preview))

    if args.remux_audio and args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        run_audio_mix(
            Path(args.remux_audio),
            out_mp4=out_path,
            preview_mp3=Path(args.audio_preview) if args.audio_preview else None,
        )
    elif args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            has_audio = bool(
                subprocess.check_output(
                    ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type",
                     "-of", "csv=p=0", str(vid_path)],
                    text=True,
                ).strip()
            )
            do_clean = bool(args.clean_mouth_noise and has_audio)
            do_mix = bool(args.audio_mix)
            render_target = tmp / "raw_audio_out.mp4" if (do_clean or do_mix) else out_path
            cmd = [
                "ffmpeg", "-y", "-loglevel", "warning",
                "-f", "rawvideo", "-pix_fmt", "bgr24",
                "-s", f"{OUT_W}x{OUT_H}", "-r", f"{fps:.6f}", "-i", "pipe:0",
            ]
            if has_audio:
                cmd += ["-i", str(vid_path), "-map", "0:v:0", "-map", "1:a:0", "-c:a", "copy"]
            else:
                cmd += ["-map", "0:v:0"]
            gop = max(1, int(round(fps)))
            cmd += [
                "-c:v", "libx264", "-preset", "fast", "-profile:v", "high",
                "-b:v", "10000k", "-maxrate", "16000k", "-bufsize", "20000k",
                "-g", str(gop), "-keyint_min", str(gop), "-pix_fmt", "yuv420p",
                "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                "-movflags", "+faststart",
                str(render_target),
            ]
            proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
            t0 = time.time()
            sub_hint = 0
            for fi in range(total_frames):
                ok, raw = cap.read()
                if not ok:
                    break
                t = fi / fps
                sub_l, sub_hint = get_sub(t, sub_hint)
                out_bgr = render_frame(raw, t, shots, backdrop, card_cache, pip_cfg, pip_assets, sub_l, get_chap(t))
                proc.stdin.write(out_bgr.tobytes())
            proc.stdin.close()
            if proc.wait() != 0:
                raise RuntimeError("ffmpeg encoding failed")

            cur_video = render_target
            if do_clean:
                clean_target = tmp / "clean_audio_out.mp4" if do_mix else out_path
                cleaner = Path(__file__).resolve().parent / "clean-mouth-noise.py"
                clean_cmd = [sys.executable, str(cleaner), "--input", str(cur_video), "--output", str(clean_target)]
                if cfg.get("transcriptJson"):
                    tp = Path(cfg["transcriptJson"])
                    if not tp.is_absolute():
                        tp = (cfg_path.parent / tp).resolve()
                    clean_cmd += ["--transcript", str(tp)]
                subprocess.run(clean_cmd, check=True)
                cur_video = clean_target

            if do_mix:
                run_audio_mix(
                    cur_video,
                    out_mp4=out_path,
                    preview_mp3=Path(args.audio_preview) if args.audio_preview else None,
                )
            print(f"Rendered {total_frames} frames ({time.time() - t0:.1f}s) -> {out_path}")

    cap.release()


if __name__ == "__main__":
    main()
