#!/usr/bin/env python3
"""Pack pre-baked card images from scratch/cards/ into theme WebP assets.

Accepts both naming conventions in scratch/cards/:
  - {roleId}_{playerId}.*   (e.g. 12_p1.png, 12_p2.webp)
  - {playerId}_{roleId}.*   (e.g. p1_12.webp, p2_12.png)

Behavior:
  - Preserves 100% original card colors (NO recoloring, NO palette quantization).
  - Detects and converts ONLY border-connected near-white outer corners/margins
    to transparent alpha (0) so rounded cards sit cleanly on dark boards.
  - Crops pure transparent/empty outer padding ONLY when a full margin exists
    (never clips into the card's gold frame or rounded corners).
  - Normalizes width into 440..480 px (default: 450 px -> 450x600 for 3:4 cards)
    keeping the exact original aspect ratio.
  - Writes high-quality WebP (lossless or quality=92) to:
    client/public/themes/tet_zodiac/cards/{playerId}/{roleId}.webp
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
PAT_ROLE_FIRST = re.compile(r"^(\d{1,2})_(p[1-4])$", re.IGNORECASE)
PAT_PLAYER_FIRST = re.compile(r"^(p[1-4])_(\d{1,2})$", re.IGNORECASE)


def parse_card_stem(stem: str) -> tuple[str, str] | None:
    """Return (role_id_str, player_id_str) or None if filename doesn't match."""
    m1 = PAT_ROLE_FIRST.match(stem)
    if m1:
        role_num = int(m1.group(1))
        if 1 <= role_num <= 12:
            return (str(role_num), m1.group(2).lower())
    m2 = PAT_PLAYER_FIRST.match(stem)
    if m2:
        role_num = int(m2.group(2))
        if 1 <= role_num <= 12:
            return (str(role_num), m2.group(1).lower())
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


def pack_one_card(
    src_path: Path,
    out_path: Path,
    target_width: int = 450,
    white_threshold: int = 232,
    corner_radius: float | None = None,
    quality: int = 92,
    lossless: bool = False,
) -> None:
    im = Image.open(src_path).convert("RGBA")
    src_w, src_h = im.size
    arr = np.array(im, dtype=np.uint8)

    detected_r = corner_radius if corner_radius is not None else detect_white_corner_radius(arr, threshold=white_threshold)
    if detected_r is not None and detected_r > 0:
        # Neutralize outer white corner RGB to the dark card border color before resize so Lanczos never smears white inward
        white_corners, _ = key_outer_white_corners(arr, threshold=200)
        outer_mask = white_corners[:, :, 3] == 0
        arr[outer_mask, :3] = (42, 26, 20)
        corner_note = f"rounded_mask_r={detected_r}px (scaled post-resize)"
    else:
        arr, removed_px = key_outer_white_corners(arr, threshold=white_threshold)
        corner_note = f"removed_white={removed_px}px"

    arr, bbox = trim_transparent_padding(arr)
    crop_h, crop_w = arr.shape[:2]

    if target_width > 0 and crop_w != target_width:
        scale = target_width / crop_w
        new_w = target_width
        new_h = max(1, round(crop_h * scale))
        arr = premultiplied_resize(arr, new_w, new_h)
    else:
        scale = 1.0
        new_w, new_h = crop_w, crop_h

    # Apply the 4x supersampled rounded-corner mask AFTER resize to eliminate Lanczos alpha ringing
    if detected_r is not None and detected_r > 0:
        arr = apply_rounded_corner_mask(arr, detected_r * scale)

    # Re-zero RGB on transparent pixels after mask/resize
    arr[arr[:, :, 3] == 0, :3] = 0

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_im = Image.fromarray(arr, "RGBA")
    if lossless:
        out_im.save(out_path, format="WEBP", lossless=True, quality=100, method=6)
    else:
        out_im.save(out_path, format="WEBP", quality=quality, method=6, alpha_quality=100, exact=True)

    kb = out_path.stat().st_size / 1024
    print(
        f"Packed {src_path.name} -> {out_path.relative_to(out_path.parents[5])} | "
        f"src={src_w}x{src_h} crop_bbox={bbox} {corner_note} -> "
        f"out={new_w}x{new_h} ratio={new_w/new_h:.4f} ({kb:.1f} KB, {'lossless' if lossless else f'q{quality}'})"
    )


def main() -> int:
    repo_root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description="Pack pre-baked card images into theme WebP assets.")
    parser.add_argument("--input", default=str(repo_root / "scratch" / "cards"), help="Source directory (default: scratch/cards)")
    parser.add_argument("--theme", default="tet_zodiac", help="Target theme id (default: tet_zodiac)")
    parser.add_argument("--width", type=int, default=450, help="Target output width in px (default: 450, keeps exact aspect ratio)")
    parser.add_argument("--white-threshold", type=int, default=232, help="Border-connected near-white corner threshold (default: 232)")
    parser.add_argument("--corner-radius", type=float, default=None, help="Optional explicit rounded corner radius in source px (default: auto-detect when corners are white)")
    parser.add_argument("--quality", type=int, default=92, help="WebP quality (default: 92)")
    parser.add_argument("--lossless", action="store_true", default=False, help="Encode WebP losslessly")
    parser.add_argument("--role", default=None, help="Optional single role numeric ID filter (e.g. 12)")
    args = parser.parse_args()

    src_dir = Path(args.input)
    if not src_dir.is_dir():
        print(f"Input directory not found: {src_dir}", file=sys.stderr)
        return 1

    out_base = repo_root / "client" / "public" / "themes" / args.theme / "cards"
    packed = 0
    for path in sorted(src_dir.iterdir()):
        if not path.is_file() or path.suffix.lower() not in SUPPORTED_EXTS:
            continue
        parsed = parse_card_stem(path.stem)
        if not parsed:
            print(f"[SKIP] {path.name}: doesn't match {{roleId}}_{{playerId}}.* or {{playerId}}_{{roleId}}.*")
            continue
        role_num, player_id = parsed
        if args.role and str(int(args.role)) != role_num:
            continue
        out_path = out_base / player_id / f"{role_num}.webp"
        pack_one_card(
            path,
            out_path,
            target_width=args.width,
            white_threshold=args.white_threshold,
            corner_radius=args.corner_radius,
            quality=args.quality,
            lossless=args.lossless,
        )
        packed += 1

    if packed == 0:
        print("No matching card images found.")
        return 1

    print(f"Done! Packed {packed} card(s) into {out_base}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
