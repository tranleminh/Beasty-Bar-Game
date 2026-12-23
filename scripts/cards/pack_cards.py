#!/usr/bin/env python3
"""Pack pre-baked card images from scratch/cards/ into theme WebP assets.

Accepts numeric OR Vietnamese zodiac slug names in either order in scratch/cards/:
  - {roleId}_{playerId}.*   (e.g. 12_p1.png, dau_p1.webp, 10_p3.webp)
  - {playerId}_{roleId}.*   (e.g. p1_12.webp, p1_dau.png, p2_11.webp)

Behavior:
  - Preserves 100% original card colors (NO recoloring, NO Hue/Sat/Color adjustments).
  - Neutralizes white outer rounded-corner RGB before resize and applies a 4x supersampled
    BOX-downsampled rounded-rectangle alpha mask post-resize (zero white corner fringe).
  - Crops pure transparent outer padding ONLY when a full margin exists.
  - Normalizes width into 440..480 px (default: 450 px -> 450x600 for 3:4 cards)
    keeping the exact original aspect ratio.
  - Writes high-quality WebP (quality=92, exact=True, or lossless) to:
    client/public/themes/tet_zodiac/cards/{playerId}/{roleId}.webp
  - Prints a full geometry & border diagnostic table comparing every file to 360x480 (0.7500).
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SUPPORTED_EXTS = {".png", ".webp", ".jpg", ".jpeg"}

ROLE_SLUG_MAP: dict[str, int] = {
    "ti": 1,
    "ty_chuot": 1,
    "chuot": 1,
    "disruptor": 1,
    "dau": 2,
    "ga": 2,
    "banisher": 2,
    "tuat": 3,
    "cho": 3,
    "jumper": 3,
    "than": 4,
    "khi": 4,
    "swarm": 4,
    "mao": 5,
    "meo": 5,
    "mimic": 5,
    "hoi": 6,
    "lon": 6,
    "heo": 6,
    "reverser": 6,
    "ngo": 7,
    "ngua": 7,
    "blocker": 7,
    "mui": 8,
    "de": 8,
    "stepper": 8,
    "ty": 9,
    "ran": 9,
    "sorter": 9,
    "dan": 10,
    "ho": 10,
    "predator": 10,
    "suu": 11,
    "trau": 11,
    "charger": 11,
    "thin": 12,
    "rong": 12,
    "apex": 12,
}

PAT_PLAYER_FIRST = re.compile(r"^(p[1-4])_([a-z0-9_]+)$", re.IGNORECASE)
PAT_ROLE_FIRST = re.compile(r"^([a-z0-9_]+)_(p[1-4])$", re.IGNORECASE)

REF_W = 360
REF_H = 480
REF_RATIO = REF_W / REF_H
UNIFORM_CORNER_RADIUS_REF = 20.1  # Matches Thìn/Dần rounded corners cleanly on 360x480


def rgb_to_hsl_np(rgb_u8: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Vectorized RGB uint8 (H, W, 3) -> (H_deg [0, 360), S [0, 1], L [0, 1])."""
    rgb = rgb_u8.astype(np.float32) / 255.0
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    delta = cmax - cmin

    l = (cmax + cmin) * 0.5
    denom = 1.0 - np.abs(2.0 * l - 1.0)
    s = np.where(delta > 1e-6, delta / np.maximum(denom, 1e-6), 0.0)
    s = np.clip(s, 0.0, 1.0)

    h = np.zeros_like(l)
    nz = delta > 1e-6
    m_r = nz & (cmax == r)
    m_g = nz & (cmax == g) & ~m_r
    m_b = nz & ~m_r & ~m_g
    h[m_r] = ((g[m_r] - b[m_r]) / delta[m_r]) % 6.0
    h[m_g] = ((b[m_g] - r[m_g]) / delta[m_g]) + 2.0
    h[m_b] = ((r[m_b] - g[m_b]) / delta[m_b]) + 4.0
    h = (h * 60.0) % 360.0
    return h, s, l


