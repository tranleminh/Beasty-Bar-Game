#!/usr/bin/env python3
"""Batch palette-swap P1 character clips into P2, P3, P4 using OKLab/HSV red-range filtering.

Preserves binary alpha (0/255) and all non-costume pixels (skin, eyes, gold trim, outlines).
Supports protecting upper head/face regions (e.g. rooster comb) via --protect-above-y and/or
--protect-mask <png>.

Also emits a 4-player dark-background comparison sheet:
  scratch/sprites/preview_{roleId}_{clip}_4p.png

Target team lacquer colors (matching client/src/utils/playerColors.ts):
  - p1: #C8232C (Đỏ son — source)
  - p2: #148F6E (Xanh ngọc)
  - p3: #D97706 (Cam hổ phách)
  - p4: #7E3AF2 (Tím hoàng gia)

Example:
  python scripts/sprites/recolor_character.py --role 12
  python scripts/sprites/recolor_character.py --role 2 --protect-above-y 34
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

CANVAS_W = 180
CANVAS_H = 240

PLAYER_TARGETS: dict[str, tuple[int, int, int]] = {
    "p2": (0x14, 0x8F, 0x6E),  # #148F6E Xanh ngọc
    "p3": (0xD9, 0x77, 0x06),  # #D97706 Cam hổ phách
    "p4": (0x7E, 0x3A, 0xF2),  # #7E3AF2 Tím hoàng gia
}


def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * (c ** (1.0 / 2.4)) - 0.055)


def rgb_to_oklab(rgb: np.ndarray) -> np.ndarray:
    lin = srgb_to_linear(rgb)
    r, g, b = lin[..., 0], lin[..., 1], lin[..., 2]

    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b

    l_ = np.cbrt(np.maximum(l, 0.0))
    m_ = np.cbrt(np.maximum(m, 0.0))
    s_ = np.cbrt(np.maximum(s, 0.0))

    L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_
    a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_
    b_out = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
    return np.stack([L, a, b_out], axis=-1)


def oklab_to_rgb(lab: np.ndarray) -> np.ndarray:
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b

    l = l_ ** 3
    m = m_ ** 3
    s = s_ ** 3

    r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    b_out = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return linear_to_srgb(np.stack([r, g, b_out], axis=-1))


def build_red_costume_mask(
    arr: np.ndarray,
    protect_above_y: int | None,
    protect_mask: np.ndarray | None,
    protect_boxes: list[tuple[int, int, int, int]],
    frame_w: int,
    min_chroma: float,
    hue_low: float,
    hue_high: float,
) -> np.ndarray:
    rgb = arr[:, :, :3].astype(np.float32) / 255.0
    alpha = arr[:, :, 3]
    lab = rgb_to_oklab(rgb)
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    chroma = np.sqrt(a * a + b * b)
    hue_deg = np.degrees(np.arctan2(b, a))  # Red sits roughly near 15..38 deg (and -25..15 for crimson/magenta)

    # Filter vivid crimson / lacquer red pixels in OKLab space, avoiding warm gold/skin (higher hue > ~48 deg)
    is_visible = alpha >= 128
    is_red = (hue_deg >= hue_low) & (hue_deg <= hue_high)
    is_vivid = chroma >= min_chroma
    # Avoid replacing very bright peach highlights or near-black outlines
    is_mid_lum = (L >= 0.16) & (L <= 0.88)

    mask = is_visible & is_red & is_vivid & is_mid_lum

    # Apply per-frame Y protection (e.g. rooster comb / headpiece)
    if protect_above_y is not None and protect_above_y > 0:
        h = arr.shape[0]
        y_indices = np.arange(h)[:, None]
        mask &= y_indices >= protect_above_y

    # Apply per-frame rectangular box protections (x0, y0, x1, y1), e.g. horizontal flying dragon head
    if protect_boxes:
        h, w = arr.shape[0], arr.shape[1]
        step = frame_w if (frame_w > 0 and w % frame_w == 0) else w
        num_frames = max(1, w // step)
        for x0, y0, x1, y1 in protect_boxes:
            for fi in range(num_frames):
                base_x = fi * step
                bx0 = max(base_x, base_x + max(0, x0))
                bx1 = min(base_x + step, base_x + min(step, x1))
                by0 = max(0, y0)
                by1 = min(h, y1)
                if bx1 > bx0 and by1 > by0:
                    mask[by0:by1, bx0:bx1] = False

    if protect_mask is not None:
        # Tile protect_mask horizontally if strip is multi-frame and mask is single-frame
        if protect_mask.shape == mask.shape:
            mask &= ~protect_mask
        elif protect_mask.shape[0] == mask.shape[0] and mask.shape[1] % protect_mask.shape[1] == 0:
            reps = mask.shape[1] // protect_mask.shape[1]
            tiled = np.tile(protect_mask, (1, reps))
            mask &= ~tiled
        else:
            raise ValueError(
                f"Protect mask size {protect_mask.shape[::-1]} does not match sprite size {mask.shape[::-1]}"
            )

    return mask


def recolor_strip(
    src_img: Image.Image,
    target_rgb: tuple[int, int, int],
    mask: np.ndarray,
) -> Image.Image:
    arr = np.array(src_img.convert("RGBA"), dtype=np.uint8)
    out = arr.copy()
    if not np.any(mask):
        return Image.fromarray(out, mode="RGBA")

    rgb = arr[:, :, :3].astype(np.float32) / 255.0
    lab = rgb_to_oklab(rgb)

    target_lab = rgb_to_oklab(np.array(target_rgb, dtype=np.float32) / 255.0)
    target_L, target_a, target_b = float(target_lab[0]), float(target_lab[1]), float(target_lab[2])
    target_chroma = float(np.sqrt(target_a * target_a + target_b * target_b))
    target_dir_a = target_a / max(target_chroma, 1e-6)
    target_dir_b = target_b / max(target_chroma, 1e-6)

    sel_L = lab[mask, 0]
    sel_a = lab[mask, 1]
    sel_b = lab[mask, 2]
    sel_chroma = np.sqrt(sel_a * sel_a + sel_b * sel_b)

    # Preserve shading contrast by centering lightness around the masked costume's median lightness
    median_L = float(np.median(sel_L))
    median_chroma = max(float(np.median(sel_chroma)), 1e-4)

    new_L = np.clip(sel_L + (target_L - median_L) * 0.55, 0.08, 0.94)
    chroma_ratio = np.clip(sel_chroma / median_chroma, 0.45, 1.35)
    new_chroma = np.clip(target_chroma * chroma_ratio, 0.03, 0.32)

    new_lab = np.stack(
        [
            new_L,
            new_chroma * target_dir_a,
            new_chroma * target_dir_b,
        ],
        axis=-1,
    )
    new_rgb = np.round(oklab_to_rgb(new_lab) * 255.0).astype(np.uint8)
    out[mask, :3] = new_rgb
    # Strictly keep original binary alpha
    out[:, :, 3] = arr[:, :, 3]
    return Image.fromarray(out, mode="RGBA")


def save_preview_4p(
    images: dict[str, Image.Image],
    out_path: Path,
    frame_w: int = CANVAS_W,
    frame_h: int = CANVAS_H,
) -> None:
    order = ["p1", "p2", "p3", "p4"]
    pad = 12
    sheet_w = pad * (len(order) + 1) + frame_w * len(order)
    sheet_h = frame_h + pad * 2
    bg = Image.new("RGBA", (sheet_w, sheet_h), (24, 12, 12, 255))

    for i, pid in enumerate(order):
        strip = images[pid]
        # Crop first frame for quick side-by-side comparison
        fw = min(frame_w, strip.width)
        fh = min(frame_h, strip.height)
        frame = strip.crop((0, 0, fw, fh))
        x = pad + i * (frame_w + pad) + (frame_w - fw) // 2
        y = pad + (frame_h - fh)
        bg.paste(frame, (x, y), frame)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    bg.save(out_path, format="PNG")


def main() -> int:
    parser = argparse.ArgumentParser(description="Recolor P1 costume clips into P2/P3/P4 WebP strips.")
    parser.add_argument("--role", required=True, help="Role numeric ID (1..12, e.g. 12 for Thin)")
    parser.add_argument("--clip", default=None, help="Optional single clip stem to recolor (e.g. dash); default: all clips")
    parser.add_argument("--frame-w", type=int, default=CANVAS_W, help="Single-frame width in px for preview & protect-box tiling (default: 180)")
    parser.add_argument("--frame-h", type=int, default=CANVAS_H, help="Single-frame height in px for preview (default: 240)")
    parser.add_argument("--protect-above-y", type=int, default=None, help="Protect pixels with y < this value (e.g. rooster comb)")
    parser.add_argument("--protect-box", action="append", default=[], help="Protect per-frame rectangle x0,y0,x1,y1 (exclusive max); repeatable")
    parser.add_argument("--protect-mask", default=None, help="Optional PNG mask (white/alpha>0 = protected from recolor)")
    parser.add_argument("--min-chroma", type=float, default=0.075, help="Minimum OKLab chroma to treat as costume red (default: 0.075)")
    parser.add_argument("--hue-low", type=float, default=-28.0, help="Lower OKLab hue bound in degrees (default: -28)")
    parser.add_argument("--hue-high", type=float, default=38.0, help="Upper OKLab hue bound in degrees (default: 38)")
    args = parser.parse_args()

    role_id = str(args.role).strip()
    repo_root = Path(__file__).resolve().parents[2]
    sprites_root = repo_root / "client" / "public" / "themes" / "tet_zodiac" / "sprites"
    p1_dir = sprites_root / "p1" / role_id

    if not p1_dir.is_dir():
        print(f"ERROR: P1 clip directory not found: {p1_dir}", file=sys.stderr)
        return 1

    clips = sorted(p for p in p1_dir.iterdir() if p.is_file() and p.suffix.lower() in {".webp", ".png"})
    if args.clip:
        wanted = str(args.clip).strip()
        clips = [p for p in clips if p.stem == wanted]
    if not clips:
        print(f"ERROR: No matching .webp/.png clips found in {p1_dir}", file=sys.stderr)
        return 1

    protect_boxes: list[tuple[int, int, int, int]] = []
    for raw_box in args.protect_box:
        parts = [int(v.strip()) for v in raw_box.split(",")]
        if len(parts) != 4:
            print("ERROR: --protect-box must be x0,y0,x1,y1", file=sys.stderr)
            return 1
        protect_boxes.append((parts[0], parts[1], parts[2], parts[3]))

    protect_mask: np.ndarray | None = None
    if args.protect_mask:
        mask_img = Image.open(args.protect_mask).convert("RGBA")
        mask_arr = np.array(mask_img, dtype=np.uint8)
        protect_mask = (mask_arr[:, :, 3] > 127) & (
            (mask_arr[:, :, 0] > 127) | (mask_arr[:, :, 1] > 127) | (mask_arr[:, :, 2] > 127)
        )

    preview_dir = repo_root / "scratch" / "sprites"

    for clip_path in clips:
        clip_name = clip_path.stem
        src_img = Image.open(clip_path).convert("RGBA")
        src_arr = np.array(src_img, dtype=np.uint8)
        mask = build_red_costume_mask(
            src_arr,
            protect_above_y=args.protect_above_y,
            protect_mask=protect_mask,
            protect_boxes=protect_boxes,
            frame_w=args.frame_w,
            min_chroma=args.min_chroma,
            hue_low=args.hue_low,
            hue_high=args.hue_high,
        )

        variants: dict[str, Image.Image] = {"p1": src_img}
        for pid, target_rgb in PLAYER_TARGETS.items():
            recolored = recolor_strip(src_img, target_rgb, mask)
            out_path = sprites_root / pid / role_id / f"{clip_name}.webp"
            out_path.parent.mkdir(parents=True, exist_ok=True)
            recolored.save(out_path, format="WEBP", lossless=True, quality=100, method=6)
            variants[pid] = recolored

        preview_path = preview_dir / f"preview_{role_id}_{clip_name}_4p.png"
        save_preview_4p(variants, preview_path, frame_w=args.frame_w, frame_h=args.frame_h)
        pct = (float(np.count_nonzero(mask)) / max(1, int(np.count_nonzero(src_arr[:, :, 3] >= 128)))) * 100.0
        print(f"Recolored {clip_name}: {pct:.1f}% opaque pixels swapped -> P2/P3/P4 | Preview: {preview_path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
