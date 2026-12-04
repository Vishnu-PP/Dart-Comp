"""Homography + full pixel->score round-trip tests (needs numpy)."""

import math
import unittest

import numpy as np

from dartscore.geometry import CALIBRATION_POINTS, DOUBLE, TRIPLE, score_point
from dartscore.homography import (
    apply_homography,
    reprojection_error,
    solve_homography,
)


def board_mm_to_fake_pixels(x, y):
    """A synthetic camera: scale, a ~10-degree tilt, perspective and an offset.

    Stands in for a real front-ish camera so we can test the whole pipeline
    (pixels -> homography -> board mm -> score) with no hardware.
    """
    t = math.radians(10)
    xr = x * math.cos(t) - y * math.sin(t)
    yr = x * math.sin(t) + y * math.cos(t)
    w = 1.0 + 0.0006 * xr          # mild perspective
    u = 640 + 1.8 * xr / w
    v = 360 - 1.8 * yr / w         # image y points down
    return (u, v)


class HomographyTests(unittest.TestCase):
    def setUp(self):
        self.board = [mm for _, mm in CALIBRATION_POINTS]
        self.pix = [board_mm_to_fake_pixels(*mm) for mm in self.board]
        self.h = solve_homography(self.pix, self.board)

    def test_recovers_calibration_points(self):
        err = reprojection_error(self.h, self.pix, self.board)
        self.assertLess(err, 0.5)  # sub-millimetre on the clicked points

    def test_maps_an_interior_point_back(self):
        want = (40.0, -30.0)
        got = apply_homography(self.h, board_mm_to_fake_pixels(*want))
        self.assertAlmostEqual(got[0], want[0], delta=0.5)
        self.assertAlmostEqual(got[1], want[1], delta=0.5)

    def test_full_pipeline_scores_T20_and_D6(self):
        # Pick canonical points known to be T20 and D6, push them through the
        # fake camera, map back, and score -- the end-to-end detector path.
        t20_mm = (103 * math.sin(0), 103 * math.cos(0))
        d6_mm = (166 * math.sin(math.radians(90)), 166 * math.cos(math.radians(90)))
        for mm, want in ((t20_mm, (20, TRIPLE)), (d6_mm, (6, DOUBLE))):
            x, y = apply_homography(self.h, board_mm_to_fake_pixels(*mm))
            h = score_point(x, y)
            self.assertEqual((h.n, h.m), want)

    def test_needs_four_points(self):
        with self.assertRaises(ValueError):
            solve_homography(self.pix[:3], self.board[:3])


if __name__ == "__main__":
    unittest.main()