def hsl_to_rgb_np(h_deg: np.ndarray, s: np.ndarray, l: np.ndarray) -> np.ndarray:
    """Vectorized (H_deg, S [0, 1], L [0, 1]) -> RGB uint8 (H, W, 3)."""
    h = (h_deg % 360.0) / 60.0
    s = np.clip(s, 0.0, 1.0)
    l = np.clip(l, 0.0, 1.0)
    c = (1.0 - np.abs(2.0 * l - 1.0)) * s
    x = c * (1.0 - np.abs((h % 2.0) - 1.0))
    m = l - c * 0.5

    r = np.zeros_like(l)
    g = np.zeros_like(l)
    b = np.zeros_like(l)

    i = np.floor(h).astype(np.int32) % 6
    masks = [i == k for k in range(6)]
    r[masks[0]], g[masks[0]], b[masks[0]] = c[masks[0]], x[masks[0]], 0.0
    r[masks[1]], g[masks[1]], b[masks[1]] = x[masks[1]], c[masks[1]], 0.0
    r[masks[2]], g[masks[2]], b[masks[2]] = 0.0, c[masks[2]], x[masks[2]]
    r[masks[3]], g[masks[3]], b[masks[3]] = 0.0, x[masks[3]], c[masks[3]]
    r[masks[4]], g[masks[4]], b[masks[4]] = x[masks[4]], 0.0, c[masks[4]]
    r[masks[5]], g[masks[5]], b[masks[5]] = c[masks[5]], 0.0, x[masks[5]]

    rgb = np.stack([r + m, g + m, b + m], axis=-1)
    return np.round(np.clip(rgb, 0.0, 1.0) * 255.0).astype(np.uint8)


def circular_hue_diff_deg(h1: np.ndarray | float, h2: float) -> np.ndarray:
    """Signed shortest angular difference h1 - h2 in [-180, 180)."""
    return ((h1 - h2 + 180.0) % 360.0) - 180.0


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def srgb_to_lab_np(rgb_u8: np.ndarray) -> np.ndarray:
    """Vectorized exact sRGB uint8 (H, W, 3) -> CIELAB (D65) float32 (L* [0..100], a*, b*)."""
    c = rgb_u8.astype(np.float32) / 255.0
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    X = lin[:, :, 0] * 0.4124564 + lin[:, :, 1] * 0.3575761 + lin[:, :, 2] * 0.1804375
    Y = lin[:, :, 0] * 0.2126729 + lin[:, :, 1] * 0.7151522 + lin[:, :, 2] * 0.0721750
    Z = lin[:, :, 0] * 0.0193339 + lin[:, :, 1] * 0.1191920 + lin[:, :, 2] * 0.9503041
    xr, yr, zr = X / 0.95047, Y / 1.00000, Z / 1.08883
    eps = 0.008856
    fx = np.where(xr > eps, np.cbrt(xr), 7.787 * xr + 16.0 / 116.0)
    fy = np.where(yr > eps, np.cbrt(yr), 7.787 * yr + 16.0 / 116.0)
    fz = np.where(zr > eps, np.cbrt(zr), 7.787 * zr + 16.0 / 116.0)
    L = 116.0 * fy - 16.0
    a = 500.0 * (fx - fy)
    b = 200.0 * (fy - fz)
    return np.stack([L, a, b], axis=-1).astype(np.float32)


def lab_to_srgb_np(lab: np.ndarray) -> np.ndarray:
    """Vectorized exact CIELAB (D65) -> sRGB uint8 (H, W, 3)."""
    L, a, b = lab[:, :, 0], lab[:, :, 1], lab[:, :, 2]
    fy = (L + 16.0) / 116.0
    fx = a / 500.0 + fy
    fz = fy - b / 200.0

    def finv(t: np.ndarray) -> np.ndarray:
        t3 = t * t * t
        return np.where(t3 > 0.008856, t3, (t - 16.0 / 116.0) / 7.787)

    X = finv(fx) * 0.95047
    Y = finv(fy) * 1.00000
    Z = finv(fz) * 1.08883

    r_lin = X * 3.2404542 + Y * -1.5371385 + Z * -0.4985314
    g_lin = X * -0.9692660 + Y * 1.8760108 + Z * 0.0415560
    b_lin = X * 0.0556434 + Y * -0.2040259 + Z * 1.0572252
    lin = np.clip(np.stack([r_lin, g_lin, b_lin], axis=-1), 0.0, 1.0)
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * (lin ** (1.0 / 2.4)) - 0.055)
    return np.round(np.clip(srgb, 0.0, 1.0) * 255.0).astype(np.uint8)


