"""Vision-based dart scoring for Dart-Comp.

geometry  -- point (board mm) -> {n, m}, pure, dependency-free.
homography -- image pixels -> board mm, numpy only.
calibrate -- click tool to build config.json (needs OpenCV).
detect    -- live capture, dart detection, POST to the app (needs OpenCV).
"""

from .geometry import (
    BoardSpec,
    CALIBRATION_POINTS,
    Hit,
    ORDER,
    score_point,
    sector_number,
)
from .homography import apply_homography, reprojection_error, solve_homography

__all__ = [
    "BoardSpec",
    "CALIBRATION_POINTS",
    "Hit",
    "ORDER",
    "score_point",
    "sector_number",
    "apply_homography",
    "reprojection_error",
    "solve_homography",
]
