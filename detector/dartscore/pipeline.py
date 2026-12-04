"""Dart-detection pipeline pieces, kept pure so they can be tested headless.

Flow per dart: a frame settles after motion -> diff against the last stable
frame -> the new blob is the dart -> find the tip (entry point) -> map through
the homography -> score -> a confidence from how cleanly it read.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from .config import DetectCfg
from .geometry import BoardSpec, Hit, score_point
from .homography import apply_homography


def to_gray(frame: np.ndarray) -> np.ndarray:
    g = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    return cv2.GaussianBlur(g, (5, 5), 0)


def mean_abs_diff(a: np.ndarray, b: np.ndarray) -> float:
    """Average per-pixel change -- used for motion / settle detection."""
    return float(np.mean(cv2.absdiff(a, b)))


def new_blob_mask(baseline_gray: np.ndarray, cur_gray: np.ndarray, cfg: DetectCfg) -> np.ndarray:
    """Binary mask of what appeared since the baseline (the new dart)."""
    diff = cv2.absdiff(cur_gray, baseline_gray)
    _, mask = cv2.threshold(diff, cfg.diff_threshold, 255, cv2.THRESH_BINARY)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel, iterations=1)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=2)
    return mask


def largest_contour(mask: np.ndarray, cfg: DetectCfg):
    """Biggest changed region within the dart size band, or None."""
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    best = None
    best_area = 0.0
    for c in contours:
        a = cv2.contourArea(c)
        if a < cfg.min_blob_area or a > cfg.max_blob_area:
            continue
        if a > best_area:
            best, best_area = c, a
    return best, best_area


def axis_endpoints(contour) -> tuple[tuple[float, float], tuple[float, float]]:
    """The two far ends of the blob along its longest axis (a dart is a streak)."""
    pts = contour.reshape(-1, 2).astype(float)
    centre = pts.mean(axis=0)
    # Principal axis via PCA: the top right-singular vector of the centred points.
    _, _, vh = np.linalg.svd(pts - centre)
    axis = vh[0]
    proj = (pts - centre) @ axis
    a = tuple((centre + axis * proj.min()).tolist())
    b = tuple((centre + axis * proj.max()).tolist())
    return a, b


def entry_point(contour, board_centre_px: tuple[float, float], rule: str = "inner") -> tuple[float, float]:
    """Pick the blob end that is the dart tip on the board surface.

    'inner'  -> the end nearest the board centre (default: a front-ish camera
                sees the barrel/flight stick outward, tip sits inward).
    'outer'  -> the opposite end.
    'lowest' -> the lower end in the image (tip below the flight).
    """
    a, b = axis_endpoints(contour)
    if rule == "lowest":
        return a if a[1] > b[1] else b
    da = (a[0] - board_centre_px[0]) ** 2 + (a[1] - board_centre_px[1]) ** 2
    db = (b[0] - board_centre_px[0]) ** 2 + (b[1] - board_centre_px[1]) ** 2
    inner = a if da < db else b
    outer = b if da < db else a
    return outer if rule == "outer" else inner


def ring_confidence(hit: Hit, spec: BoardSpec) -> float:
    """Lower confidence when the radius sits near a ring boundary (S/D/T is iffy)."""
    boundaries = [
        spec.r_double_bull,
        spec.r_single_bull,
        spec.r_triple_inner,
        spec.r_triple_outer,
        spec.r_double_inner,
        spec.r_double_outer,
    ]
    margin = min(abs(hit.r - b) for b in boundaries)
    # ~full confidence 4mm+ from any boundary, falling off close to one.
    return max(0.0, min(1.0, margin / 4.0))


def blob_confidence(area: float, contour, cfg: DetectCfg) -> float:
    """A streaky, dart-sized blob is trustworthy; a blob or a smear less so."""
    a, b = axis_endpoints(contour)
    length = ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5
    width = max(1.0, area / max(1.0, length))
    elongation = length / width
    size_ok = 1.0 if cfg.min_blob_area * 2 <= area <= cfg.max_blob_area * 0.6 else 0.6
    return max(0.0, min(1.0, (elongation / 6.0))) * size_ok


@dataclass
class Detection:
    hit: Hit
    point_px: tuple[float, float]
    confidence: float
    area: float


def detect_in_frame(
    baseline_gray: np.ndarray,
    cur_gray: np.ndarray,
    H: np.ndarray,
    spec: BoardSpec,
    board_centre_px: tuple[float, float],
    cfg: DetectCfg,
    entry_rule: str = "inner",
) -> Detection | None:
    """Run the full read on a settled frame. None if no credible dart appeared."""
    mask = new_blob_mask(baseline_gray, cur_gray, cfg)
    contour, area = largest_contour(mask, cfg)
    if contour is None:
        return None
    px = entry_point(contour, board_centre_px, entry_rule)
    x, y = apply_homography(H, px)
    hit = score_point(x, y, spec)
    conf = min(ring_confidence(hit, spec), blob_confidence(area, contour, cfg))
    # A miss (off the board) is reported confidently as a miss, not withheld.
    if hit.m == 0:
        conf = 0.9
    return Detection(hit=hit, point_px=px, confidence=round(conf, 3), area=area)