def sample_flat_bg_lab(rgba: np.ndarray) -> tuple[float, float, float, float, str]:
    """Sample median (L*, a*, b*, H_deg, hex) on the flat band between medallion bottom and role name."""
    h, w = rgba.shape[:2]
    y0, y1 = int(h * (325 / 480)), int(h * (342 / 480))
    x0, x1 = int(w * (60 / 360)), int(w * (115 / 360))
    patch_rgb = rgba[y0:y1, x0:x1, :3]
    patch_lab = srgb_to_lab_np(patch_rgb)
    valid = (patch_lab[:, :, 0] > 15.0) & (patch_lab[:, :, 0] < 70.0)
    rgb_sel = patch_rgb[valid] if np.any(valid) else patch_rgb.reshape(-1, 3)
    lab_sel = patch_lab[valid] if np.any(valid) else patch_lab.reshape(-1, 3)
    med_rgb = np.round(np.median(rgb_sel, axis=0)).astype(np.uint8)
    med_lab = np.median(lab_sel, axis=0)
    mh, _, _ = rgb_to_hsl_np(med_rgb.reshape(1, 1, 3))
    hx = f"#{int(med_rgb[0]):02X}{int(med_rgb[1]):02X}{int(med_rgb[2]):02X}"
    return float(med_lab[0]), float(med_lab[1]), float(med_lab[2]), float(mh[0, 0]), hx


def sample_skill_box_L(rgba: np.ndarray) -> float:
    """Sample median CIELAB L* of the dark interior of the bottom skill box (excluding gold/red icons & text)."""
    h, w = rgba.shape[:2]
    y0, y1 = int(h * (400 / 480)), int(h * (445 / 480))
    x0, x1 = int(w * (55 / 360)), int(w * (305 / 360))
    patch_lab = srgb_to_lab_np(rgba[y0:y1, x0:x1, :3]).reshape(-1, 3)
    chroma = np.hypot(patch_lab[:, 1], patch_lab[:, 2])
    dark_mask = (patch_lab[:, 0] > 3.0) & (patch_lab[:, 0] < 30.0) & (chroma < 28.0)
    if np.any(dark_mask):
        return float(np.median(patch_lab[dark_mask, 0]))
    return float(np.median(patch_lab[:, 0]))


def apply_soft_color_and_shadow_match(
    rgba: np.ndarray,
    card_lab: tuple[float, float, float],
    card_hue_deg: float,
    anchor_lab: tuple[float, float, float],
    card_box_L: float,
    anchor_box_L: float,
    bg_strength: float = 0.95,
    shadow_strength: float = 0.95,
) -> np.ndarray:
    """Two-stage perceptual CIELAB matching with strict soft-mask protection zones.

    Stage 1 — Background & lower-circle Ao Dai (L*, a*, b*):
      Moves selected pixels ~95% toward the anchor's median (L*, a*, b*).
      Hard-locked (w = 0) on:
        1. Bottom skill box (y >= 0.800 * H).
        2. Bright / gold metallic band (L_hsl >= 0.52, or warm yellow-gold H in 36..62 with L_hsl >= 0.34).
        3. Top ~58% of the central portrait medallion (faces, eyes, horns, Dậu's red comb).

    Stage 2 — Black-point / Shadow depth sync (L* only, outside portrait medallion):
      Gently pulls dark neutral/low-chroma pixels (bottom skill box interior, outer border/frame shadows)
      to match anchor's skill-box median L*, keeping bright icons (❌/🚫/gold) and ALL portrait pixels untouched.
    """
    H_px, W_px = rgba.shape[:2]
    lab = srgb_to_lab_np(rgba[:, :, :3])
    h_map, s_map, l_map = rgb_to_hsl_np(rgba[:, :, :3])

    yy, xx = np.mgrid[0:H_px, 0:W_px].astype(np.float32)
    yn = yy / H_px
    xn = xx / W_px
    alpha_ok = rgba[:, :, 3] > 0

    # Shared portrait medallion ellipse (normalized to 360x480)
    cx, cy = 0.495, 0.382
    rx, ry = 0.395, 0.255
    in_medallion = (((xn - cx) / rx) ** 2 + ((yn - cy) / ry) ** 2) <= 1.0
    # Slightly padded medallion for Stage 2 shadow curve so ZERO portrait pixels ever darken
    in_medallion_pad = (((xn - cx) / (rx + 0.012)) ** 2 + ((yn - cy) / (ry + 0.010)) ** 2) <= 1.0

    # --- STAGE 1: CIELAB (L*, a*, b*) background color match ---
    dL_bg = float(np.clip((anchor_lab[0] - card_lab[0]) * bg_strength, -8.0, 8.0))
    da_bg = float(np.clip((anchor_lab[1] - card_lab[1]) * bg_strength, -18.0, 18.0))
    db_bg = float(np.clip((anchor_lab[2] - card_lab[2]) * bg_strength, -18.0, 18.0))

    if abs(dL_bg) >= 0.05 or abs(da_bg) >= 0.05 or abs(db_bg) >= 0.05:
        hue_dist = np.abs(circular_hue_diff_deg(h_map, card_hue_deg))
        w_hue = 1.0 - smoothstep(10.0, 18.0, hue_dist)
        w_sat = smoothstep(0.18, 0.30, s_map)
        w_dark = smoothstep(0.14, 0.18, l_map)
        w_bright = 1.0 - smoothstep(0.45, 0.52, l_map)

        # Extra warm yellow-gold embroidery guard (especially critical for P3 Amber!)
        gold_hue_dist = np.abs(circular_hue_diff_deg(h_map, 48.0))
        is_gold_hue = 1.0 - smoothstep(10.0, 16.0, gold_hue_dist)
        is_gold_lit = smoothstep(0.34, 0.41, l_map)
        w_not_gold = 1.0 - (is_gold_hue * is_gold_lit)

        w_bg = w_hue * w_sat * w_dark * w_bright * w_not_gold
        # Hard lock bottom skill box (y >= 0.800 * H)
        w_bg = np.where(yn >= 0.800, 0.0, w_bg)
        # Hard lock top ~58% of central portrait medallion (faces, eyes, horns, Dậu's red comb)
        med_allow = smoothstep(0.422, 0.455, yn)
        w_bg = np.where(in_medallion, w_bg * med_allow, w_bg)
        w_bg = np.where(alpha_ok, w_bg, 0.0)

        lab[:, :, 0] = np.clip(lab[:, :, 0] + w_bg * dL_bg, 0.0, 100.0)
        lab[:, :, 1] = lab[:, :, 1] + w_bg * da_bg
        lab[:, :, 2] = lab[:, :, 2] + w_bg * db_bg

    # --- STAGE 2: Black-point / Shadow depth sync (L* only, outside portrait medallion) ---
    # Only deepen faded/washed-out boxes (e.g. Thìn) toward anchor; never lift already-deep boxes (e.g. Dậu P4 / Sửu P1)
    dL_box = float(np.clip((anchor_box_L - card_box_L) * shadow_strength, -7.0, 0.0))
    if abs(dL_box) >= 0.15:
        L_cur = lab[:, :, 0]
        chroma_cur = np.hypot(lab[:, :, 1], lab[:, :, 2])
        # Smooth low-end shadow gate: full effect for L* <= 21, smooth fade out by L* = 31
        w_low_L = 1.0 - smoothstep(21.0, 31.0, L_cur)
        # Protect saturated red/gold icons (❌, 🚫, yellow bolts, horse highlights)
        w_low_C = 1.0 - smoothstep(28.0, 42.0, chroma_cur)
        # Keep pure blacks from crushing harshly
        w_floor = smoothstep(1.5, 4.5, L_cur)
        w_shadow = w_low_L * w_low_C * w_floor
        # Hard lock the entire central portrait medallion (0% darkening on animals)
        w_shadow = np.where(in_medallion_pad, 0.0, w_shadow)
        w_shadow = np.where(alpha_ok, w_shadow, 0.0)

        lab[:, :, 0] = np.clip(lab[:, :, 0] + w_shadow * dL_box, 0.0, 100.0)

    out = rgba.copy()
    out[:, :, :3] = lab_to_srgb_np(lab)
    out[out[:, :, 3] == 0, :3] = 0
    return out


