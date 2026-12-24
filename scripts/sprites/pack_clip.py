#!/usr/bin/env python3
"""Pack loose PNG frames for a single character clip into a lossless horizontal WebP strip.

Canvas: 96x128 px per frame, binary alpha (0/255), Nearest-Neighbor resize only if needed,
horizontally centered, bottom feet anchored at y = 122 px (6 px bottom padding).

Example:
  python scripts/sprites/pack_clip.py --role 12 --clip idle --input scratch/sprites/raw/12/idle --fps 6 --loop
  python scripts/sprites/pack_clip.py --role 12 --clip roar_front --frames f1.png f2.png f3.png --fps 8 --no-loop
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Iterable

import numpy as np
from PIL import Image
from scipy import ndimage

CANVAS_W = 180
CANVAS_H = 240
FLOOR_Y = 232  # 8 px bottom margin on 240 px tall canvas
ALPHA_THRESHOLD = 128
DEFAULT_MAX_HOLE_AREA = 40


def enforce_binary_alpha(
    img: Image.Image,
    frame_label: str = "",
    max_hole_area: int = DEFAULT_MAX_HOLE_AREA,
    pre_key_rgb: np.ndarray | None = None,
) -> Image.Image:
    """Convert alpha to binary 0/255 and guard against small closed interior holes (eyes/teeth/highlights).

    Only border-connected transparent regions and large enclosed gaps (> max_hole_area px,
    such as between arm/torso/tail) remain transparent by default. For small closed holes
    (<= max_hole_area px), original RGB is automatically restored with alpha=255 when available
    (either preserved pre-key RGB in the input frame or an optional pre_key_rgb reference image);
    otherwise a clear warning is printed with the frame name, area, and bounding box.
    """
    rgba = img.convert("RGBA")
    arr = np.array(rgba, dtype=np.uint8)
    raw_rgb = arr[:, :, :3].copy()
    mask = arr[:, :, 3] >= ALPHA_THRESHOLD

    trans = ~mask
    if np.any(trans):
        labeled, num_features = ndimage.label(trans)  # 4-connectivity matches pixel flood-fill
        if num_features > 0:
            border_labels = (
                set(np.unique(labeled[0, :]))
                | set(np.unique(labeled[-1, :]))
                | set(np.unique(labeled[:, 0]))
                | set(np.unique(labeled[:, -1]))
            )
            border_labels.discard(0)

            for lbl_id in range(1, num_features + 1):
                if lbl_id in border_labels:
                    continue
                hole_mask = labeled == lbl_id
                area = int(hole_mask.sum())
                if area > max_hole_area:
                    continue

                ys, xs = np.where(hole_mask)
                bbox = f"({int(xs.min())},{int(ys.min())})->({int(xs.max())},{int(ys.max())})"
                label_prefix = f"[{frame_label}] " if frame_label else ""

                if pre_key_rgb is not None and pre_key_rgb.shape[:2] == arr.shape[:2]:
                    arr[hole_mask, :3] = pre_key_rgb[hole_mask, :3]
                    mask[hole_mask] = True
                    print(
                        f"[AUTO-HEAL] {label_prefix}restored interior hole area={area} px "
                        f"bbox={bbox} from pre-key reference."
                    )
                elif np.any(raw_rgb[hole_mask] > 0):
                    arr[hole_mask, :3] = raw_rgb[hole_mask]
                    mask[hole_mask] = True
                    print(
                        f"[AUTO-HEAL] {label_prefix}restored interior hole area={area} px "
                        f"bbox={bbox} from preserved pre-key RGB."
                    )
                else:
                    print(
                        f"[WARN] {label_prefix}closed interior transparent hole detected: "
                        f"area={area} px (<= {max_hole_area}), bbox={bbox}. "
                        f"Verify eyes/teeth/highlights or pass --orig-ref to auto-restore."
                    )

    arr[:, :, 3] = np.where(mask, 255, 0).astype(np.uint8)
    # Zero RGB on fully transparent pixels for cleaner lossless WebP compression
    arr[~mask, :3] = 0
    return Image.fromarray(arr, mode="RGBA")


def defringe_outer_light_edges(
    img: Image.Image,
    passes: int = 2,
    min_lum: float = 120.0,
    max_sat: float = 0.30,
    frame_label: str = "",
) -> Image.Image:
    """Peel bright low-saturation halo pixels ONLY from the exterior silhouette edge.

    Strictly checks 4-connected neighbors of border-connected transparent background so
    interior white eye sclera, teeth, cream trousers, and enclosed highlights are NEVER touched.
    Dark brown/black outlines (lum < min_lum), yellow dragon scales, and red Ao Dai (sat > max_sat)
    remain 100% intact.
    """
    if passes <= 0:
        return img
    arr = np.array(img.convert("RGBA"), dtype=np.uint8)
    mask = arr[:, :, 3] >= ALPHA_THRESHOLD
    struct4 = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], dtype=bool)
    total_removed = 0

    for _ in range(passes):
        trans = ~mask
        if not np.any(trans):
            break
        labeled, num = ndimage.label(trans)
        if num == 0:
            break
        border_labels = (
            set(np.unique(labeled[0, :]))
            | set(np.unique(labeled[-1, :]))
            | set(np.unique(labeled[:, 0]))
            | set(np.unique(labeled[:, -1]))
        )
        border_labels.discard(0)
        if not border_labels:
            break

        ext_bg = np.isin(labeled, list(border_labels))
        outer_edge = mask & ndimage.binary_dilation(ext_bg, structure=struct4)
        if not np.any(outer_edge):
            break

        rgb = arr[:, :, :3].astype(np.float32)
        lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
        cmax = np.maximum(np.maximum(rgb[:, :, 0], rgb[:, :, 1]), rgb[:, :, 2])
        cmin = np.minimum(np.minimum(rgb[:, :, 0], rgb[:, :, 1]), rgb[:, :, 2])
        sat = np.where(cmax > 0.0, (cmax - cmin) / np.maximum(cmax, 1.0), 0.0)

        peel = outer_edge & (lum >= min_lum) & (sat <= max_sat)
        removed = int(peel.sum())
        if removed == 0:
            break
        mask[peel] = False
        arr[peel, 3] = 0
        arr[peel, :3] = 0
        total_removed += removed

    if total_removed > 0 and frame_label:
        print(f"[DEFRINGE] [{frame_label}] peeled {total_removed} bright outer-edge halo px ({passes} pass max).")
    return Image.fromarray(arr, mode="RGBA")


def crop_to_content(img: Image.Image) -> Image.Image:
    arr = np.array(img, dtype=np.uint8)
    ys, xs = np.where(arr[:, :, 3] > 0)
    if len(xs) == 0 or len(ys) == 0:
        return img
    return img.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def normalize_frame(
    src_path: Path,
    canvas_w: int = CANVAS_W,
    canvas_h: int = CANVAS_H,
    floor_y: int = FLOOR_Y,
    target_height: int | None = None,
    max_height: int | None = None,
    trim: bool = True,
    scale: float = 1.0,
    max_hole_area: int = DEFAULT_MAX_HOLE_AREA,
    orig_ref_path: Path | None = None,
    defringe_light: bool = False,
    defringe_passes: int = 2,
) -> Image.Image:
    pre_key_rgb: np.ndarray | None = None
    if orig_ref_path is not None and orig_ref_path.is_file():
        pre_key_rgb = np.array(Image.open(orig_ref_path).convert("RGB"), dtype=np.uint8)

    img = enforce_binary_alpha(
        Image.open(src_path),
        frame_label=src_path.name,
        max_hole_area=max_hole_area,
        pre_key_rgb=pre_key_rgb,
    )
    if defringe_light:
        img = defringe_outer_light_edges(
            img,
            passes=defringe_passes,
            frame_label=src_path.name,
        )
    if trim:
        img = crop_to_content(img)

    w, h = img.size
    if w == 0 or h == 0:
        return Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))

    # Preserve pre-aligned canvas_w x canvas_h frames verbatim when --no-trim is used
    if not trim and (w, h) == (canvas_w, canvas_h) and target_height is None and scale == 1.0:
        return img

    if target_height is not None and target_height > 0:
        ratio = target_height / h
        target_w = max(1, round(w * ratio))
        target_h = target_height
    else:
        target_w = max(1, round(w * scale)) if scale != 1.0 else w
        target_h = max(1, round(h * scale)) if scale != 1.0 else h

    # Clamp to canvas while keeping clean headroom above the floor line
    effective_max_h = max_height if max_height is not None else max(1, floor_y - 4)
    fit_ratio = min(1.0, canvas_w / target_w, effective_max_h / target_h)
    if fit_ratio < 1.0:
        target_w = max(1, int(round(target_w * fit_ratio)))
        target_h = max(1, int(round(target_h * fit_ratio)))

    if (target_w, target_h) != (w, h):
        img = img.resize((target_w, target_h), Image.Resampling.NEAREST)
        img = enforce_binary_alpha(img)

    canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    paste_x = (canvas_w - target_w) // 2
    paste_y = floor_y - target_h
    canvas.paste(img, (paste_x, paste_y), img)
    return canvas


def collect_frame_paths(input_dir: str | None, explicit_frames: Iterable[str] | None) -> list[Path]:
    paths: list[Path] = []
    if explicit_frames:
        for f in explicit_frames:
            p = Path(f)
            if not p.is_file():
                raise FileNotFoundError(f"Frame not found: {p}")
            paths.append(p)
    elif input_dir:
        d = Path(input_dir)
        if not d.is_dir():
            raise FileNotFoundError(f"Input directory not found: {d}")
        paths = sorted(p for p in d.iterdir() if p.is_file() and p.suffix.lower() in {".png", ".webp"})
    if not paths:
        raise ValueError("No input PNG/WebP frames found. Pass --input <dir> or --frames <f1> <f2> ...")
    return paths


def save_ghost_overlay(
    clip_frame: Image.Image,
    ghost_ref_path: Path,
    ghost_out_path: Path,
    ref_frame_w: int | None = None,
    floor_y: int = FLOOR_Y,
) -> None:
    """Create a Cyan (idle ref) vs Magenta (new clip) diagnostic overlay PNG on dark background."""
    ref_strip = Image.open(ghost_ref_path).convert("RGBA")
    if ref_frame_w and ref_frame_w <= ref_strip.width and ref_strip.width % ref_frame_w == 0:
        rw = ref_frame_w
    elif ref_strip.width % 220 == 0:
        rw = 220
    elif ref_strip.width % 180 == 0:
        rw = 180
    else:
        rw = min(ref_strip.width, clip_frame.width)
    rh = ref_strip.height
    ref_f0 = ref_strip.crop((0, 0, rw, rh))

    cw = max(clip_frame.width, ref_f0.width)
    ch = max(clip_frame.height, ref_f0.height)
    bg = np.full((ch, cw, 4), (18, 10, 14, 255), dtype=np.uint8)

    # Paste both centered horizontally & bottom-aligned to the same canvas
    ref_canvas = np.zeros((ch, cw), dtype=bool)
    rx = (cw - ref_f0.width) // 2
    ry = ch - ref_f0.height
    ref_arr = np.array(ref_f0, dtype=np.uint8)
    ref_canvas[ry : ry + ref_f0.height, rx : rx + ref_f0.width] = ref_arr[:, :, 3] >= ALPHA_THRESHOLD

    clip_canvas = np.zeros((ch, cw), dtype=bool)
    cx = (cw - clip_frame.width) // 2
    cy = ch - clip_frame.height
    clip_arr = np.array(clip_frame, dtype=np.uint8)
    clip_canvas[cy : cy + clip_frame.height, cx : cx + clip_frame.width] = clip_arr[:, :, 3] >= ALPHA_THRESHOLD

    # Additive-style diagnostic colors: Cyan = idle only, Magenta = move only, White = exact overlap!
    only_ref = ref_canvas & ~clip_canvas
    only_clip = clip_canvas & ~ref_canvas
    both = ref_canvas & clip_canvas
    bg[only_ref, :3] = (0, 235, 255)    # Cyan
    bg[only_clip, :3] = (255, 45, 200)  # Magenta
    bg[both, :3] = (242, 242, 248)      # White overlap

    # Draw subtle horizontal guide at floor_y - 1 (bottommost pixel line)
    if 0 <= floor_y - 1 < ch:
        bg[floor_y - 1, :, :3] = (80, 255, 120)

    ghost_out_path.parent.mkdir(parents=True, exist_ok=True)
    # Save at 2x nearest zoom so pixel alignment is super easy to inspect
    Image.fromarray(bg, "RGBA").resize((cw * 2, ch * 2), Image.Resampling.NEAREST).save(ghost_out_path, "PNG")
    print(f"Saved ghost overlay: {ghost_out_path} ({cw}x{ch} @ 2x) | Cyan=ref, Magenta=new, White=overlap")


def main() -> int:
    parser = argparse.ArgumentParser(description="Pack PNG frames into a 180x240 lossless horizontal WebP clip.")
    parser.add_argument("--role", required=True, help="Role numeric ID (1..12, e.g. 12 for Thin)")
    parser.add_argument("--clip", required=True, help="Clip name (e.g. idle, move, dash, flee, roar_front, roar_rear)")
    parser.add_argument("--player", default="p1", help="Target player folder (default: p1)")
    parser.add_argument("--input", dest="input_dir", help="Directory containing ordered PNG frames")
    parser.add_argument("--frames", nargs="+", help="Explicit ordered list of frame PNG paths")
    parser.add_argument("--out", dest="output_path", help="Optional explicit output WebP path")
    parser.add_argument("--fps", type=float, default=6.0, help="Playback FPS (default: 6)")
    parser.add_argument("--loop", dest="loop", action="store_true", default=True, help="Clip loops (default: True)")
    parser.add_argument("--no-loop", dest="loop", action="store_false", help="One-shot clip (stops on last frame)")
    parser.add_argument("--flip-x", action="store_true", default=False, help="Mark flipX metadata true in output JSON")
    parser.add_argument("--no-trim", action="store_true", default=False, help="Keep original frame bounds without trimming transparent margins")
    parser.add_argument("--scale", type=float, default=1.0, help="Optional Nearest-Neighbor scale factor before fitting canvas")
    parser.add_argument("--target-height", type=int, default=None, help="Target character height in pixels (e.g. 214 for Thin on 180x240 canvas)")
    parser.add_argument("--max-height", type=int, default=None, help="Optional max character height in pixels (default: floor_y - 4)")
    parser.add_argument("--floor-y", type=int, default=FLOOR_Y, help="Bottom foot anchor Y in px (default: 230)")
    parser.add_argument("--max-hole-area", type=int, default=DEFAULT_MAX_HOLE_AREA, help="Warn/heal enclosed transparent holes <= N px (default: 40)")
    parser.add_argument("--canvas-w", type=int, default=CANVAS_W, help="Frame width in px (default: 180)")
    parser.add_argument("--canvas-h", type=int, default=CANVAS_H, help="Frame height in px (default: 240)")
    parser.add_argument("--orig-ref", dest="orig_ref", default=None, help="Optional unkeyed reference PNG/dir matching frame size for auto-healing small interior holes")
    parser.add_argument("--defringe-light", action="store_true", default=False, help="Peel bright low-saturation anti-alias halo pixels on the exterior outline edge (protects eyes & warm/saturated colors)")
    parser.add_argument("--defringe-passes", type=int, default=2, help="Number of outer-edge defringe passes when --defringe-light is enabled (default: 2)")
    parser.add_argument("--ghost-ref", dest="ghost_ref", default=None, help="Optional reference idle.webp path for Cyan/Magenta alignment ghost overlay")
    parser.add_argument("--ghost-out", dest="ghost_out", default=None, help="Output PNG path for --ghost-ref overlay")
    args = parser.parse_args()

    role_id = str(args.role).strip()
    clip_name = args.clip.strip()
    frame_paths = collect_frame_paths(args.input_dir, args.frames)

    def resolve_orig_ref(frame_path: Path) -> Path | None:
        if not args.orig_ref:
            return None
        ref_p = Path(args.orig_ref)
        if ref_p.is_file():
            return ref_p
        if ref_p.is_dir():
            candidate = ref_p / frame_path.name
            return candidate if candidate.is_file() else None
        return None

    canvas_w = int(args.canvas_w)
    canvas_h = int(args.canvas_h)

    normalized = [
        normalize_frame(
            p,
            canvas_w=canvas_w,
            canvas_h=canvas_h,
            floor_y=args.floor_y,
            target_height=args.target_height,
            max_height=args.max_height,
            trim=not args.no_trim,
            scale=args.scale,
            max_hole_area=args.max_hole_area,
            orig_ref_path=resolve_orig_ref(p),
            defringe_light=args.defringe_light,
            defringe_passes=args.defringe_passes,
        )
        for p in frame_paths
    ]

    strip_w = canvas_w * len(normalized)
    strip = Image.new("RGBA", (strip_w, canvas_h), (0, 0, 0, 0))
    for i, frame in enumerate(normalized):
        strip.paste(frame, (i * canvas_w, 0), frame)

    if args.output_path:
        out_path = Path(args.output_path)
    else:
        repo_root = Path(__file__).resolve().parents[2]
        out_path = (
            repo_root
            / "client"
            / "public"
            / "themes"
            / "tet_zodiac"
            / "sprites"
            / args.player
            / role_id
            / f"{clip_name}.webp"
        )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    strip.save(out_path, format="WEBP", lossless=True, quality=100, method=6)

    if args.ghost_ref and args.ghost_out:
        ref_p = Path(args.ghost_ref)
        if ref_p.is_file():
            save_ghost_overlay(
                normalized[0],
                ghost_ref_path=ref_p,
                ghost_out_path=Path(args.ghost_out),
                ref_frame_w=canvas_w,
                floor_y=args.floor_y,
            )
        else:
            print(f"[WARN] --ghost-ref not found: {ref_p}")

    meta = {
        "frames": len(normalized),
        "fps": int(args.fps) if float(args.fps).is_integer() else args.fps,
        "loop": bool(args.loop),
    }
    if args.flip_x:
        meta["flipX"] = True
    if canvas_w != CANVAS_W or canvas_h != CANVAS_H:
        meta["frameWidth"] = canvas_w
        meta["frameHeight"] = canvas_h

    print(f"Saved: {out_path} ({strip_w}x{canvas_h}, {len(normalized)} frames)")
    print("theme.json clip snippet:")
    print(json.dumps({clip_name: meta}, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
