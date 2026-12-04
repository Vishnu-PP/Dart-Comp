"""Image-pixel -> canonical board-mm mapping via a homography.

Solved from >=4 point correspondences with a direct linear transform (DLT).
Uses numpy only (no OpenCV) so it can be unit-tested anywhere numpy is present.
"""

from __future__ import annotations

from typing import Iterable, Sequence

import numpy as np

Point = Sequence[float]


def solve_homography(src: Iterable[Point], dst: Iterable[Point]) -> np.ndarray:
    """Return the 3x3 H with H @ [u,v,1]^T ~ [x,y,1]^T for src->dst pairs.

    src: image pixels (u, v). dst: canonical board mm (x, y). Needs >=4 pairs;
    more are least-squares fitted, which is what we want from hand-clicked
    calibration points.
    """
    src = np.asarray(src, dtype=float)
    dst = np.asarray(dst, dtype=float)
    if src.shape != dst.shape or src.shape[0] < 4 or src.shape[1] != 2:
        raise ValueError("need matching lists of >=4 (x, y) points")

    # Normalise both sets (Hartley) for a well-conditioned solve.
    src_n, t_src = _normalise(src)
    dst_n, t_dst = _normalise(dst)

    rows = []
    for (u, v), (x, y) in zip(src_n, dst_n):
        rows.append([-u, -v, -1, 0, 0, 0, u * x, v * x, x])
        rows.append([0, 0, 0, -u, -v, -1, u * y, v * y, y])
    _, _, vh = np.linalg.svd(np.asarray(rows))
    h = vh[-1].reshape(3, 3)

    # Undo the normalisation: H = T_dst^-1 @ H_n @ T_src.
    h = np.linalg.inv(t_dst) @ h @ t_src
    if abs(h[2, 2]) > 1e-12:
        h = h / h[2, 2]
    return h


def apply_homography(h: np.ndarray, pt: Point) -> tuple[float, float]:
    """Map one image pixel (u, v) to board mm (x, y)."""
    v = h @ np.array([pt[0], pt[1], 1.0])
    if abs(v[2]) < 1e-12:
        raise ValueError("point maps to infinity")
    return float(v[0] / v[2]), float(v[1] / v[2])


def _normalise(pts: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    c = pts.mean(axis=0)
    d = np.sqrt(((pts - c) ** 2).sum(axis=1)).mean()
    s = np.sqrt(2) / d if d > 1e-12 else 1.0
    t = np.array([[s, 0, -s * c[0]], [0, s, -s * c[1]], [0, 0, 1]])
    out = (pts - c) * s
    return out, t


def reprojection_error(h: np.ndarray, src: Iterable[Point], dst: Iterable[Point]) -> float:
    """Mean distance (board mm) between mapped src points and dst targets.

    A calibration quality read-out: small = the clicked points fit the board.
    """
    src = np.asarray(src, dtype=float)
    dst = np.asarray(dst, dtype=float)
    errs = [np.hypot(*(np.subtract(apply_homography(h, s), d))) for s, d in zip(src, dst)]
    return float(np.mean(errs))