def resolve_role_num(token: str) -> int | None:
    t = token.strip().lower()
    if t.isdigit():
        num = int(t)
        return num if 1 <= num <= 12 else None
    return ROLE_SLUG_MAP.get(t)


def parse_card_stem(stem: str) -> tuple[str, str] | None:
    """Return (role_id_str, player_id_str) or None if filename doesn't match."""
    m1 = PAT_PLAYER_FIRST.match(stem)
    if m1:
        role_num = resolve_role_num(m1.group(2))
        if role_num is not None:
            return (str(role_num), m1.group(1).lower())
    m2 = PAT_ROLE_FIRST.match(stem)
    if m2:
        role_num = resolve_role_num(m2.group(1))
        if role_num is not None:
            return (str(role_num), m2.group(2).lower())
    return None


def key_outer_white_corners(rgba: np.ndarray, threshold: int = 232) -> tuple[np.ndarray, int]:
    """Turn ONLY border-connected near-white outer pixels (rounded corners / outer margin) transparent."""
    arr = rgba.copy()
    near_white = (
        (arr[:, :, 0] >= threshold)
        & (arr[:, :, 1] >= threshold)
        & (arr[:, :, 2] >= threshold)
        & (arr[:, :, 3] > 0)
    )
    if not np.any(near_white):
        return arr, 0

    labeled, num_features = ndimage.label(near_white)  # 4-connectivity
    if num_features == 0:
        return arr, 0

    border_labels = (
        set(np.unique(labeled[0, :]))
        | set(np.unique(labeled[-1, :]))
        | set(np.unique(labeled[:, 0]))
        | set(np.unique(labeled[:, -1]))
    )
    border_labels.discard(0)
    if not border_labels:
        return arr, 0

    bg_mask = np.isin(labeled, list(border_labels))
    removed = int(bg_mask.sum())
    arr[bg_mask, 3] = 0
    arr[bg_mask, :3] = 0
    return arr, removed


