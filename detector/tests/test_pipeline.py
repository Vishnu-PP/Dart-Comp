"""Detection-pipeline tests on synthetic frames (needs numpy + OpenCV)."""

import math
import unittest

import cv2
import numpy as np

from dartscore.config import DetectCfg
from dartscore.geometry import BoardSpec, CALIBRATION_POINTS, DOUBLE, SINGLE, TRIPLE
from dartscore.homography import apply_homography, solve_homography
from dartscore.pipeline import (
    axis_endpoints,
    detect_in_frame,
    entry_point,
    largest_contour,
    new_blob_mask,
)


def fake_pixel(x, y):
    """Same synthetic front-ish camera as the homography test."""
    t = math.radians(10)
    xr = x * math.cos(t) - y * math.sin(t)
    yr = x * math.sin(t) + y * math.cos(t)
    w = 1.0 + 0.0006 * xr
    return (640 + 1.8 * xr / w, 360 - 1.8 * yr / w)


def mm_at(radius, deg):
    a = math.radians(deg)
    return (radius * math.sin(a), radius * math.cos(a))


class PipelineTests(unittest.TestCase):
    def setUp(self):
        board = [mm for _, mm in CALIBRATION_POINTS]
        pix = [fake_pixel(*mm) for mm in board]
        self.H = solve_homography(pix, board)
        self.spec_centre_px = apply_homography(np.linalg.inv(self.H), (0.0, 0.0))
        self.cfg = DetectCfg(min_blob_area=60)
        self.baseline = np.full((720, 1280), 100, np.uint8)

    def _frame_with_dart(self, tip_mm, tail_mm, thickness=11):
        frame = self.baseline.copy()
        tip = tuple(map(int, fake_pixel(*tip_mm)))
        tail = tuple(map(int, fake_pixel(*tail_mm)))
        cv2.line(frame, tail, tip, 255, thickness)
        return frame, tip

    def test_finds_the_new_blob(self):
        frame, _ = self._frame_with_dart(mm_at(103, 0), mm_at(230, 0))
        mask = new_blob_mask(self.baseline, frame, self.cfg)
        contour, area = largest_contour(mask, self.cfg)
        self.assertIsNotNone(contour)
        self.assertGreater(area, self.cfg.min_blob_area)

    def test_entry_point_is_the_inner_tip(self):
        frame, tip = self._frame_with_dart(mm_at(103, 0), mm_at(230, 0))
        mask = new_blob_mask(self.baseline, frame, self.cfg)
        contour, _ = largest_contour(mask, self.cfg)
        pt = entry_point(contour, self.spec_centre_px, "inner")
        self.assertLess(math.hypot(pt[0] - tip[0], pt[1] - tip[1]), 14)

    def test_scores_T20(self):
        frame, _ = self._frame_with_dart(mm_at(103, 0), mm_at(230, 0))
        det = detect_in_frame(self.baseline, frame, self.H, BoardSpec(), self.spec_centre_px, self.cfg)
        self.assertIsNotNone(det)
        self.assertEqual((det.hit.n, det.hit.m), (20, TRIPLE))

    def test_clear_single_is_confident(self):
        # A dart solidly in the wide single bed of 20 -- unambiguous, auto-added.
        frame, _ = self._frame_with_dart(mm_at(140, 0), mm_at(250, 0), thickness=7)
        det = detect_in_frame(self.baseline, frame, self.H, BoardSpec(), self.spec_centre_px, self.cfg)
        self.assertEqual((det.hit.n, det.hit.m), (20, SINGLE))
        self.assertGreaterEqual(det.confidence, self.cfg.confidence_auto)

    def test_double_ring_hit_gets_the_number_but_low_confidence(self):
        # A dart right on the thin double ring: number is sure, multiplier isn't,
        # so confidence stays below the auto threshold and the app will ask.
        frame, _ = self._frame_with_dart(mm_at(166, 90), mm_at(240, 90))
        det = detect_in_frame(self.baseline, frame, self.H, BoardSpec(), self.spec_centre_px, self.cfg)
        self.assertEqual(det.hit.n, 6)
        self.assertLess(det.confidence, self.cfg.confidence_auto)

    def test_no_dart_when_nothing_changed(self):
        det = detect_in_frame(
            self.baseline, self.baseline.copy(), self.H, BoardSpec(), self.spec_centre_px, self.cfg
        )
        self.assertIsNone(det)


if __name__ == "__main__":
    unittest.main()
