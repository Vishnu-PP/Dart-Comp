"""Map a point on the board to a dart score {n, m}.

Canonical board coordinates: origin at the bull centre, x pointing right,
y pointing UP, in millimetres. 20 is straight up, 6 at 3 o'clock, 3 at the
bottom, 11 at 9 o'clock -- the standard board. The detector's homography maps
camera pixels into this system; everything here is pure geometry with no deps,
so it can be unit-tested without a camera, OpenCV or numpy.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

# Numbers clockwise from the top of a standard board (same list the web app uses).
ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]

# Multiplier codes shared with the web app: 0 miss, 1 single, 2 double, 3 triple.
MISS, SINGLE, DOUBLE, TRIPLE = 0, 1, 2, 3

# Points to click during calibration, in order, with their canonical mm targets.
# The four are the outer edge of the scoring area at 12/3/6/9 o'clock (aligned
# with 20/6/3/11), plus the bull centre. Clear, repeatable spots to click.
CALIBRATION_POINTS = [
    ("Outer edge of 20 (top)", (0.0, 170.0)),
    ("Outer edge of 6 (right)", (170.0, 0.0)),
    ("Outer edge of 3 (bottom)", (0.0, -170.0)),
    ("Outer edge of 11 (left)", (-170.0, 0.0)),
    ("Bull centre", (0.0, 0.0)),
]


@dataclass(frozen=True)
class BoardSpec:
    """Ring radii from the bull centre, in millimetres.

    Defaults are the official steel-tip spec. Soft-tip boards are a touch
    larger but the *ratios* are what matter once a homography has mapped the
    camera into this system; override here (or in config.json) if a soft-tip
    board's rings don't line up during calibration.
    """

    r_double_bull: float = 6.35    # inner bull (50 pts)
    r_single_bull: float = 15.9    # outer bull (25 pts)
    r_triple_inner: float = 99.0
    r_triple_outer: float = 107.0
    r_double_inner: float = 162.0
    r_double_outer: float = 170.0  # outer edge of the scoring area
    # Rotate the sector wheel if the board sits a few degrees off; the
    # homography normally handles orientation, so this is 0 by default.
    angle_offset_deg: float = 0.0

    def as_dict(self) -> dict:
        return {
            "r_double_bull": self.r_double_bull,
            "r_single_bull": self.r_single_bull,
            "r_triple_inner": self.r_triple_inner,
            "r_triple_outer": self.r_triple_outer,
            "r_double_inner": self.r_double_inner,
            "r_double_outer": self.r_double_outer,
            "angle_offset_deg": self.angle_offset_deg,
        }

    @staticmethod
    def from_dict(d: dict | None) -> "BoardSpec":
        if not d:
            return BoardSpec()
        fields = BoardSpec().as_dict()
        fields.update({k: float(v) for k, v in d.items() if k in fields})
        return BoardSpec(**fields)


@dataclass(frozen=True)
class Hit:
    n: int          # 1-20, 25 for the bull, 0 for a miss
    m: int          # MISS / SINGLE / DOUBLE / TRIPLE
    r: float = 0.0  # distance from centre (mm), for confidence/debug
    deg: float = 0.0

    def label(self) -> str:
        if self.m == MISS:
            return "Miss"
        if self.n == 25:
            return "Bull" if self.m == DOUBLE else "Outer bull"
        return f"{['', 'S', 'D', 'T'][self.m]}{self.n}"

    @property
    def points(self) -> int:
        return self.n * self.m

    def to_json(self) -> dict:
        return {"n": self.n, "m": self.m}


def sector_number(deg_from_top_cw: float, spec: BoardSpec) -> int:
    """Number whose wedge contains this clockwise-from-top angle (degrees)."""
    deg = deg_from_top_cw - spec.angle_offset_deg
    # Each wedge spans 18 deg and is centred on its number; 20 spans -9..+9.
    idx = math.floor((deg + 9.0) / 18.0)
    return ORDER[idx % 20]


def score_point(x: float, y: float, spec: BoardSpec | None = None) -> Hit:
    """Score a point given in canonical board mm (x right, y up, origin=bull)."""
    spec = spec or BoardSpec()
    r = math.hypot(x, y)
    # atan2(x, y): 0 straight up (+y), increasing clockwise toward +x (right).
    deg = math.degrees(math.atan2(x, y))

    if r <= spec.r_double_bull:
        return Hit(25, DOUBLE, r, deg)
    if r <= spec.r_single_bull:
        return Hit(25, SINGLE, r, deg)
    if r > spec.r_double_outer:
        return Hit(0, MISS, r, deg)

    n = sector_number(deg, spec)
    if spec.r_triple_inner <= r <= spec.r_triple_outer:
        return Hit(n, TRIPLE, r, deg)
    if spec.r_double_inner <= r <= spec.r_double_outer:
        return Hit(n, DOUBLE, r, deg)
    return Hit(n, SINGLE, r, deg)