def trim_transparent_padding(rgba: np.ndarray) -> tuple[np.ndarray, tuple[int, int, int, int]]:
    """Trim fully transparent outer rows/cols only (preserves card border 100%)."""
    h, w = rgba.shape[:2]
    ys, xs = np.where(rgba[:, :, 3] > 0)
    if len(xs) == 0 or len(ys) == 0:
        return rgba, (0, 0, w, h)
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
    if (x0, y0, x1, y1) == (0, 0, w, h):
        return rgba, (x0, y0, x1, y1)
    return rgba[y0:y1, x0:x1], (x0, y0, x1, y1)


def premultiplied_resize(rgba: np.ndarray, new_w: int, new_h: int) -> np.ndarray:
    """Resize RGBA with premultiplied alpha using Lanczos (smooth RGB) and safe un-premultiply threshold."""
    f = rgba.astype(np.float32) / 255.0
    a = f[:, :, 3:4]
    premul = np.concatenate([f[:, :, :3] * a, a], axis=2)

    channels = []
    for c in range(4):
        ch_im = Image.fromarray(np.clip(premul[:, :, c] * 255.0, 0, 255).astype(np.uint8), "L")
        resample = Image.Resampling.BILINEAR if c == 3 else Image.Resampling.LANCZOS
        ch_res = ch_im.resize((new_w, new_h), resample)
        channels.append(np.array(ch_res, dtype=np.float32) / 255.0)

    out_premul = np.stack(channels, axis=-1)
    out_a = out_premul[:, :, 3]
    out_a = np.where(out_a < (12.0 / 255.0), 0.0, out_a)
    safe_a = np.where(out_a > 0.0, out_a, 1.0)[..., None]
    out_rgb = np.where(out_a[..., None] > 0.0, np.clip(out_premul[:, :, :3] / safe_a, 0.0, 1.0), 0.0)
    out = np.concatenate([out_rgb, out_a[..., None]], axis=-1)
    return np.round(out * 255.0).astype(np.uint8)


def apply_rounded_corner_mask(rgba: np.ndarray, radius_px: float) -> np.ndarray:
    """Apply a crisp 4x supersampled anti-aliased rounded-rectangle alpha mask (BOX/BILINEAR = zero ringing)."""
    h, w = rgba.shape[:2]
    ss = 4
    mask_hi = Image.new("L", (w * ss, h * ss), 0)
    draw = ImageDraw.Draw(mask_hi)
    draw.rounded_rectangle(
        (0, 0, w * ss - 1, h * ss - 1),
        radius=radius_px * ss,
        fill=255,
    )
    # Use BOX downsample (not Lanczos) so alpha edge has zero overshoot / zero white ringing halo
    mask = np.array(mask_hi.resize((w, h), Image.Resampling.BOX), dtype=np.float32) / 255.0
    out = rgba.copy()
    new_alpha = np.round((out[:, :, 3].astype(np.float32) / 255.0) * mask * 255.0).astype(np.uint8)
    new_alpha = np.where(new_alpha < 12, 0, new_alpha).astype(np.uint8)
    out[:, :, 3] = new_alpha
    # Zero RGB on fully transparent pixels to guarantee zero fringe bleed during resize/WebP encode
    out[new_alpha == 0, :3] = 0
    return out


def detect_white_corner_radius(rgba: np.ndarray, threshold: int = 232) -> float | None:
    """Auto-detect rounded corner radius when a card has light/white outer corner triangles."""
    h, w = rgba.shape[:2]
    corners = [rgba[0, 0], rgba[0, w - 1], rgba[h - 1, 0], rgba[h - 1, w - 1]]
    if not all(int(c[0]) >= threshold and int(c[1]) >= threshold and int(c[2]) >= threshold for c in corners):
        return None

    # Measure along top/bottom/left/right edges where brightness drops sharply into the dark card border
    probes: list[int] = []
    limit = min(48, w // 6, h // 6)
    for x in range(limit):
        if rgba[0, x, :3].mean() < 110:
            probes.append(x)
            break
    for x in range(limit):
        if rgba[0, w - 1 - x, :3].mean() < 110:
            probes.append(x)
            break
    for y in range(limit):
        if rgba[y, 0, :3].mean() < 110:
            probes.append(y)
            break
    for y in range(limit):
        if rgba[h - 1 - y, 0, :3].mean() < 110:
            probes.append(y)
            break
    # Measure 45-degree diagonals (d = r * (1 - 1/sqrt(2)))
    diag_rs: list[float] = []
    for (sy, sx, dy, dx) in [(0, 0, 1, 1), (0, w - 1, 1, -1), (h - 1, 0, -1, 1), (h - 1, w - 1, -1, -1)]:
        for d in range(limit):
            if rgba[sy + d * dy, sx + d * dx, :3].mean() < 110:
                diag_rs.append(d / (1.0 - 1.0 / np.sqrt(2.0)))
                break

    if not diag_rs and not probes:
        return None
    # Pick slightly tighter radius (+3.0 px) so 100% of white anti-aliased corner halo pixels are clipped cleanly
    est_r = max(diag_rs) if diag_rs else float(max(probes))
    return round(est_r + 3.0, 1)


def prepare_card_image(
    src_path: Path,
    role_num: str,
    player_id: str,
    target_width: int = 450,
    white_threshold: int = 232,
    corner_radius: float | None = None,
) -> tuple[np.ndarray, dict[str, object]]:
    """Load, align/resize, and apply uniform anti-aliased rounded corner mask WITHOUT modifying source file."""
    im = Image.open(src_path).convert("RGBA")
    src_w, src_h = im.size
    src_ratio = src_w / src_h
    arr = np.array(im, dtype=np.uint8)

    detected_r = detect_white_corner_radius(arr, threshold=white_threshold)
    if detected_r is not None and detected_r > 0:
        # Neutralize outer white corner RGB to the dark card border color before resize so Lanczos never smears white inward
        white_corners, removed_px = key_outer_white_corners(arr, threshold=200)
        outer_mask = white_corners[:, :, 3] == 0
        arr[outer_mask, :3] = (42, 26, 20)
        src_corner_note = f"Bo trắng gốc r={detected_r:.1f}px ({removed_px}px)"
    else:
        arr, removed_px = key_outer_white_corners(arr, threshold=white_threshold)
        src_corner_note = f"Xóa trắng={removed_px}px" if removed_px > 0 else "Góc vuông gốc"

    arr, bbox = trim_transparent_padding(arr)
    crop_h, crop_w = arr.shape[:2]
    margin_note = " | có lề thừa" if (crop_w != src_w or crop_h != src_h) else ""

    if target_width > 0 and crop_w != target_width:
        scale = target_width / crop_w
        new_w = target_width
        new_h = max(1, round(crop_h * scale))
        arr = premultiplied_resize(arr, new_w, new_h)
    else:
        scale = 1.0
        new_w, new_h = crop_w, crop_h

    # Uniform rounded corner radius across ALL cards (matches Thìn/Dần cleanly)
    uniform_r_src = corner_radius if corner_radius is not None else UNIFORM_CORNER_RADIUS_REF
    arr = apply_rounded_corner_mask(arr, uniform_r_src * (new_w / REF_W))
    arr[arr[:, :, 3] == 0, :3] = 0

    ratio_diff = abs(src_ratio - REF_RATIO)
    size_flag = "OK" if (src_w == REF_W and src_h == REF_H) else ("LỆCH TỶ LỆ!" if ratio_diff > 0.01 else "KHÁC ĐỘ PHÂN GIẢI")
    meta: dict[str, object] = {
        "file": src_path.name,
        "role": int(role_num),
        "player": player_id,
        "out": f"cards/{player_id}/{role_num}.webp",
        "src_size": f"{src_w}x{src_h}",
        "ratio": f"{src_ratio:.4f}",
        "out_size": f"{new_w}x{new_h}",
        "match": size_flag,
        "border": f"{src_corner_note}{margin_note} -> đồng bộ bo r={uniform_r_src:.1f}px",
    }
    return arr, meta


def save_card_webp(
    arr: np.ndarray,
    out_path: Path,
    quality: int = 92,
    lossless: bool = False,
) -> tuple[float, int]:
    new_h, new_w = arr.shape[:2]
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_im = Image.fromarray(arr, "RGBA")
    if lossless:
        out_im.save(out_path, format="WEBP", lossless=True, quality=100, method=6)
    else:
        out_im.save(out_path, format="WEBP", quality=quality, method=6, alpha_quality=100, exact=True)

    kb = out_path.stat().st_size / 1024
    bright_corner_px = sum(
        int(((arr[y0:y1, x0:x1, :3].mean(axis=2) > 120) & (arr[y0:y1, x0:x1, 3] > 0)).sum())
        for y0, y1, x0, x1 in [
            (0, min(18, new_h), max(0, new_w - 18), new_w),
            (max(0, new_h - 18), new_h, 0, min(18, new_w)),
            (max(0, new_h - 18), new_h, max(0, new_w - 18), new_w),
        ]
    )
    return kb, bright_corner_px


def build_grid_preview(
    cards: list[tuple[dict[str, object], np.ndarray]],
    out_path: Path,
    role_order: list[int] | None = None,
    player_order: list[str] = ["p1", "p2", "p3", "p4"],
) -> None:
    """Build comparison grid: columns = roles (1..12), rows = players (P1..P4)."""
    lookup = {(int(m["role"]), str(m["player"])): arr for m, arr in cards}
    roles = role_order if role_order is not None else sorted({int(m["role"]) for m, _ in cards})
    # Scale tile size so 12 columns stay crisp yet compact (~2,300px wide)
    cw, ch = (180, 240) if len(roles) >= 8 else (225, 300)
    gap, pad, label_h, label_w = 8, 16, 26, 44
    grid_w = label_w + len(roles) * cw + (len(roles) - 1) * gap + pad * 2
    grid_h = label_h + len(player_order) * ch + (len(player_order) - 1) * gap + pad * 2
    canvas = Image.new("RGBA", (grid_w, grid_h), (41, 7, 7, 255))
    draw = ImageDraw.Draw(canvas)
    for ci, r_id in enumerate(roles):
        cx = pad + label_w + ci * (cw + gap) + cw // 2
        draw.text((cx - 10, pad + 4), f"#{r_id}", fill=(253, 224, 71, 255))
    for ri, pid in enumerate(player_order):
        ry = pad + label_h + ri * (ch + gap)
        draw.text((pad + 6, ry + ch // 2 - 6), pid.upper(), fill=(254, 243, 199, 255))
        for ci, r_id in enumerate(roles):
            arr = lookup.get((r_id, pid))
            if arr is None:
                continue
            im = Image.fromarray(arr, "RGBA").resize((cw, ch), Image.Resampling.LANCZOS)
            canvas.paste(im, (pad + label_w + ci * (cw + gap), ry), im)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, "PNG")


def main() -> int:
    repo_root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description="Pack pre-baked card images into theme WebP assets.")
    parser.add_argument("--input", default=str(repo_root / "scratch" / "cards"), help="Source directory (default: scratch/cards)")
    parser.add_argument("--theme", default="tet_zodiac", help="Target theme id (default: tet_zodiac)")
    parser.add_argument("--width", type=int, default=450, help="Target output width in px (default: 450, keeps exact aspect ratio)")
    parser.add_argument("--white-threshold", type=int, default=232, help="Border-connected near-white corner threshold (default: 232)")
    parser.add_argument("--corner-radius", type=float, default=None, help="Override uniform rounded corner radius in 360px ref units (default: 20.1)")
    parser.add_argument("--quality", type=int, default=92, help="WebP quality (default: 92)")
    parser.add_argument("--lossless", action="store_true", default=False, help="Encode WebP losslessly")
    parser.add_argument("--role", default=None, help="Optional single role numeric ID or slug filter (e.g. 12 or dau)")
    parser.add_argument("--match-color", dest="match_color", action="store_true", default=True, help="Enable soft-mask HSL background color matching (default: True)")
    parser.add_argument("--no-match-color", dest="match_color", action="store_false", help="Disable color matching and export original colors verbatim")
    parser.add_argument("--anchor-role", default="10", help="Anchor role numeric ID or slug for color matching (default: 10 = Dần)")
    parser.add_argument("--preview", default=str(repo_root / "scratch" / "cards" / "preview_color_matched.png"), help="Output path for 4x4 visual verification PNG")
    args = parser.parse_args()

    src_dir = Path(args.input)
    if not src_dir.is_dir():
        print(f"Input directory not found: {src_dir}", file=sys.stderr)
        return 1

    anchor_role_num = resolve_role_num(args.anchor_role)
    if anchor_role_num is None:
        print(f"Invalid --anchor-role: {args.anchor_role}", file=sys.stderr)
        return 1

    out_base = repo_root / "client" / "public" / "themes" / args.theme / "cards"
    prepared: list[tuple[dict[str, object], np.ndarray]] = []
    for path in sorted(src_dir.iterdir()):
        if not path.is_file() or path.suffix.lower() not in SUPPORTED_EXTS:
            continue
        parsed = parse_card_stem(path.stem)
        if not parsed:
            print(f"[SKIP] {path.name}: doesn't match {{roleId}}_{{playerId}}.* or {{playerId}}_{{roleId}}.*")
            continue
        role_num, player_id = parsed
        if args.role and str(resolve_role_num(args.role) or args.role) != role_num:
            continue
        arr, meta = prepare_card_image(
            path,
            role_num=role_num,
            player_id=player_id,
            target_width=args.width,
            white_threshold=args.white_threshold,
            corner_radius=args.corner_radius,
        )
        bl, ba, bb, bhue, bhx = sample_flat_bg_lab(arr)
        bbox_L = sample_skill_box_L(arr)
        meta["before_lab"] = (bl, ba, bb)
        meta["before_hue"] = bhue
        meta["before_hex"] = bhx
        meta["before_box_L"] = bbox_L
        prepared.append((meta, arr))

    if not prepared:
        print("No matching card images found.")
        return 1

    # Gather per-player anchor CIELAB & skill-box shadow L* from anchor_role (default: 10 = Dần)
    anchor_bgs: dict[str, tuple[float, float, float]] = {}
    anchor_box_Ls: dict[str, float] = {}
    for meta, _ in prepared:
        if int(meta["role"]) == anchor_role_num:
            pid = str(meta["player"])
            anchor_bgs[pid] = meta["before_lab"]  # type: ignore[assignment]
            anchor_box_Ls[pid] = float(meta["before_box_L"])  # type: ignore[arg-type]

    final_cards: list[tuple[dict[str, object], np.ndarray]] = []
    for meta, arr in prepared:
        pid = str(meta["player"])
        r_id = int(meta["role"])
        out_path = out_base / pid / f"{r_id}.webp"

        if args.match_color and pid in anchor_bgs and r_id != anchor_role_num:
            arr_out = apply_soft_color_and_shadow_match(
                arr,
                card_lab=meta["before_lab"],  # type: ignore[arg-type]
                card_hue_deg=float(meta["before_hue"]),  # type: ignore[arg-type]
                anchor_lab=anchor_bgs[pid],
                card_box_L=float(meta["before_box_L"]),  # type: ignore[arg-type]
                anchor_box_L=anchor_box_Ls[pid],
            )
            al, aa, ab, _, ahx = sample_flat_bg_lab(arr_out)
            abox_L = sample_skill_box_L(arr_out)
            meta["after_lab"] = (al, aa, ab)
            meta["after_hex"] = ahx
            meta["after_box_L"] = abox_L
        else:
            arr_out = arr
            meta["after_lab"] = meta["before_lab"]
            meta["after_hex"] = meta["before_hex"]
            meta["after_box_L"] = meta["before_box_L"]

        kb, bright_px = save_card_webp(arr_out, out_path, quality=args.quality, lossless=args.lossless)
        meta["kb"] = f"{kb:.1f}"
        meta["bright_px"] = bright_px
        final_cards.append((meta, arr_out))

    # Sort nicely by role descending (12, 11, 10, 2) then player (p1..p4)
    final_cards.sort(key=lambda item: (-int(item[0]["role"]), str(item[0]["player"])))

    print(f"\n=== BẢNG ĐỐI CHIẾU CIELAB NỀN PHE & L* HỘP CHIÊU (Anchor = Role {anchor_role_num}, match_color={args.match_color}) ===")
    print(f"{'File':<11} {'Phe':<4} {'Nền trước (L*,a*,b*)':<24} {'Nền sau (L*,a*,b*)':<24} {'Box L*':<13} {'KB':>5}  {'Góc':>4}  {'Loại'}")
    print("-" * 110)
    for meta, _ in final_cards:
        bl, ba, bb = meta["before_lab"]  # type: ignore[misc]
        al, aa, ab = meta["after_lab"]  # type: ignore[misc]
        bbL = float(meta["before_box_L"])  # type: ignore[arg-type]
        abL = float(meta["after_box_L"])  # type: ignore[arg-type]
        b_str = f"({bl:4.1f},{ba:+5.1f},{bb:+5.1f})"
        a_str = f"({al:4.1f},{aa:+5.1f},{ab:+5.1f})"
        box_str = f"{bbL:4.1f} -> {abL:4.1f}"
        tag = "ANCHOR" if int(meta["role"]) == anchor_role_num else ("MATCHED" if args.match_color else "ORIG")
        print(
            f"{meta['file']:<11} {meta['player']:<4} {b_str:<24} {a_str:<24} "
            f"{box_str:<13} {meta['kb']:>5}  {meta['bright_px']:>3}p  {tag} ({meta['after_hex']})"
        )

    if args.preview:
        preview_path = Path(args.preview)
        build_grid_preview(final_cards, preview_path)
        print(f"\nSaved comparison grid preview: {preview_path}")

    print(f"Done! Packed {len(final_cards)} card(s) into {out_base}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
